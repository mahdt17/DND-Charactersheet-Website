-- Campaign-owned map preparation. Player projections will expose individually authorized geometry.
create table ledger_private.scenes (
  id uuid primary key,
  campaign_id uuid not null references public.ledger_campaigns(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create index scenes_campaign_idx on ledger_private.scenes(campaign_id,created_at);
-- A slot reserves space for one 2 MiB WebP. Keep its owner and immutable path
-- after campaign deletion so the DM can remove bytes through the Storage API.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('ledger-map-images','ledger-map-images',false,2097152,array['image/webp']);

create table ledger_private.map_images (
  path text primary key,
  campaign_id uuid references public.ledger_campaigns(id) on delete set null,
  owner_id uuid not null,
  content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'),
  reserved_until timestamptz not null,
  cleanup_claimed boolean not null default false
);
create unique index map_images_active_hash on ledger_private.map_images(campaign_id,content_hash)
  where not cleanup_claimed;
create index map_images_owner_idx on ledger_private.map_images(owner_id);
alter table ledger_private.map_images enable row level security;
revoke all on ledger_private.map_images from public,anon,authenticated;
create table ledger_private.scene_floors (
  id uuid primary key,
  scene_id uuid not null references ledger_private.scenes(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  image_path text references ledger_private.map_images(path),
  image_scale numeric check(image_scale is null or (image_scale>0 and image_scale<=1000 and image_path is not null)),
  image_revision integer not null default 0,
  image_command uuid,
  elevation_ft integer not null check(elevation_ft between -100000 and 100000),
  created_at timestamptz not null default now()
);
create index scene_floors_image_idx on ledger_private.scene_floors(image_path) where image_path is not null;
create index scene_floors_scene_idx on ledger_private.scene_floors(scene_id,elevation_ft);
create function ledger_private.valid_sketch_points(kind text, points jsonb) returns boolean
language plpgsql immutable strict set search_path='' as $$
declare p jsonb; first_point jsonb; previous jsonb; area integer:=0;
begin
  if jsonb_typeof(points)<>'array' then return false; end if;
  if jsonb_array_length(points) not between (case when kind='polygon' then 3 else 2 end) and 128 then return false; end if;
  for p in select value from jsonb_array_elements(points) loop
    if jsonb_typeof(p)<>'array' then return false; end if;
    if jsonb_array_length(p)<>2 or jsonb_typeof(p->0)<>'number' or jsonb_typeof(p->1)<>'number'
       or (p->>0)!~'^[0-9]{1,3}$' or (p->>1)!~'^[0-9]{1,3}$' then return false; end if;
    if (p->>0)::int>200 or (p->>1)::int>150 or p=previous then return false; end if;
    if previous is null then first_point:=p;
    else area:=area+(previous->>0)::int*(p->>1)::int-(p->>0)::int*(previous->>1)::int; end if;
    previous:=p;
  end loop;
  return kind='freehand' or (previous<>first_point and
    area+(previous->>0)::int*(first_point->>1)::int-(first_point->>0)::int*(previous->>1)::int<>0);
end $$;
create table ledger_private.floor_sketches (
  id uuid primary key,
  floor_id uuid not null references ledger_private.scene_floors(id) on delete cascade,
  kind text not null check(kind in ('freehand','polygon')),
  points jsonb not null check(ledger_private.valid_sketch_points(kind,points)),
  visible boolean not null default true, revision integer not null default 0,
  last_command uuid, created_at timestamptz not null default clock_timestamp()
);
create index floor_sketches_floor_idx on ledger_private.floor_sketches(floor_id);
alter table ledger_private.floor_sketches enable row level security;
revoke all on ledger_private.floor_sketches from public,anon,authenticated;
revoke all on function ledger_private.valid_sketch_points(text,jsonb) from public,anon,authenticated;
create table ledger_private.floor_features (
  id uuid primary key,
  floor_id uuid not null references ledger_private.scene_floors(id) on delete cascade,
  kind text not null check(kind in ('terrain','obstacle','object','note')),
  label text not null check(length(label)<=100 and label ~ '[^[:space:]]'),
  x_ft integer not null check(x_ft between 0 and 199), y_ft integer not null check(y_ft between 0 and 149),
  width_ft integer not null check(width_ft between 1 and 200-x_ft),
  depth_ft integer not null check(depth_ft between 1 and 150-y_ft),
  visible boolean not null, revision integer not null default 0 check(revision>=0),
  last_command uuid not null
);
create index floor_features_floor_idx on ledger_private.floor_features(floor_id);
alter table ledger_private.floor_features enable row level security;
revoke all on ledger_private.floor_features from public,anon,authenticated;
create table ledger_private.scene_rooms (
  id uuid primary key,
  revision integer not null default 0,
  last_edit_command uuid,
  original_bounds integer[], -- Keep the creation receipt only when the first edit changes it.
  erased boolean not null default false,
  floor_id uuid not null references ledger_private.scene_floors(id) on delete cascade,
  x_ft integer not null check(x_ft between 0 and 195), y_ft integer not null check(y_ft between 0 and 145),
  width_ft integer not null check(width_ft>=5 and width_ft<=200-x_ft),
  depth_ft integer not null check(depth_ft>=5 and depth_ft<=150-y_ft)
);
create index scene_rooms_floor_idx on ledger_private.scene_rooms(floor_id);
create table ledger_private.scene_barriers (
  id uuid primary key,
  floor_id uuid not null references ledger_private.scene_floors(id) on delete cascade,
  kind text not null check(kind in ('wall','door')),
  x1 integer not null check(x1 between 0 and 200), y1 integer not null check(y1 between 0 and 150),
  x2 integer not null check(x2 between 0 and 200), y2 integer not null check(y2 between 0 and 150),
  is_open boolean not null default false check(kind='door' or not is_open),
  revision integer not null default 0,
  erased boolean not null default false,
  check(x1<>x2 or y1<>y2)
);
create index scene_barriers_floor_idx on ledger_private.scene_barriers(floor_id);
alter table ledger_private.scene_barriers enable row level security;
revoke all on ledger_private.scene_barriers from public,anon,authenticated;
create table ledger_private.floor_passages (
  id uuid primary key,
  from_floor uuid not null references ledger_private.scene_floors(id) on delete cascade,
  to_floor uuid not null references ledger_private.scene_floors(id) on delete cascade,
  from_x integer not null check(from_x between 0 and 200), from_y integer not null check(from_y between 0 and 150),
  to_x integer not null check(to_x between 0 and 200), to_y integer not null check(to_y between 0 and 150),
  kind text not null check(kind in ('stairs','ladder','pit')),
  erased boolean not null default false,
  check(from_floor<>to_floor)
);
create index floor_passages_from_idx on ledger_private.floor_passages(from_floor);
create index floor_passages_to_idx on ledger_private.floor_passages(to_floor);
alter table ledger_private.floor_passages enable row level security;
revoke all on ledger_private.floor_passages from public,anon,authenticated;
alter table ledger_private.scenes enable row level security;
alter table ledger_private.scene_floors enable row level security;
alter table ledger_private.scene_rooms enable row level security;
revoke all on ledger_private.scenes,ledger_private.scene_floors,ledger_private.scene_rooms from public,anon,authenticated;

create function public.ledger_map_catalog(p_campaign uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'floors',(
   select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'elevation',f.elevation_ft)
     order by f.elevation_ft,f.created_at,f.id),'[]') from ledger_private.scene_floors f where f.scene_id=s.id
 )) order by s.created_at,s.id),'[]')
 from ledger_private.scenes s join public.ledger_campaigns c on c.id=s.campaign_id
 where c.id=p_campaign and c.dm_id=auth.uid()
