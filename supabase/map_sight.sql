-- Apply after player_map_geometry.sql. Each floor uses the existing publication and campaign subscription.
create table ledger_private.map_actor_sight (
  actor_id uuid primary key references ledger_private.map_actors on delete cascade,
  public_id uuid not null unique default gen_random_uuid(),
  public_name text not null check(length(public_name)<=100),
  light text not null check(light in ('bright','dim','dark')),
  sight_ft integer not null check(sight_ft between 0 and 1000),
  darkvision_ft integer not null check(darkvision_ft between 0 and sight_ft),
  revision integer not null,last_command uuid not null
);
alter table ledger_private.map_actor_sight enable row level security;
revoke all on ledger_private.map_actor_sight from public,anon,authenticated;

create function public.ledger_actor_sight(p_campaign uuid,p_floor uuid,p_actor uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('name',coalesce(v.public_name,''),'light',coalesce(v.light,'bright'),
    'sight',coalesce(v.sight_ft,0),'darkvision',coalesce(v.darkvision_ft,0),'revision',coalesce(v.revision,0))
  from ledger_private.map_actors a join ledger_private.scene_floors f on a.floor_id=f.id
  join ledger_private.scenes s on f.scene_id=s.id join public.ledger_campaigns c on c.id=s.campaign_id
  left join ledger_private.map_actor_sight v on v.actor_id=a.id
  where c.id=p_campaign and c.dm_id=auth.uid() and f.id=p_floor and a.id=p_actor
$$;

create function public.ledger_set_actor_sight(p_campaign uuid,p_floor uuid,p_actor uuid,p_revision integer,p_command uuid,
  p_name text,p_light text,p_sight integer,p_darkvision integer)
returns void language plpgsql security definer set search_path='' as $$
declare prior ledger_private.map_actor_sight%rowtype;
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found or public.ledger_actor_sight(p_campaign,p_floor,p_actor) is null then raise exception 'Actor sight unavailable.'; end if;
  if p_command is null or p_revision is null or p_name is null or p_light is null or p_sight is null or p_darkvision is null
    then raise exception 'Missing sight settings.'; end if;
  select * into prior from ledger_private.map_actor_sight where actor_id=p_actor;
  if prior.last_command=p_command and p_revision+1=prior.revision
    and (btrim(p_name),p_light,p_sight,p_darkvision)=(prior.public_name,prior.light,prior.sight_ft,prior.darkvision_ft) then return; end if;
  if coalesce(prior.revision,0)<>p_revision or prior.last_command=p_command then raise exception 'Sight settings changed. Reload the actor.'; end if;
  insert into ledger_private.map_actor_sight(actor_id,public_name,light,sight_ft,darkvision_ft,revision,last_command)
    values(p_actor,btrim(p_name),p_light,p_sight,p_darkvision,p_revision+1,p_command)
  on conflict(actor_id) do update set public_name=excluded.public_name,light=excluded.light,sight_ft=excluded.sight_ft,
    darkvision_ft=excluded.darkvision_ft,revision=excluded.revision,last_command=excluded.last_command;
  if exists(select from ledger_private.map_publications where floor_id=p_floor and published) then
    update public.ledger_campaigns set revision=revision+1 where id=p_campaign;
  end if;
end $$;

create or replace function public.ledger_player_map(p_campaign uuid,p_sheet text,p_map uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with allowed as materialized (
    select p.* from ledger_private.map_publications p join public.ledger_campaign_sheets m on m.campaign_id=p.campaign_id
    where p.campaign_id=p_campaign and p.published and p.public_id=p_map and m.user_id=auth.uid() and m.character_id=p_sheet
  ), actors as materialized (
    select a.*,coalesce((a.owner_id=auth.uid() and a.sheet_id=p_sheet) or a.controller_id=auth.uid(),false) as controlled
    from allowed p join ledger_private.map_actors a on a.floor_id=p.floor_id where not a.dismissed
    and (a.encounter_id is null or exists(select from ledger_private.campaign_encounters e
      where e.campaign_id=p_campaign and e.state->>'id'=a.encounter_id::text))
  ), observers as (
    select a.x_ft,a.y_ft,v.sight_ft,v.darkvision_ft from actors a join ledger_private.map_actor_sight v on v.actor_id=a.id
    where a.owner_id=auth.uid() and a.sheet_id=p_sheet and v.sight_ft>0
  ), visible as (
    select a.id,a.name,a.kind,a.x_ft,a.y_ft from actors a where a.controlled
    union all
    select v.public_id,v.public_name,a.kind,a.x_ft,a.y_ft from actors a join ledger_private.map_actor_sight v on v.actor_id=a.id
    where not a.controlled and v.public_name<>'' and exists(select from observers o
      where (v.light<>'dark' or o.darkvision_ft>0)
      and (a.x_ft-o.x_ft)^2+(a.y_ft-o.y_ft)^2 <= (case when v.light='dark' then o.darkvision_ft else o.sight_ft end)^2
      and not exists(select from ledger_private.scene_barriers b where b.floor_id=a.floor_id and not b.erased and not b.is_open
        and greatest(a.x_ft,o.x_ft)>=least(b.x1,b.x2) and least(a.x_ft,o.x_ft)<=greatest(b.x1,b.x2)
        and greatest(a.y_ft,o.y_ft)>=least(b.y1,b.y2) and least(a.y_ft,o.y_ft)<=greatest(b.y1,b.y2)
        and (lseg(point(o.x_ft,o.y_ft),point(a.x_ft,a.y_ft)) <-> lseg(point(b.x1,b.y1),point(b.x2,b.y2)))=0))
  )
  select jsonb_build_object('id',p.public_id,'label',p.label,'actors',(select coalesce(jsonb_agg(
    jsonb_build_object('id',v.id,'name',v.name,'kind',v.kind,'x',v.x_ft,'y',v.y_ft) order by v.id),'[]') from visible v))
  from allowed p
$$;

-- Refresh clients when a sight target moves or when a blocking wall or door changes.
create function ledger_private.notify_map_sight() returns trigger
language plpgsql security definer set search_path='' as $$
declare old_floor uuid; new_floor uuid;
begin
  if tg_op<>'INSERT' then old_floor:=old.floor_id; end if;
  if tg_op<>'DELETE' then new_floor:=new.floor_id; end if;
  if tg_table_name='map_actors' then
    if tg_op='UPDATE' and (old.floor_id,old.x_ft,old.y_ft,old.dismissed,old.kind,old.owner_id,old.sheet_id,old.controller_id)
      is not distinct from (new.floor_id,new.x_ft,new.y_ft,new.dismissed,new.kind,new.owner_id,new.sheet_id,new.controller_id) then return new; end if;
    if not exists(select from ledger_private.map_actor_sight where actor_id=case when tg_op='DELETE' then old.id else new.id end
      and public_name<>'') then
      if tg_op='DELETE' then return old; end if;
      return new;
    end if;
  elsif not exists(select from ledger_private.map_actors a join ledger_private.map_actor_sight v on v.actor_id=a.id
    where a.floor_id in (old_floor,new_floor) and v.public_name<>'') then return null; end if;
  update public.ledger_campaigns c set revision=revision+1 where exists(select from ledger_private.map_publications p
    where p.campaign_id=c.id and p.floor_id in (old_floor,new_floor) and p.published);
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger notify_map_sight_actor before delete or update on ledger_private.map_actors
  for each row execute function ledger_private.notify_map_sight();
create trigger notify_map_sight_barrier after insert or update or delete on ledger_private.scene_barriers
  for each row execute function ledger_private.notify_map_sight();
revoke all on function ledger_private.notify_map_sight() from public,anon,authenticated;
revoke all on function public.ledger_actor_sight(uuid,uuid,uuid),
  public.ledger_set_actor_sight(uuid,uuid,uuid,integer,uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.ledger_actor_sight(uuid,uuid,uuid),
  public.ledger_set_actor_sight(uuid,uuid,uuid,integer,uuid,text,text,integer,integer) to authenticated;
