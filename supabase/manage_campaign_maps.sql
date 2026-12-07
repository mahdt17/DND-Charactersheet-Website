-- Apply after campaign_maps.sql. Revisions cover all content removed by a delete.
alter table ledger_private.scenes add column revision bigint not null default 0;
alter table ledger_private.scene_floors add column revision bigint not null default 0;

create table ledger_private.deleted_map_ids (
  kind text not null check (kind in ('scene','floor')),
  id uuid not null,
  campaign_id uuid not null references public.ledger_campaigns(id) on delete cascade,
  primary key(kind,id)
);
create index deleted_map_ids_campaign_idx on ledger_private.deleted_map_ids(campaign_id);
alter table ledger_private.deleted_map_ids enable row level security;
revoke all on ledger_private.deleted_map_ids from public,anon,authenticated;

-- A delayed replay of the original create command must never recreate deleted content.
create function ledger_private.reject_deleted_map_id() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from ledger_private.deleted_map_ids where kind=tg_argv[0] and id=new.id) then
    raise exception 'This map or floor was deleted.';
  end if;
  return new;
end $$;
create trigger reject_deleted_scene before insert on ledger_private.scenes
  for each row execute function ledger_private.reject_deleted_map_id('scene');
create trigger reject_deleted_floor before insert on ledger_private.scene_floors
  for each row execute function ledger_private.reject_deleted_map_id('floor');

create function ledger_private.increment_floor_revision() returns trigger
language plpgsql set search_path='' as $$
begin
  if old is distinct from new then new.revision:=old.revision+1; end if;
  return new;
end $$;
create trigger increment_floor_revision before update on ledger_private.scene_floors
  for each row execute function ledger_private.increment_floor_revision();

create function ledger_private.touch_floor_scene() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old is not distinct from new then return null; end if;
  update ledger_private.scenes set revision=revision+1
    where id=case when tg_op='DELETE' then old.scene_id else new.scene_id end;
  return null;
end $$;
create trigger touch_floor_scene after insert or update or delete on ledger_private.scene_floors
  for each row execute function ledger_private.touch_floor_scene();

create function ledger_private.touch_content_floor() returns trigger
language plpgsql security definer set search_path='' as $$
declare item record;
begin
  if tg_op='UPDATE' and old is not distinct from new then return null; end if;
  if tg_op='DELETE' then item:=old; else item:=new; end if;
  if tg_table_name='floor_passages' then
    update ledger_private.scene_floors set revision=revision+1 where id in (item.from_floor,item.to_floor);
  else
    update ledger_private.scene_floors set revision=revision+1 where id=item.floor_id;
  end if;
  return null;
end $$;
create trigger touch_room_floor after insert or update or delete on ledger_private.scene_rooms
  for each row execute function ledger_private.touch_content_floor();
create trigger touch_barrier_floor after insert or update or delete on ledger_private.scene_barriers
  for each row execute function ledger_private.touch_content_floor();
create trigger touch_sketch_floor after insert or update or delete on ledger_private.floor_sketches
  for each row execute function ledger_private.touch_content_floor();
create trigger touch_feature_floor after insert or update or delete on ledger_private.floor_features
  for each row execute function ledger_private.touch_content_floor();
create trigger touch_passage_floors after insert or update or delete on ledger_private.floor_passages
  for each row execute function ledger_private.touch_content_floor();

revoke all on function ledger_private.reject_deleted_map_id(), ledger_private.increment_floor_revision(),
  ledger_private.touch_floor_scene(), ledger_private.touch_content_floor() from public,anon,authenticated;

create or replace function public.ledger_map_catalog(p_campaign uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'revision',s.revision,'floors',(
    select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'elevation',f.elevation_ft,'revision',f.revision)
      order by f.elevation_ft,f.created_at,f.id),'[]') from ledger_private.scene_floors f where f.scene_id=s.id
  )) order by s.created_at,s.id),'[]')
  from ledger_private.scenes s join public.ledger_campaigns c on c.id=s.campaign_id
  where c.id=p_campaign and c.dm_id=auth.uid()
$$;

create function public.ledger_manage_map(p_campaign uuid,p_operation text,p_scene uuid,p_floor uuid,p_revision bigint,p_value jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare map_revision bigint; target_revision bigint; new_name text; new_elevation int;
begin
  -- All preparation and image commands acquire this same lock before editing.
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found then raise exception 'Map management unavailable.'; end if;
  select revision into map_revision from ledger_private.scenes where id=p_scene and campaign_id=p_campaign;
  if not found then raise exception 'Map management unavailable.'; end if;
  if p_operation in ('edit_floor','delete_floor') then
    select revision into target_revision from ledger_private.scene_floors where id=p_floor and scene_id=p_scene;
    if not found then raise exception 'Floor unavailable.'; end if;
  elsif p_operation in ('edit_map','delete_map') and p_floor is null then
    target_revision:=map_revision;
  else
    raise exception 'Invalid map management command.';
  end if;
  if target_revision is distinct from p_revision then raise exception 'Map or floor changed. Reload maps and review your change.'; end if;

  if p_operation in ('edit_map','edit_floor') then
    new_name:=btrim(p_value->>'name');
    if jsonb_typeof(p_value->'name') is distinct from 'string' or length(new_name) not between 1 and 100 then
      raise exception 'Enter a name between 1 and 100 characters.';
    end if;
    if p_operation='edit_map' then
      update ledger_private.scenes set name=new_name,revision=revision+1 where id=p_scene and name<>new_name;
    else
      if jsonb_typeof(p_value->'elevation') is distinct from 'number' or p_value->>'elevation' !~ '^-?[0-9]{1,6}$' then
        raise exception 'Enter a whole-number elevation between -100000 and 100000 feet.';
      end if;
      new_elevation:=(p_value->>'elevation')::int;
      if new_elevation not between -100000 and 100000 then
        raise exception 'Enter a whole-number elevation between -100000 and 100000 feet.';
      end if;
      if exists(select from ledger_private.floor_passages p
        join ledger_private.scene_floors source on source.id=p.from_floor
        join ledger_private.scene_floors destination on destination.id=p.to_floor
        where not p.erased and p.kind='pit' and (
          (p.from_floor=p_floor and new_elevation<=destination.elevation_ft) or
          (p.to_floor=p_floor and new_elevation>=source.elevation_ft))) then
        raise exception 'This elevation would prevent a pit from leading down.';
      end if;
      update ledger_private.scene_floors set name=new_name,elevation_ft=new_elevation
        where id=p_floor and (name,elevation_ft) is distinct from (new_name,new_elevation);
    end if;
  else
    if p_value->'confirm' is distinct from 'true'::jsonb then raise exception 'Confirm deletion first.'; end if;
    if p_operation='delete_floor' then
      if not exists(select from ledger_private.scene_floors where scene_id=p_scene and id<>p_floor) then
        raise exception 'A map must keep at least one floor.';
      end if;
      insert into ledger_private.deleted_map_ids(kind,id,campaign_id) values('floor',p_floor,p_campaign);
      delete from ledger_private.scene_floors where id=p_floor;
    else
      insert into ledger_private.deleted_map_ids(kind,id,campaign_id) values('scene',p_scene,p_campaign);
      insert into ledger_private.deleted_map_ids(kind,id,campaign_id)
        select 'floor',id,p_campaign from ledger_private.scene_floors where scene_id=p_scene;
      delete from ledger_private.scenes where id=p_scene;
    end if;
  end if;
end $$;
revoke all on function public.ledger_manage_map(uuid,text,uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.ledger_manage_map(uuid,text,uuid,uuid,bigint,jsonb) to authenticated;
