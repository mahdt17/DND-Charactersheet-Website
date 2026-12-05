-- Apply after manage_campaign_maps.sql in one transaction.
create table ledger_private.map_actors (
  id uuid primary key,
  floor_id uuid not null references ledger_private.scene_floors(id) on delete cascade,
  encounter_id uuid,
  name text not null check(length(name) between 1 and 100 and name ~ '[^[:space:]]'),
  kind text not null check(kind in ('pc','npc','monster','custom','mount','familiar','companion','summon','thrall','undead','construct')),
  x_ft integer not null check(x_ft between 0 and 200),
  y_ft integer not null check(y_ft between 0 and 150),
  dismissed boolean not null default false,
  hp integer, max_hp integer, source_ref text,
  owner_id uuid, sheet_id text, controller_id uuid,
  parent_id uuid references ledger_private.map_actors(id),
  revision integer not null default 0,
  create_command uuid not null, create_value jsonb not null,
  last_command uuid not null, last_value jsonb not null,
  check((hp is null and max_hp is null) or
    (hp is not null and max_hp is not null and max_hp between 1 and 99999 and hp between 0 and max_hp)),
  check((owner_id is null) = (sheet_id is null)),
  check(source_ref is null or (owner_id is null and length(source_ref)<=220 and
    (source_ref ~ '^monster:[A-Za-z0-9_-]+$' or (source_ref ~ '^sheet:.+$' and hp is null and max_hp is null)))),
  check(owner_id is null or hp is null), check(parent_id <> id)
);
create index map_actors_floor_idx on ledger_private.map_actors(floor_id,encounter_id);
create index map_actors_encounter_idx on ledger_private.map_actors(encounter_id) where encounter_id is not null;
create index map_actors_parent_idx on ledger_private.map_actors(parent_id) where parent_id is not null;
alter table ledger_private.map_actors enable row level security;
revoke all on ledger_private.map_actors from public,anon,authenticated;
create trigger touch_actor_floor after insert or update or delete on ledger_private.map_actors
  for each row execute function ledger_private.touch_content_floor();

create function ledger_private.clear_encounter_actors() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from ledger_private.map_actors a using ledger_private.scene_floors f, ledger_private.scenes s
  where a.encounter_id=(old.state->>'id')::uuid and a.floor_id=f.id and f.scene_id=s.id and s.campaign_id=old.campaign_id;
  return null;
end $$;
create trigger clear_encounter_actors after delete on ledger_private.campaign_encounters
  for each row execute function ledger_private.clear_encounter_actors();
revoke all on function ledger_private.clear_encounter_actors() from public,anon,authenticated;

create function public.ledger_map_actors(p_campaign uuid,p_floor uuid,p_encounter uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'kind',a.kind,'x',a.x_ft,'y',a.y_ft,
    'hp',a.hp,'maxHp',a.max_hp,'sourceRef',a.source_ref,'dismissed',a.dismissed,'ownerId',member.user_id,'sheetId',member.character_id,
    'controllerId',case when a.controller_id=c.dm_id or exists(select from public.ledger_campaign_sheets ctl
      where ctl.campaign_id=c.id and ctl.user_id=a.controller_id) then a.controller_id end,
    'parentId',a.parent_id,'encounterId',a.encounter_id,'revision',a.revision,'lastCommand',a.last_command)
    order by a.name,a.id),'[]'::jsonb)
  from ledger_private.map_actors a join ledger_private.scene_floors f on f.id=a.floor_id
  join ledger_private.scenes s on s.id=f.scene_id join public.ledger_campaigns c on c.id=s.campaign_id
  left join public.ledger_campaign_sheets member on member.campaign_id=c.id and member.user_id=a.owner_id and member.character_id=a.sheet_id
  where c.id=p_campaign and c.dm_id=auth.uid() and f.id=p_floor and (a.encounter_id is null or
    (a.encounter_id=p_encounter and exists(select from ledger_private.campaign_encounters e
      where e.campaign_id=c.id and e.state->>'id'=p_encounter::text)))
$$;

create function public.ledger_set_map_actor(p_campaign uuid,p_floor uuid,p_encounter uuid,p_actor uuid,
  p_revision integer,p_command uuid,p_value jsonb) returns void language plpgsql security definer set search_path='' as $$
