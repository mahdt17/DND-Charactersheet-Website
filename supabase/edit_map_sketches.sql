-- Apply in one transaction after manage_campaign_maps.sql.
alter table ledger_private.floor_sketches
  add column original_points jsonb,
  add column last_geometry_command uuid;

-- Preserve the existing RPC for all other preparation commands.
alter function public.ledger_prepare_map(uuid,text,uuid,uuid,jsonb) set schema ledger_private;
revoke all on function ledger_private.ledger_prepare_map(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated;

create function public.ledger_prepare_map(p_campaign uuid,p_operation text,p_id uuid,p_parent uuid,p_value jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  sketch ledger_private.floor_sketches%rowtype;
  expected_revision integer;
  command_id uuid;
  new_points jsonb:=p_value->'points';
begin
  if p_operation not in ('sketch','sketch_state','edit_sketch') then
    perform ledger_private.ledger_prepare_map(p_campaign,p_operation,p_id,p_parent,p_value);
    return;
  end if;

  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found or p_id is null then raise exception 'Map preparation unavailable'; end if;
  perform 1 from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
    where f.id=p_parent and s.campaign_id=p_campaign;
  if not found then raise exception 'Floor unavailable'; end if;
  select * into sketch from ledger_private.floor_sketches where id=p_id and floor_id=p_parent;

  if p_operation='sketch' then
    if not found then
      perform ledger_private.ledger_prepare_map(p_campaign,p_operation,p_id,p_parent,p_value);
    elsif sketch.kind is distinct from (p_value->>'kind')
       or coalesce(sketch.original_points,sketch.points) is distinct from new_points then
      raise exception 'Drawing change conflict';
    end if;
    return;
  end if;
  if sketch.id is null then raise exception 'Drawing unavailable'; end if;
  command_id:=(p_value->>'commandId')::uuid;
  if p_operation='sketch_state' then
    if command_id=sketch.last_geometry_command then raise exception 'Drawing changed. Refresh the floor.'; end if;
    perform ledger_private.ledger_prepare_map(p_campaign,p_operation,p_id,p_parent,p_value);
    return;
  end if;

  expected_revision:=(p_value->>'revision')::integer;
  if expected_revision is null or expected_revision<0 or command_id is null or new_points is null
     or not ledger_private.valid_sketch_points(sketch.kind,new_points) then
    raise exception 'Invalid drawing edit.';
  end if;
  if sketch.visible and sketch.revision=expected_revision::bigint+1 and sketch.last_command=command_id
     and sketch.last_geometry_command=command_id and sketch.points=new_points then return; end if;
  if not sketch.visible or expected_revision<>sketch.revision or sketch.last_command=command_id
     or sketch.last_geometry_command=command_id or sketch.points=new_points then
    raise exception 'Drawing changed. Refresh the floor.';
  end if;
  update ledger_private.floor_sketches
    set original_points=coalesce(original_points,points),points=new_points,
        revision=revision+1,last_command=command_id,last_geometry_command=command_id
    where id=p_id;
end $$;

revoke all on function public.ledger_prepare_map(uuid,text,uuid,uuid,jsonb) from public,anon;
grant execute on function public.ledger_prepare_map(uuid,text,uuid,uuid,jsonb) to authenticated;
