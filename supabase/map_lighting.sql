-- Apply after map_sight.sql in one transaction.
alter table ledger_private.scene_floors add column ambient_light text not null default 'bright'
  check(ambient_light in ('bright','dim','dark'));
alter table ledger_private.map_actor_sight drop constraint map_actor_sight_light_check;
alter table ledger_private.map_actor_sight add check(light in ('floor','bright','dim','dark'));

create or replace function public.ledger_map_catalog(p_campaign uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'revision',s.revision,'floors',(
    select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'elevation',f.elevation_ft,'revision',f.revision,
      'ambient',f.ambient_light) order by f.elevation_ft,f.created_at,f.id),'[]') from ledger_private.scene_floors f where f.scene_id=s.id
  )) order by s.created_at,s.id),'[]')
  from ledger_private.scenes s join public.ledger_campaigns c on c.id=s.campaign_id
  where c.id=p_campaign and c.dm_id=auth.uid()
$$;

create function public.ledger_edit_lit_floor(p_campaign uuid,p_scene uuid,p_floor uuid,p_revision bigint,p_value jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  -- Validates the DM, campaign, scene, floor and expected revision and takes the campaign lock.
  perform public.ledger_manage_map(p_campaign,'edit_floor',p_scene,p_floor,p_revision,p_value);
  if (p_value->>'ambient') is null or p_value->>'ambient' not in ('bright','dim','dark') then raise exception 'Invalid ambient light.'; end if;
  update ledger_private.scene_floors set ambient_light=p_value->>'ambient' where id=p_floor and ambient_light<>p_value->>'ambient';
  if found and exists(select from ledger_private.map_publications where floor_id=p_floor and published) then
    update public.ledger_campaigns set revision=revision+1 where id=p_campaign;
  end if;
end $$;
revoke all on function public.ledger_edit_lit_floor(uuid,uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.ledger_edit_lit_floor(uuid,uuid,uuid,bigint,jsonb) to authenticated;

create table ledger_private.map_lights (
  actor_id uuid primary key references ledger_private.map_actors on delete cascade,
  enabled boolean not null,
  bright_ft integer not null check(bright_ft between 0 and 1000),
  outer_ft integer not null check(outer_ft between bright_ft and 1000),
  revision integer not null, last_command uuid not null,
  check(not enabled or outer_ft>0)
);
alter table ledger_private.map_lights enable row level security;
revoke all on ledger_private.map_lights from public,anon,authenticated;

create function public.ledger_actor_light(p_campaign uuid,p_floor uuid,p_actor uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('enabled',coalesce(l.enabled,false),'bright',coalesce(l.bright_ft,0),
    'outer',coalesce(l.outer_ft,0),'revision',coalesce(l.revision,0))
  from ledger_private.map_actors a join ledger_private.scene_floors f on a.floor_id=f.id
  join ledger_private.scenes s on f.scene_id=s.id join public.ledger_campaigns c on c.id=s.campaign_id
  left join ledger_private.map_lights l on l.actor_id=a.id
  where c.id=p_campaign and c.dm_id=auth.uid() and f.id=p_floor and a.id=p_actor
$$;

create function public.ledger_set_actor_light(p_campaign uuid,p_floor uuid,p_actor uuid,p_revision integer,p_command uuid,
  p_enabled boolean,p_bright integer,p_outer integer)
returns void language plpgsql security definer set search_path='' as $$
declare prior ledger_private.map_lights%rowtype;
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found or public.ledger_actor_light(p_campaign,p_floor,p_actor) is null then raise exception 'Light source unavailable.'; end if;
  if p_revision is null or p_command is null or p_enabled is null or p_bright is null or p_outer is null
    or p_bright<0 or p_outer<p_bright or p_outer>1000 or (p_enabled and p_outer=0) then raise exception 'Invalid light source settings.'; end if;
  select * into prior from ledger_private.map_lights where actor_id=p_actor;
  if p_command=prior.last_command and prior.revision=p_revision+1 and
    (p_enabled,p_bright,p_outer)=(prior.enabled,prior.bright_ft,prior.outer_ft) then return; end if;
  if p_revision<>coalesce(prior.revision,0) or p_command=prior.last_command then raise exception 'Light source changed. Reload its settings.'; end if;
  insert into ledger_private.map_lights(actor_id,enabled,bright_ft,outer_ft,revision,last_command)
    values(p_actor,p_enabled,p_bright,p_outer,p_revision+1,p_command)
    on conflict(actor_id) do update set enabled=excluded.enabled,bright_ft=excluded.bright_ft,outer_ft=excluded.outer_ft,
      revision=excluded.revision,last_command=excluded.last_command;
  if (p_enabled or prior.enabled) and exists(select from ledger_private.map_publications where floor_id=p_floor and published) then
    update public.ledger_campaigns set revision=revision+1 where id=p_campaign;
  end if;
end $$;

-- The observer-to-target and source-to-target rays use the same wall/door rules.
create function ledger_private.map_clear_ray(floor uuid,ax integer,ay integer,bx integer,by_ integer) returns boolean
language sql stable set search_path='' as $$
  select not exists(select from ledger_private.scene_barriers b where b.floor_id=floor and not b.erased and not b.is_open
    and greatest(ax,bx)>=least(b.x1,b.x2) and least(ax,bx)<=greatest(b.x1,b.x2)
    and greatest(ay,by_)>=least(b.y1,b.y2) and least(ay,by_)<=greatest(b.y1,b.y2)
    and (lseg(point(ax,ay),point(bx,by_)) <-> lseg(point(b.x1,b.y1),point(b.x2,b.y2)))=0)
$$;
revoke all on function ledger_private.map_clear_ray(uuid,integer,integer,integer,integer) from public,anon,authenticated;

create or replace function public.ledger_player_map(p_campaign uuid,p_sheet text,p_map uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with allowed as materialized (
    select p.*,f.ambient_light from ledger_private.map_publications p join public.ledger_campaign_sheets m on m.campaign_id=p.campaign_id
    join ledger_private.scene_floors f on f.id=p.floor_id
    where p.campaign_id=p_campaign and p.published and p.public_id=p_map and m.user_id=auth.uid() and m.character_id=p_sheet
  ), actors as materialized (
    select a.*,coalesce((a.owner_id=auth.uid() and a.sheet_id=p_sheet) or a.controller_id=auth.uid(),false) as controlled
    from allowed p join ledger_private.map_actors a on a.floor_id=p.floor_id where not a.dismissed
    and (a.encounter_id is null or exists(select from ledger_private.campaign_encounters e
      where e.campaign_id=p_campaign and e.state->>'id'=a.encounter_id::text))
  ), observers as materialized (
    select a.x_ft,a.y_ft,v.sight_ft,v.darkvision_ft from actors a join ledger_private.map_actor_sight v on v.actor_id=a.id
    where a.owner_id=auth.uid() and a.sheet_id=p_sheet and v.sight_ft>0
  ), sources as materialized (
    select a.x_ft,a.y_ft,l.bright_ft,l.outer_ft from actors a join ledger_private.map_lights l on l.actor_id=a.id where l.enabled
  ), targets as materialized (
    select a.floor_id,v.public_id,v.public_name,a.kind,a.x_ft,a.y_ft,
      greatest(case base.light when 'bright' then 2 when 'dim' then 1 else 0 end,
        case when base.light<>'bright' then (select max(case when s.bright_ft>0 and d.ft2<=s.bright_ft^2 then 2 else 1 end)
          from sources s cross join lateral (select (a.x_ft-s.x_ft)^2+(a.y_ft-s.y_ft)^2 as ft2) d
          where d.ft2<=s.outer_ft^2 and ledger_private.map_clear_ray(a.floor_id,s.x_ft,s.y_ft,a.x_ft,a.y_ft)) end) as level
    from actors a join ledger_private.map_actor_sight v on v.actor_id=a.id
    join allowed p on p.floor_id=a.floor_id
    cross join lateral (select case when v.light='floor' then p.ambient_light else v.light end as light) base
    where not a.controlled and v.public_name<>'' and exists(select from observers o
      where (a.x_ft-o.x_ft)^2+(a.y_ft-o.y_ft)^2<=o.sight_ft^2)
  ), visible as (
    select a.id,a.name,a.kind,a.x_ft,a.y_ft,null::text as illumination from actors a where a.controlled
    union all
    select t.public_id,t.public_name,t.kind,t.x_ft,t.y_ft,(array['dark','dim','bright'])[t.level+1]
    from targets t where exists(select from observers o
      where (t.level>0 or o.darkvision_ft>0)
      and (t.x_ft-o.x_ft)^2+(t.y_ft-o.y_ft)^2 <= (case when t.level=0 then o.darkvision_ft else o.sight_ft end)^2
      and ledger_private.map_clear_ray(t.floor_id,o.x_ft,o.y_ft,t.x_ft,t.y_ft))
  )
  select jsonb_build_object('id',p.public_id,'label',p.label,'actors',(select coalesce(jsonb_agg(jsonb_strip_nulls(
    jsonb_build_object('id',v.id,'name',v.name,'kind',v.kind,'x',v.x_ft,'y',v.y_ft,'illumination',v.illumination)) order by v.id),'[]') from visible v))
  from allowed p
$$;

-- A private light carrier can change the projection even if the token itself is never shared.
create function ledger_private.notify_map_light_move() returns trigger
language plpgsql security definer set search_path='' as $$
declare destination uuid;
begin
  if tg_op='UPDATE' then
    if (old.x_ft,old.y_ft,old.floor_id,old.dismissed)=(new.x_ft,new.y_ft,new.floor_id,new.dismissed) then return new; end if;
    destination:=new.floor_id;
  end if;
  if exists(select from ledger_private.map_lights where actor_id=old.id and enabled) then
    update public.ledger_campaigns c set revision=revision+1 where exists(select from ledger_private.map_publications p
      where p.campaign_id=c.id and p.floor_id in (old.floor_id,destination) and p.published);
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger notify_map_light_move before update or delete on ledger_private.map_actors
  for each row execute function ledger_private.notify_map_light_move();
revoke all on function ledger_private.notify_map_light_move() from public,anon,authenticated;
revoke all on function public.ledger_actor_light(uuid,uuid,uuid),public.ledger_set_actor_light(uuid,uuid,uuid,integer,uuid,boolean,integer,integer)
  from public,anon,authenticated;
grant execute on function public.ledger_actor_light(uuid,uuid,uuid),public.ledger_set_actor_light(uuid,uuid,uuid,integer,uuid,boolean,integer,integer)
  to authenticated;
