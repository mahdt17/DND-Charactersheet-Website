-- Apply after manage_campaign_maps.sql and map_actors.sql in one transaction.
create table ledger_private.map_publications (
  floor_id uuid primary key references ledger_private.scene_floors(id) on delete cascade,
  campaign_id uuid not null references public.ledger_campaigns(id) on delete cascade,
  public_id uuid not null unique default gen_random_uuid(),
  published boolean not null, label text not null check(length(label)<=100 and (not published or label ~ '[^[:space:]]')),
  revision integer not null, last_command uuid not null
);
create index map_publications_campaign_idx on ledger_private.map_publications(campaign_id,label,public_id) where published;
alter table ledger_private.map_publications enable row level security;
revoke all on ledger_private.map_publications from public,anon,authenticated;
create trigger touch_publication_floor after insert or update or delete on ledger_private.map_publications
  for each row execute function ledger_private.touch_content_floor();

create function public.ledger_map_publication(p_campaign uuid,p_floor uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('published',coalesce(p.published,false),'label',coalesce(p.label,''),
    'revision',coalesce(p.revision,0),'lastCommand',p.last_command)
  from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
  join public.ledger_campaigns c on c.id=s.campaign_id left join ledger_private.map_publications p on p.floor_id=f.id
  where c.id=p_campaign and c.dm_id=auth.uid() and f.id=p_floor
$$;

create function public.ledger_set_map_publication(p_campaign uuid,p_floor uuid,p_revision integer,p_command uuid,
  p_published boolean,p_label text) returns void language plpgsql security definer set search_path='' as $$
declare previous ledger_private.map_publications%rowtype; public_label text:=btrim(p_label);
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found or not exists(select from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
    where f.id=p_floor and s.campaign_id=p_campaign) then raise exception 'Map publication unavailable.'; end if;
  if p_command is null or p_published is null or public_label is null or length(public_label)>100 or
    (p_published and public_label !~ '[^[:space:]]') then raise exception 'Enter a public floor label of 1 to 100 characters.'; end if;
  select * into previous from ledger_private.map_publications where floor_id=p_floor;
  if found and p_revision=previous.revision-1 and p_command=previous.last_command and
    (p_published,public_label)=(previous.published,previous.label) then return; end if;
  if p_revision is distinct from coalesce(previous.revision,0) or p_command=previous.last_command then
    raise exception 'Publication changed. Refresh the floor.'; end if;
  insert into ledger_private.map_publications(floor_id,campaign_id,published,label,revision,last_command)
  values(p_floor,p_campaign,p_published,public_label,p_revision+1,p_command)
  on conflict(floor_id) do update set published=excluded.published,label=excluded.label,
    revision=excluded.revision,last_command=excluded.last_command;
end $$;

-- Only the public ID and DM-supplied public label leave the private catalog.
create function public.ledger_player_maps(p_campaign uuid,p_sheet text) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',p.public_id,'label',p.label) order by p.label,p.public_id),'[]'::jsonb)
  from ledger_private.map_publications p where p.campaign_id=p_campaign and p.published
  and exists(select from public.ledger_campaign_sheets m where m.campaign_id=p_campaign and m.user_id=auth.uid() and m.character_id=p_sheet)
$$;

create function public.ledger_player_map(p_campaign uuid,p_sheet text,p_map uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.public_id,'label',p.label,'actors',(
    select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'kind',a.kind,'x',a.x_ft,'y',a.y_ft) order by a.id),'[]'::jsonb)
    from ledger_private.map_actors a where a.floor_id=p.floor_id and not a.dismissed
      and ((a.owner_id=m.user_id and a.sheet_id=m.character_id) or a.controller_id=m.user_id)
      and (a.encounter_id is null or exists(select from ledger_private.campaign_encounters e
        where e.campaign_id=p_campaign and e.state->>'id'=a.encounter_id::text))
  )) from ledger_private.map_publications p join public.ledger_campaign_sheets m on m.campaign_id=p.campaign_id
  where p.campaign_id=p_campaign and p.published and p.public_id=p_map and m.user_id=auth.uid() and m.character_id=p_sheet
$$;