$$;

create function public.ledger_map_floor(p_campaign uuid,p_floor uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',f.id,'image',jsonb_build_object('path',f.image_path,'scale',f.image_scale,
   'revision',f.image_revision,'commandId',f.image_command),'rooms',(select coalesce(jsonb_agg(jsonb_build_object(
   'id',r.id,'x',r.x_ft,'y',r.y_ft,'width',r.width_ft,'depth',r.depth_ft,'revision',r.revision) order by r.id),'[]')
   from ledger_private.scene_rooms r where r.floor_id=f.id and not r.erased),
   'features',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'label',a.label,
     'x',a.x_ft,'y',a.y_ft,'width',a.width_ft,'depth',a.depth_ft,'visible',a.visible,
     'revision',a.revision,'lastCommand',a.last_command) order by a.id),'[]')
     from ledger_private.floor_features a where a.floor_id=f.id),
   'sketches',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'revision',s.revision,'visible',s.visible,'lastCommand',s.last_command)
     || case when s.visible then jsonb_build_object('kind',s.kind,'points',s.points) else '{}'::jsonb end
     order by s.created_at,s.id),'[]') from ledger_private.floor_sketches s where s.floor_id=f.id),
   'barriers',(select coalesce(jsonb_agg(jsonb_build_object(
     'id',b.id,'kind',b.kind,'x1',b.x1,'y1',b.y1,'x2',b.x2,'y2',b.y2,
     'open',b.is_open,'revision',b.revision) order by b.id),'[]')
     from ledger_private.scene_barriers b where b.floor_id=f.id and not b.erased),
   'passages',(select coalesce(jsonb_agg(jsonb_build_object(
     'id',p.id,'kind',p.kind,'fromFloor',p.from_floor,'toFloor',p.to_floor,
     'fromX',p.from_x,'fromY',p.from_y,'toX',p.to_x,'toY',p.to_y) order by p.id),'[]')
     from ledger_private.floor_passages p where (p.from_floor=f.id or p.to_floor=f.id) and not p.erased))
 from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
 join public.ledger_campaigns c on c.id=s.campaign_id where c.id=p_campaign and c.dm_id=auth.uid() and f.id=p_floor