declare
  actor ledger_private.map_actors%rowtype;
  requested_owner uuid; requested_sheet text; requested_controller uuid; requested_parent uuid; requested_source text;
  label text; x integer; y integer; cur_hp integer; max_hp_value integer; is_dismissed boolean;
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found then raise exception 'Map actor unavailable.'; end if;
  if not exists(select from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
    where f.id=p_floor and s.campaign_id=p_campaign) then raise exception 'Map actor unavailable.'; end if;
  if p_encounter is not null and not exists(select from ledger_private.campaign_encounters e
    where e.campaign_id=p_campaign and e.state->>'id'=p_encounter::text) then raise exception 'This encounter has ended.'; end if;
  if p_actor is null or p_command is null or p_revision is null or jsonb_typeof(p_value) is distinct from 'object'
     or octet_length(p_value::text)>4096 then raise exception 'Invalid actor command.'; end if;

  select * into actor from ledger_private.map_actors where id=p_actor;
  if found then
    if actor.floor_id<>p_floor or actor.encounter_id is distinct from p_encounter then raise exception 'Map actor unavailable.'; end if;
    if (p_revision=-1 and p_command=actor.create_command and p_value=actor.create_value) or
       (p_revision=actor.revision-1 and p_command=actor.last_command and p_value=actor.last_value) then return; end if;
    if p_revision<>actor.revision or p_command in (actor.last_command,actor.create_command) then
      raise exception 'Actor changed. Refresh the floor.'; end if;
  elsif p_revision<>-1 then raise exception 'Map actor unavailable.';
  elsif (select count(*) from ledger_private.map_actors where floor_id=p_floor)>=256 then raise exception 'Floor actor limit reached.';
  end if;

  if p_value-array['name','kind','x','y','hp','maxHp','dismissed','ownerId','sheetId','parentId','controllerId','sourceRef'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'name') is distinct from 'string' or jsonb_typeof(p_value->'kind') is distinct from 'string'
    or jsonb_typeof(p_value->'x') is distinct from 'number' or jsonb_typeof(p_value->'y') is distinct from 'number'
    or (p_value ? 'dismissed' and jsonb_typeof(p_value->'dismissed') <> 'boolean')
    or exists(select from jsonb_each(p_value) field where field.key in ('hp','maxHp') and jsonb_typeof(field.value) not in ('null','number'))
    or exists(select from jsonb_each(p_value) field where field.key in ('ownerId','sheetId','controllerId','parentId','sourceRef') and jsonb_typeof(field.value) not in ('null','string'))
    then raise exception 'Invalid actor fields.'; end if;
  label:=btrim(p_value->>'name'); x:=(p_value->>'x')::int; y:=(p_value->>'y')::int;
  cur_hp:=(p_value->>'hp')::int; max_hp_value:=(p_value->>'maxHp')::int;
  is_dismissed:=coalesce((p_value->>'dismissed')::boolean,false);
  requested_owner:=(p_value->>'ownerId')::uuid; requested_sheet:=p_value->>'sheetId';
  requested_controller:=(p_value->>'controllerId')::uuid; requested_parent:=(p_value->>'parentId')::uuid;
  requested_source:=case when p_value ? 'sourceRef' then p_value->>'sourceRef' else actor.source_ref end;
  if requested_source like 'sheet:%' and requested_source is distinct from actor.source_ref and
     not exists(select from public.characters ch where ch.user_id=auth.uid() and ch.id=substr(requested_source,length('sheet:')+1))
     then raise exception 'DM source sheet unavailable.'; end if;
  if requested_owner is not null and not exists(select from public.ledger_campaign_sheets m
    where m.campaign_id=p_campaign and m.user_id=requested_owner and m.character_id=requested_sheet) then raise exception 'Sheet unavailable.'; end if;
  if requested_controller is not null and requested_controller<>auth.uid() and not exists(select from public.ledger_campaign_sheets m
    where m.campaign_id=p_campaign and m.user_id=requested_controller) then raise exception 'Controller unavailable.'; end if;

  if requested_parent is not null then
    if not exists(select from ledger_private.map_actors a where a.id=requested_parent and a.floor_id=p_floor
      and (a.encounter_id is null or a.encounter_id=p_encounter)) then raise exception 'Parent actor unavailable.'; end if;
    if exists(with recursive ancestors as (
      select a.id,a.parent_id from ledger_private.map_actors a where a.id=requested_parent
      union all select a.id,a.parent_id from ledger_private.map_actors a join ancestors prior on a.id=prior.parent_id
    ) select from ancestors where id=p_actor) then raise exception 'A parent relationship would create a cycle.'; end if;
  end if;
  if p_revision=-1 then
    insert into ledger_private.map_actors(id,floor_id,encounter_id,name,kind,x_ft,y_ft,hp,max_hp,dismissed,
      owner_id,sheet_id,controller_id,parent_id,source_ref,create_command,create_value,last_command,last_value)
    values(p_actor,p_floor,p_encounter,label,p_value->>'kind',x,y,cur_hp,max_hp_value,is_dismissed,
      requested_owner,requested_sheet,requested_controller,requested_parent,requested_source,p_command,p_value,p_command,p_value);
  else
    update ledger_private.map_actors set name=label,kind=p_value->>'kind',x_ft=x,y_ft=y,hp=cur_hp,max_hp=max_hp_value,
      dismissed=is_dismissed,owner_id=requested_owner,sheet_id=requested_sheet,controller_id=requested_controller,parent_id=requested_parent,source_ref=requested_source,
      revision=revision+1,last_command=p_command,last_value=p_value where id=p_actor;
  end if;
end $$;
revoke all on function public.ledger_map_actors(uuid,uuid,uuid),public.ledger_set_map_actor(uuid,uuid,uuid,uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ledger_map_actors(uuid,uuid,uuid),public.ledger_set_map_actor(uuid,uuid,uuid,uuid,integer,uuid,jsonb) to authenticated;