-- Forget a withdrawn sheet's binding. Delegation ends when the account's last sheet leaves.
create function ledger_private.revoke_player_map_links() returns trigger
language plpgsql security definer set search_path='' as $$
declare left_campaign boolean;
begin
  perform 1 from public.ledger_campaigns where id=old.campaign_id for update;
  if not found then return null; end if;
  left_campaign:=not exists(select from public.ledger_campaign_sheets m where m.campaign_id=old.campaign_id and m.user_id=old.user_id);
  update ledger_private.map_actors a set
    owner_id=case when (a.owner_id,a.sheet_id)=(old.user_id,old.character_id) then null else a.owner_id end,
    sheet_id=case when (a.owner_id,a.sheet_id)=(old.user_id,old.character_id) then null else a.sheet_id end,
    controller_id=case when a.controller_id=old.user_id and left_campaign then null else a.controller_id end,
    revision=a.revision+1,last_command=gen_random_uuid(),last_value='{}'::jsonb
  from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
  where a.floor_id=f.id and s.campaign_id=old.campaign_id and ((a.owner_id,a.sheet_id)=(old.user_id,old.character_id)
    or (a.controller_id=old.user_id and left_campaign));
  return null;
end $$;
create trigger revoke_player_map_links after delete on public.ledger_campaign_sheets
  for each row execute function ledger_private.revoke_player_map_links();

create function ledger_private.notify_map_publication() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (case when tg_op<>'INSERT' and old.published then old.label end) is distinct from
     (case when tg_op<>'DELETE' and new.published then new.label end) then
    update public.ledger_campaigns set revision=revision+1 where id=(case when tg_op='DELETE' then old.campaign_id else new.campaign_id end);
  end if;
  return null;
end $$;
create trigger notify_map_publication after insert or update or delete on ledger_private.map_publications
  for each row execute function ledger_private.notify_map_publication();

-- Compare only the fields and recipients that affect a live player's projection.
create function ledger_private.actor_player_signature(a ledger_private.map_actors,campaign uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_array(a.name,a.kind,a.x_ft,a.y_ft,jsonb_agg(jsonb_build_array(m.user_id,m.character_id) order by m.user_id,m.character_id))
  from public.ledger_campaign_sheets m where m.campaign_id=campaign and not a.dismissed
    and ((a.owner_id=m.user_id and a.sheet_id=m.character_id) or a.controller_id=m.user_id)
    and (a.encounter_id is null or exists(select from ledger_private.campaign_encounters e
      where e.campaign_id=campaign and e.state->>'id'=a.encounter_id::text)) having count(*)>0
$$;
create function ledger_private.notify_player_actor() returns trigger
language plpgsql security definer set search_path='' as $$
declare campaign uuid; before_signature jsonb; after_signature jsonb; old_campaign uuid;
begin
  if tg_op<>'INSERT' then
    select p.campaign_id into old_campaign from ledger_private.map_publications p where p.floor_id=old.floor_id and p.published;
    if found then before_signature:=ledger_private.actor_player_signature(old::ledger_private.map_actors,old_campaign); end if;
  end if;
  if tg_op<>'DELETE' then
    select p.campaign_id into campaign from ledger_private.map_publications p where p.floor_id=new.floor_id and p.published;
    if found then after_signature:=ledger_private.actor_player_signature(new::ledger_private.map_actors,campaign); end if;
  end if;
  campaign:=coalesce(campaign,old_campaign);
  if before_signature is distinct from after_signature or
    (tg_op='UPDATE' and before_signature is not null and old.floor_id<>new.floor_id) then
    update public.ledger_campaigns set revision=revision+1 where id=campaign;
  end if;
  return null;
end $$;
create trigger notify_player_actor after insert or update or delete on ledger_private.map_actors
  for each row execute function ledger_private.notify_player_actor();

revoke all on function ledger_private.revoke_player_map_links(),ledger_private.notify_map_publication(),
  ledger_private.actor_player_signature(ledger_private.map_actors,uuid),ledger_private.notify_player_actor() from public,anon,authenticated;
revoke all on function public.ledger_map_publication(uuid,uuid),public.ledger_set_map_publication(uuid,uuid,integer,uuid,boolean,text),
  public.ledger_player_maps(uuid,text),public.ledger_player_map(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.ledger_map_publication(uuid,uuid),public.ledger_set_map_publication(uuid,uuid,integer,uuid,boolean,text),
  public.ledger_player_maps(uuid,text),public.ledger_player_map(uuid,text,uuid) to authenticated;