$$;

-- Each immutable insert is identified by its client-generated instance UUID. A retry is
-- accepted only for exactly the same parent and payload. Existing maps aren't overwritten.
create function public.ledger_prepare_map(p_campaign uuid,p_operation text,p_id uuid,p_parent uuid,p_value jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare n text:=btrim(p_value->>'name'); elevation integer; x integer;y integer;w integer;d integer;
  barrier ledger_private.scene_barriers%rowtype;
  target_room ledger_private.scene_rooms%rowtype;
  feature ledger_private.floor_features%rowtype; feature_visible boolean;
  sketch ledger_private.floor_sketches%rowtype; command_id uuid; show_sketch boolean;
  expected_revision integer; requested_open boolean;
begin
 perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
 if not found or p_id is null then raise exception 'Map preparation unavailable'; end if;
 case p_operation
 when 'scene' then
   if p_parent is not null then raise exception 'Invalid scene parent'; end if;
   if not exists(select from ledger_private.scenes where id=p_id) and (select count(*) from ledger_private.scenes where campaign_id=p_campaign)>=30 then raise exception 'Campaign map limit reached'; end if;
   insert into ledger_private.scenes(id,campaign_id,name) values(p_id,p_campaign,n) on conflict(id) do nothing;
   if not exists(select from ledger_private.scenes where id=p_id and campaign_id=p_campaign and name=n) then raise exception 'Map change conflict'; end if;
   insert into ledger_private.scene_floors(id,scene_id,name,elevation_ft) values(p_id,p_id,'Ground floor',0) on conflict(id) do nothing;
   if not exists(select from ledger_private.scene_floors where id=p_id and scene_id=p_id) then raise exception 'Map change conflict'; end if;
 when 'floor' then
   perform 1 from ledger_private.scenes where id=p_parent and campaign_id=p_campaign;
   if not found then raise exception 'Map unavailable'; end if;
   if not exists(select from ledger_private.scene_floors where id=p_id) and (select count(*) from ledger_private.scene_floors where scene_id=p_parent)>=32 then raise exception 'Map floor limit reached'; end if;
   elevation:=(p_value->>'elevation')::integer;
   insert into ledger_private.scene_floors(id,scene_id,name,elevation_ft) values(p_id,p_parent,n,elevation) on conflict(id) do nothing;
   if not exists(select from ledger_private.scene_floors where id=p_id and scene_id=p_parent and name=n and elevation_ft=elevation) then raise exception 'Map change conflict'; end if;
 when 'room' then
   perform 1 from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id where f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Map unavailable'; end if;
   if not exists(select from ledger_private.scene_rooms where id=p_id) and (select count(*) from ledger_private.scene_rooms where floor_id=p_parent)>=2048 then raise exception 'Floor drawing limit reached'; end if;
   x:=(p_value->>'x')::int; y:=(p_value->>'y')::int; w:=(p_value->>'width')::int; d:=(p_value->>'depth')::int;
   insert into ledger_private.scene_rooms(id,floor_id,x_ft,y_ft,width_ft,depth_ft) values(p_id,p_parent,x,y,w,d) on conflict(id) do nothing;
   if not exists(select from ledger_private.scene_rooms where id=p_id and floor_id=p_parent
     and coalesce(original_bounds,array[x_ft,y_ft,width_ft,depth_ft])=array[x,y,w,d]) then raise exception 'Map change conflict'; end if;
 when 'edit_room' then
   select r.* into target_room from ledger_private.scene_rooms r
     join ledger_private.scene_floors f on f.id=r.floor_id join ledger_private.scenes s on s.id=f.scene_id
     where r.id=p_id and f.id=p_parent and s.campaign_id=p_campaign and not r.erased;
   if not found then raise exception 'Room unavailable'; end if;
   expected_revision:=(p_value->>'revision')::integer;
   x:=(p_value->>'x')::integer; y:=(p_value->>'y')::integer;
   w:=(p_value->>'width')::integer; d:=(p_value->>'depth')::integer;
   if expected_revision is null or expected_revision<0 or x is null or y is null or w is null or d is null
     then raise exception 'Invalid room edit'; end if;
   if (target_room.x_ft,target_room.y_ft,target_room.width_ft,target_room.depth_ft)=(x,y,w,d)
     and (target_room.revision=expected_revision or (target_room.revision=expected_revision::bigint+1
       and target_room.last_edit_command is not distinct from (p_value->>'commandId')::uuid)) then return; end if;
   if target_room.revision<>expected_revision then raise exception 'Room changed. Refresh the floor and select it again.'; end if;
   update ledger_private.scene_rooms set original_bounds=coalesce(original_bounds,array[x_ft,y_ft,width_ft,depth_ft]),
     x_ft=x,y_ft=y,width_ft=w,depth_ft=d,revision=revision+1,last_edit_command=(p_value->>'commandId')::uuid where id=p_id;
 when 'floor_feature' then
   perform 1 from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
     where f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Floor unavailable'; end if;
   if exists(select from (values ('kind','string'),('label','string'),('commandId','string'),('visible','boolean'),
       ('x','number'),('y','number'),('width','number'),('depth','number'),('revision','number')) as field(key,kind)
       where jsonb_typeof(p_value->field.key) is distinct from field.kind) then raise exception 'Invalid floor feature'; end if;
   x:=(p_value->>'x')::integer; y:=(p_value->>'y')::integer;
   w:=(p_value->>'width')::integer; d:=(p_value->>'depth')::integer;
   expected_revision:=(p_value->>'revision')::integer; command_id:=(p_value->>'commandId')::uuid;
   feature_visible:=(p_value->>'visible')::boolean;
   if expected_revision < -1 then raise exception 'Invalid floor feature'; end if;
   select * into feature from ledger_private.floor_features where id=p_id and floor_id=p_parent;
   if found then
     if feature.revision=expected_revision::bigint+1 and feature.last_command=command_id and
       (feature.kind,feature.label,feature.x_ft,feature.y_ft,feature.width_ft,feature.depth_ft,feature.visible)
         =(p_value->>'kind',p_value->>'label',x,y,w,d,feature_visible) then return; end if;
     if feature.revision<>expected_revision or feature.last_command=command_id then
       raise exception 'Feature changed. Refresh the floor.'; end if;
     update ledger_private.floor_features set kind=p_value->>'kind',label=p_value->>'label',x_ft=x,y_ft=y,
       width_ft=w,depth_ft=d,visible=feature_visible,revision=revision+1,last_command=command_id where id=p_id;
   else
     if expected_revision<>-1 then raise exception 'Feature changed. Refresh the floor.'; end if;
     if (select count(*) from ledger_private.floor_features where floor_id=p_parent)>=256 then raise exception 'Floor feature limit reached'; end if;
     insert into ledger_private.floor_features(id,floor_id,kind,label,x_ft,y_ft,width_ft,depth_ft,visible,last_command)
       values(p_id,p_parent,p_value->>'kind',p_value->>'label',x,y,w,d,feature_visible,command_id) on conflict(id) do nothing;
     if not found then raise exception 'Feature changed. Refresh the floor.'; end if;
   end if;
 when 'sketch','sketch_state' then
   perform 1 from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
     where f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Floor unavailable'; end if;
   if p_operation='sketch' then
     if not exists(select from ledger_private.floor_sketches where id=p_id) and
       (select count(*) from ledger_private.floor_sketches where floor_id=p_parent)>=256 then raise exception 'Floor drawing limit reached'; end if;
     insert into ledger_private.floor_sketches(id,floor_id,kind,points)
       values(p_id,p_parent,p_value->>'kind',p_value->'points') on conflict(id) do nothing;
     if not exists(select from ledger_private.floor_sketches where id=p_id and floor_id=p_parent
       and kind=p_value->>'kind' and points=p_value->'points') then raise exception 'Drawing change conflict'; end if;
   else
     select * into sketch from ledger_private.floor_sketches where id=p_id and floor_id=p_parent;
     if not found then raise exception 'Drawing unavailable'; end if;
     expected_revision:=(p_value->>'revision')::integer; command_id:=(p_value->>'commandId')::uuid;
     if expected_revision is null or expected_revision<0 or command_id is null or jsonb_typeof(p_value->'visible') is distinct from 'boolean'
       then raise exception 'Invalid drawing change'; end if;
     show_sketch:=(p_value->>'visible')::boolean;
     if sketch.revision=expected_revision::bigint+1 and sketch.last_command=command_id and sketch.visible=show_sketch then return; end if;
     if sketch.revision<>expected_revision or sketch.visible=show_sketch then raise exception 'Drawing changed. Refresh the floor.'; end if;
     update ledger_private.floor_sketches set visible=show_sketch,revision=revision+1,last_command=command_id where id=p_id;
   end if;
 when 'barrier' then
   perform 1 from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
     where f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Map unavailable'; end if;
   if not exists(select from ledger_private.scene_barriers where id=p_id) and
     (select count(*) from ledger_private.scene_barriers where floor_id=p_parent)>=2048 then raise exception 'Floor barrier limit reached'; end if;
   insert into ledger_private.scene_barriers(id,floor_id,kind,x1,y1,x2,y2)
     values(p_id,p_parent,p_value->>'kind',(p_value->>'x1')::integer,(p_value->>'y1')::integer,
       (p_value->>'x2')::integer,(p_value->>'y2')::integer) on conflict(id) do nothing;
   if not exists(select from ledger_private.scene_barriers b where b.id=p_id and b.floor_id=p_parent
     and (b.kind,b.x1,b.y1,b.x2,b.y2)=(p_value->>'kind',(p_value->>'x1')::integer,(p_value->>'y1')::integer,
       (p_value->>'x2')::integer,(p_value->>'y2')::integer)) then raise exception 'Barrier change conflict'; end if;
 when 'door_state' then
   select b.* into barrier from ledger_private.scene_barriers b
     join ledger_private.scene_floors f on f.id=b.floor_id join ledger_private.scenes s on s.id=f.scene_id
     where b.id=p_id and b.floor_id=p_parent and s.campaign_id=p_campaign and b.kind='door' and not b.erased;
   if not found then raise exception 'Door unavailable'; end if;
   expected_revision:=(p_value->>'revision')::integer;
   if expected_revision is null or expected_revision<0 or jsonb_typeof(p_value->'open') is distinct from 'boolean'
     then raise exception 'Invalid door state'; end if;
   requested_open:=(p_value->>'open')::boolean;
   if barrier.revision=expected_revision and barrier.is_open<>requested_open then
     update ledger_private.scene_barriers set is_open=requested_open,revision=revision+1 where id=p_id;
   elsif not (barrier.is_open=requested_open and barrier.revision in (expected_revision,expected_revision::bigint+1)) then
     raise exception 'Door changed. Refresh the floor.';
   end if;
 when 'erase_barrier' then
   update ledger_private.scene_barriers b set erased=true from ledger_private.scene_floors f
     join ledger_private.scenes s on s.id=f.scene_id
     where b.id=p_id and b.floor_id=f.id and f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Barrier unavailable'; end if;
 when 'passage' then
   perform 1 from ledger_private.scene_floors a join ledger_private.scenes s on s.id=a.scene_id
     join ledger_private.scene_floors b on b.scene_id=s.id
     where a.id=p_parent and b.id=(p_value->>'toFloor')::uuid and a.id<>b.id and s.campaign_id=p_campaign
       and (p_value->>'kind'<>'pit' or b.elevation_ft<a.elevation_ft);
   if not found then raise exception 'Choose a different floor in this map. Pits must lead down.'; end if;
   if not exists(select from ledger_private.floor_passages where id=p_id) and exists(
     select from (values(p_parent),((p_value->>'toFloor')::uuid)) as ends(floor_id) where
     (select count(*) from ledger_private.floor_passages p where p.from_floor=ends.floor_id or p.to_floor=ends.floor_id)>=256
   ) then raise exception 'Floor passage limit reached'; end if;
   insert into ledger_private.floor_passages(id,from_floor,to_floor,kind,from_x,from_y,to_x,to_y)
   values(p_id,p_parent,(p_value->>'toFloor')::uuid,p_value->>'kind',(p_value->>'fromX')::int,
     (p_value->>'fromY')::int,(p_value->>'toX')::int,(p_value->>'toY')::int) on conflict(id) do nothing;
   if not exists(select from ledger_private.floor_passages where id=p_id and from_floor=p_parent and
     (to_floor,kind,from_x,from_y,to_x,to_y)=((p_value->>'toFloor')::uuid,p_value->>'kind',(p_value->>'fromX')::int,
     (p_value->>'fromY')::int,(p_value->>'toX')::int,(p_value->>'toY')::int)) then raise exception 'Passage change conflict'; end if;
 when 'erase_passage' then
   update ledger_private.floor_passages p set erased=true from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
     where p.id=p_id and f.id in (p.from_floor,p.to_floor) and f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Passage unavailable'; end if;
 when 'erase' then
   select r.* into target_room from ledger_private.scene_rooms r join ledger_private.scene_floors f on f.id=r.floor_id
     join ledger_private.scenes s on s.id=f.scene_id where r.id=p_id and f.id=p_parent and s.campaign_id=p_campaign;
   if not found then raise exception 'Room unavailable'; end if;
   -- Older clients can erase rooms that have never been moved or resized.
   expected_revision:=coalesce((p_value->>'revision')::integer,0);
   if target_room.revision<>expected_revision then raise exception 'Room changed. Refresh the floor and select it again.'; end if;
   if not target_room.erased then update ledger_private.scene_rooms set erased=true where id=p_id; end if;
 else raise exception 'Unknown map command';
 end case;
end $$;
revoke all on function public.ledger_prepare_map(uuid,text,uuid,uuid,jsonb), public.ledger_map_catalog(uuid), public.ledger_map_floor(uuid,uuid) from public,anon;
grant execute on function public.ledger_prepare_map(uuid,text,uuid,uuid,jsonb), public.ledger_map_catalog(uuid), public.ledger_map_floor(uuid,uuid) to authenticated;

-- Storage policies use definer functions because clients have no direct access
-- to private image reservations. SELECT also permits cleanup of claimed keys.
create function ledger_private.map_image_access(p_path text,p_action text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from ledger_private.map_images a where a.path=p_path and a.owner_id=auth.uid()
    and case p_action
      when 'remove' then a.cleanup_claimed
      when 'read' then a.cleanup_claimed or exists(select from public.ledger_campaigns c where c.id=a.campaign_id and c.dm_id=auth.uid())
      when 'insert' then not a.cleanup_claimed and a.reserved_until>statement_timestamp()
        and exists(select from public.ledger_campaigns c where c.id=a.campaign_id and c.dm_id=auth.uid())
      else false end)
$$;
revoke all on function ledger_private.map_image_access(text,text) from public,anon;
grant execute on function ledger_private.map_image_access(text,text) to authenticated;
create policy ledger_map_image_select on storage.objects for select to authenticated
  using (bucket_id='ledger-map-images' and ledger_private.map_image_access(name,'read'));
create policy ledger_map_image_insert on storage.objects for insert to authenticated
  with check (bucket_id='ledger-map-images' and ledger_private.map_image_access(name,'insert'));
create policy ledger_map_image_delete on storage.objects for delete to authenticated
  using (bucket_id='ledger-map-images' and ledger_private.map_image_access(name,'remove'));

-- Storage can authorize a request before uploading bytes. Serialize its actual
-- metadata commit with cleanup, including uploads already in flight at expiry.
create function ledger_private.check_map_image_write() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.bucket_id='ledger-map-images' then
    if (new.bucket_id,new.name,new.version) is distinct from (old.bucket_id,old.name,old.version) then
      raise exception 'Map images are immutable';
    end if;
    return new;
  end if;
  perform 1 from ledger_private.map_images where path=new.name and campaign_id is not null
    and not cleanup_claimed and reserved_until>clock_timestamp() for share;
  if not found then raise exception 'Map image reservation expired'; end if;
  return new;
end $$;
revoke all on function ledger_private.check_map_image_write() from public,anon,authenticated;
create trigger ledger_map_image_check_insert after insert on storage.objects for each row
  when (new.bucket_id='ledger-map-images') execute function ledger_private.check_map_image_write();
create trigger ledger_map_image_check_update after update of bucket_id,name,version on storage.objects for each row
  when (old.bucket_id='ledger-map-images' or new.bucket_id='ledger-map-images') execute function ledger_private.check_map_image_write();

create function ledger_private.map_image_uploaded(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from storage.objects o where o.bucket_id='ledger-map-images' and o.name=p_path
    and o.metadata->>'mimetype'='image/webp'
    and case when o.metadata->>'size' ~ '^[0-9]{1,7}$' then (o.metadata->>'size')::int between 1 and 2097152 else false end)
$$;
revoke all on function ledger_private.map_image_uploaded(text) from public,anon,authenticated;

create function public.ledger_reserve_map_image(p_campaign uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare object_path text;
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found then raise exception 'Map image unavailable'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid image hash'; end if;

  update ledger_private.map_images set reserved_until=clock_timestamp()+interval '15 minutes'
    where campaign_id=p_campaign and content_hash=p_hash and not cleanup_claimed and owner_id=auth.uid()
    returning path into object_path;
  if not found then
    -- Count claimed slots until the backing object has actually been removed.
    if (select count(*) from ledger_private.map_images where campaign_id=p_campaign)>=10 then
      raise exception 'All 10 campaign image slots are in use. Remove an image from every floor using it and retry. Recent uploads can hold a slot for up to 15 minutes.';
    end if;
    -- A fresh incarnation keeps delayed removes away from a later reimport.
    object_path:=p_campaign::text||'/'||gen_random_uuid()::text||'/'||p_hash||'.webp';
    insert into ledger_private.map_images(path,campaign_id,owner_id,content_hash,reserved_until)
      values(object_path,p_campaign,auth.uid(),p_hash,clock_timestamp()+interval '15 minutes');
  end if;
  return jsonb_build_object('path',object_path,'exists',ledger_private.map_image_uploaded(object_path));
end $$;

create function public.ledger_set_map_image(p_campaign uuid,p_floor uuid,p_hash text,p_scale numeric,p_revision int,p_command uuid)
returns void language plpgsql security definer set search_path='' as $$
declare floor_row ledger_private.scene_floors%rowtype; object_path text;
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found then raise exception 'Map image unavailable'; end if;
  select f.* into floor_row from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
    where f.id=p_floor and s.campaign_id=p_campaign;
  if not found then raise exception 'Map image unavailable'; end if;
  if p_revision is null or p_revision<0 or p_command is null or
    (p_hash is not null and p_hash !~ '^[0-9a-f]{64}$') or
    (p_scale is not null and (p_hash is null or not(p_scale>0 and p_scale<=1000))) then
    raise exception 'Invalid map image change';
  end if;
  if p_hash is not null then
    select path into object_path from ledger_private.map_images where campaign_id=p_campaign
      and owner_id=auth.uid() and content_hash=p_hash and not cleanup_claimed for update;
    if not found or not ledger_private.map_image_uploaded(object_path) then raise exception 'Map image unavailable'; end if;
  end if;
  if floor_row.image_revision=p_revision::bigint+1 and floor_row.image_command=p_command
    and (floor_row.image_path,floor_row.image_scale) is not distinct from (object_path,p_scale) then return; end if;
  if floor_row.image_revision<>p_revision or floor_row.image_command=p_command then
    raise exception 'Map image changed. Refresh the floor.';
  end if;
  update ledger_private.scene_floors set image_path=object_path,image_scale=p_scale,
    image_revision=image_revision+1,image_command=p_command where id=p_floor;
end $$;

create function public.ledger_claim_map_image_cleanup() returns jsonb
language plpgsql security definer set search_path='' as $$
declare object_path text; paths text[]:='{}';
begin
  for object_path in select a.path from ledger_private.map_images a where a.owner_id=auth.uid()
    and (a.cleanup_claimed or a.campaign_id is null or a.reserved_until<=clock_timestamp())
    and not exists(select from ledger_private.scene_floors f where f.image_path=a.path)
    order by a.path limit 100 for update of a skip locked
  loop
    -- Recheck with a fresh snapshot after locking the reservation. A floor
    -- might have attached between the candidate scan and acquisition of its lock.
    update ledger_private.map_images a set cleanup_claimed=true where a.path=object_path
      and (a.cleanup_claimed or a.campaign_id is null or a.reserved_until<=clock_timestamp())
      and not exists(select from ledger_private.scene_floors f where f.image_path=a.path);
    if found then paths:=array_append(paths,object_path); end if;
  end loop;
  return to_jsonb(paths);
end $$;

create function public.ledger_finish_map_image_cleanup(p_paths text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
  -- The client removes bytes with the Storage API. Drop only our own slot,
  -- and only after the Storage metadata confirms that removal has completed.
  delete from ledger_private.map_images a where a.path=any(p_paths) and a.owner_id=auth.uid() and a.cleanup_claimed
    and not exists(select from storage.objects o where o.bucket_id='ledger-map-images' and o.name=a.path);
end $$;

revoke all on function public.ledger_reserve_map_image(uuid,text),public.ledger_set_map_image(uuid,uuid,text,numeric,int,uuid),
  public.ledger_claim_map_image_cleanup(),public.ledger_finish_map_image_cleanup(text[]) from public,anon;
grant execute on function public.ledger_reserve_map_image(uuid,text),public.ledger_set_map_image(uuid,uuid,text,numeric,int,uuid),
  public.ledger_claim_map_image_cleanup(),public.ledger_finish_map_image_cleanup(text[]) to authenticated;
