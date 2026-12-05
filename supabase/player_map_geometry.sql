-- Apply after player_maps.sql. A disclosure stores a copy of approved geometry.
create table ledger_private.map_geometry_shares (
  floor_id uuid not null references ledger_private.scene_floors(id) on delete cascade,
  source_kind text not null check(source_kind in ('room','sketch','feature')),
  source_id uuid not null,
  public_id uuid not null unique default gen_random_uuid(),
  geometry jsonb,
  source_revision integer,
  previous_command uuid,
  last_command uuid not null,
  primary key(floor_id,source_kind,source_id)
);
alter table ledger_private.map_geometry_shares enable row level security;
revoke all on ledger_private.map_geometry_shares from public,anon,authenticated;
create trigger touch_geometry_share_floor after insert or update or delete on ledger_private.map_geometry_shares
  for each row execute function ledger_private.touch_content_floor();

create function public.ledger_map_geometry_shares(p_campaign uuid,p_floor uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('sourceKind',d.source_kind,'sourceId',d.source_id,
    'shared',d.geometry is not null,'sourceRevision',d.source_revision,'lastCommand',d.last_command,
    'geometry',d.geometry) order by d.source_kind,d.source_id)
    from ledger_private.map_geometry_shares d where d.floor_id=f.id),'[]'::jsonb)
  from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
  join public.ledger_campaigns c on c.id=s.campaign_id where c.id=p_campaign and f.id=p_floor and c.dm_id=auth.uid()
$$;

create function public.ledger_set_map_geometry_share(p_campaign uuid,p_floor uuid,p_source_kind text,p_source uuid,
  p_source_revision integer,p_previous uuid,p_command uuid,p_shared boolean) returns void
language plpgsql security definer set search_path='' as $$
declare
  scene uuid; prior ledger_private.map_geometry_shares%rowtype; snapshot jsonb; current_revision integer;
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found then raise exception 'Geometry sharing unavailable.'; end if;
  select f.scene_id into scene from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
    where f.id=p_floor and s.campaign_id=p_campaign;
  if not found then raise exception 'Geometry sharing unavailable.'; end if;
  if p_source is null or p_source_kind is null or p_source_kind not in ('room','sketch','feature') or
    p_command is null or p_shared is null or (p_shared and (p_source_revision is null or p_source_revision<0)) or
    (not p_shared and p_source_revision is not null) then raise exception 'Invalid geometry sharing request.'; end if;

  select * into prior from ledger_private.map_geometry_shares
    where floor_id=p_floor and source_kind=p_source_kind and source_id=p_source;
  if prior.last_command=p_command and prior.previous_command is not distinct from p_previous and
    prior.source_revision is not distinct from p_source_revision and (prior.geometry is not null)=p_shared then return; end if;
  if prior.last_command is distinct from p_previous or p_command=p_previous then
    raise exception 'Sharing changed. Reload shared geometry.'; end if;

  if p_shared then
    -- Construct every public field from a typed, bounded source column. Never accept a client geometry payload.
    case p_source_kind
      when 'room' then
        select r.revision,jsonb_build_object('kind','room','x',r.x_ft,'y',r.y_ft,'width',r.width_ft,'depth',r.depth_ft)
          into current_revision,snapshot from ledger_private.scene_rooms r where r.id=p_source and r.floor_id=p_floor and not r.erased;
      when 'sketch' then
        select d.revision,jsonb_build_object('kind',d.kind,'points',d.points)
          into current_revision,snapshot from ledger_private.floor_sketches d where d.id=p_source and d.floor_id=p_floor
          and d.visible and d.kind in ('freehand','polygon') and ledger_private.valid_sketch_points(d.kind,d.points);
      when 'feature' then
        select f.revision,jsonb_build_object('kind',f.kind,'x',f.x_ft,'y',f.y_ft,'width',f.width_ft,'depth',f.depth_ft)
          into current_revision,snapshot from ledger_private.floor_features f where f.id=p_source and f.floor_id=p_floor
          and f.visible and f.kind in ('terrain','obstacle','object');
    end case;
    if snapshot is null or current_revision<>p_source_revision then
      raise exception 'Source unavailable or changed. Refresh the floor.'; end if;
    if prior.geometry is null and (select count(*) from ledger_private.map_geometry_shares d
      join ledger_private.scene_floors f on f.id=d.floor_id where f.scene_id=scene and d.geometry is not null)>=256 then
      raise exception 'A map can share up to 256 shapes.'; end if;
  elsif prior.geometry is null then
    raise exception 'This shape is already withdrawn.';
  end if;
  insert into ledger_private.map_geometry_shares(floor_id,source_kind,source_id,geometry,source_revision,previous_command,last_command)
    values(p_floor,p_source_kind,p_source,snapshot,p_source_revision,p_previous,p_command)
    on conflict(floor_id,source_kind,source_id) do update set geometry=excluded.geometry,
      source_revision=excluded.source_revision,previous_command=excluded.previous_command,last_command=excluded.last_command;
  if prior.geometry is distinct from snapshot and exists(select from ledger_private.map_publications p
    where p.floor_id=p_floor and p.campaign_id=p_campaign and p.published) then
    update public.ledger_campaigns set revision=revision+1 where id=p_campaign;
  end if;
end $$;

create function public.ledger_player_map_geometry(p_campaign uuid,p_sheet text,p_map uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_agg(d.geometry || jsonb_build_object('id',d.public_id) order by d.public_id)
    from ledger_private.map_geometry_shares d where d.floor_id=p.floor_id and d.geometry is not null),'[]'::jsonb)
  from ledger_private.map_publications p where p.campaign_id=p_campaign and p.published and p.public_id=p_map
  and exists(select from public.ledger_campaign_sheets m where m.campaign_id=p_campaign
    and m.user_id=auth.uid() and m.character_id=p_sheet)
$$;

revoke all on function public.ledger_map_geometry_shares(uuid,uuid),
  public.ledger_set_map_geometry_share(uuid,uuid,text,uuid,integer,uuid,uuid,boolean),
  public.ledger_player_map_geometry(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.ledger_map_geometry_shares(uuid,uuid),
  public.ledger_set_map_geometry_share(uuid,uuid,text,uuid,integer,uuid,uuid,boolean),
  public.ledger_player_map_geometry(uuid,text,uuid) to authenticated;
