begin;
insert into auth.users(id) values('61280000-0000-4000-8000-000000000001'),
  ('61280000-0000-4000-8000-000000000002'),('61280000-0000-4000-8000-000000000003');
do $$ begin
  if has_table_privilege('authenticated','ledger_private.map_geometry_shares','SELECT,INSERT,UPDATE,DELETE') or
    has_function_privilege('anon','public.ledger_map_geometry_shares(uuid,uuid)','EXECUTE') or
    has_function_privilege('anon','public.ledger_player_map_geometry(uuid,text,uuid)','EXECUTE') or
    has_function_privilege('anon','public.ledger_set_map_geometry_share(uuid,uuid,text,uuid,integer,uuid,uuid,boolean)','EXECUTE')
    then raise exception 'Unexpected geometry sharing privileges'; end if;
end $$;
set local role authenticated;
do $$
declare
  dm uuid:='61280000-0000-4000-8000-000000000001'; member uuid:='61280000-0000-4000-8000-000000000002';
  outsider uuid:='61280000-0000-4000-8000-000000000003'; c uuid; f uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
  room uuid:=gen_random_uuid(); far_room uuid:=gen_random_uuid(); drawing uuid:=gen_random_uuid(); note_id uuid:=gen_random_uuid();
  hidden_id uuid:=gen_random_uuid(); object_id uuid; feature_id uuid; public_map uuid; shape_id uuid; map2 uuid:=gen_random_uuid();
  old_cmd uuid:=gen_random_uuid(); next_cmd uuid:=gen_random_uuid(); withdrawal uuid:=gen_random_uuid();
  rev bigint; visible jsonb; first_view jsonb; k text; denied_id uuid; denied_kind text; actor uuid;
  rect jsonb:='{"x":5,"y":20,"width":10,"depth":15}';
  feature jsonb:='{"label":"SECRET GM TEXT","x":3,"y":8,"width":6,"depth":9,"revision":-1,"visible":true}';
begin
  perform set_config('request.jwt.claim.sub',dm::text,true);
  insert into public.ledger_campaigns(name) values('Public geometry fixture') returning id into c;
  perform public.ledger_prepare_map(c,'scene',f,null,'{"name":"Secret forge"}');
  perform public.ledger_prepare_map(c,'floor',other,f,'{"name":"Other floor","elevation":10}');
  perform set_config('request.jwt.claim.sub',member::text,true);
  insert into public.characters(user_id,id,name) values(member,'hero','Reader');
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',c);
  perform set_config('request.jwt.claim.sub',dm::text,true);
  select revision into rev from public.ledger_campaigns where id=c;
  perform public.ledger_prepare_map(c,'room',room,f,rect);
  perform public.ledger_prepare_map(c,'room',far_room,other,rect);
  perform public.ledger_prepare_map(c,'sketch',drawing,f,'{"kind":"polygon","points":[[0,0],[10,0],[10,10]]}');
  perform public.ledger_prepare_map(c,'floor_feature',note_id,f,feature||jsonb_build_object('kind','note','commandId',gen_random_uuid()));
  perform public.ledger_prepare_map(c,'floor_feature',hidden_id,f,feature||jsonb_build_object('kind','terrain','visible',false,'commandId',gen_random_uuid()));
  for denied_kind,denied_id in select * from (values ('feature',note_id),('feature',hidden_id),('room',far_room)) bad loop
    begin
      perform public.ledger_set_map_geometry_share(c,f,denied_kind,denied_id,0,null,gen_random_uuid(),true);
      raise exception 'Ineligible geometry shared';
    exception when raise_exception then if sqlerrm<>'Source unavailable or changed. Refresh the floor.' then raise; end if; end;
  end loop;
  foreach k in array array['image','note','actor','door','passage'] loop
    begin
      perform public.ledger_set_map_geometry_share(c,f,k,f,0,null,gen_random_uuid(),true);
      raise exception 'Unsupported source accepted';
    exception when raise_exception then if sqlerrm<>'Invalid geometry sharing request.' then raise; end if; end;
  end loop;
  perform public.ledger_set_map_geometry_share(c,f,'room',room,0,null,old_cmd,true);
  perform public.ledger_set_map_geometry_share(c,f,'room',room,0,null,old_cmd,true);
  perform public.ledger_set_map_geometry_share(c,f,'sketch',drawing,0,null,gen_random_uuid(),true);
  foreach k in array array['terrain','obstacle','object'] loop
    feature_id:=gen_random_uuid();
    perform public.ledger_prepare_map(c,'floor_feature',feature_id,f,feature||jsonb_build_object('kind',k,'commandId',gen_random_uuid()));
    perform public.ledger_set_map_geometry_share(c,f,'feature',feature_id,0,null,gen_random_uuid(),true);
    if k='object' then object_id:=feature_id; end if;
  end loop;
  if (select revision from public.ledger_campaigns where id=c)<>rev then raise exception 'Unpublished geometry emitted a campaign change'; end if;
  perform public.ledger_set_map_publication(c,f,0,gen_random_uuid(),true,'Forge');
  select revision into rev from public.ledger_campaigns where id=c;
  perform set_config('request.jwt.claim.sub',member::text,true);
  public_map:=(public.ledger_player_maps(c,'hero')#>>'{0,id}')::uuid;
  visible:=public.ledger_player_map_geometry(c,'hero',public_map);
  if visible is null or jsonb_array_length(visible)<>5 then raise exception 'Expected five shared shapes'; end if;
  if exists(select from jsonb_array_elements(visible) s where (s->>'id')::uuid in (room,drawing,object_id,f,other)
    or s-'id' is distinct from case s->>'kind'
      when 'room' then rect||'{"kind":"room"}'
      when 'polygon' then '{"kind":"polygon","points":[[0,0],[10,0],[10,10]]}'::jsonb
      when 'terrain' then '{"kind":"terrain","x":3,"y":8,"width":6,"depth":9}'::jsonb
      when 'object' then '{"kind":"object","x":3,"y":8,"width":6,"depth":9}'::jsonb
      when 'obstacle' then '{"kind":"obstacle","x":3,"y":8,"width":6,"depth":9}'::jsonb end)
    then raise exception 'Public geometry shape or fields incorrect'; end if;
  first_view:=visible;
  if public.ledger_player_map_geometry(c,'hero',f) is not null or public.ledger_player_map_geometry(c,'missing',public_map) is not null then
    raise exception 'Private floor or wrong sheet readable'; end if;
  foreach actor in array array[member,outsider] loop
    perform set_config('request.jwt.claim.sub',actor::text,true);
    if public.ledger_map_geometry_shares(c,f) is not null then raise exception 'Private disclosure records exposed'; end if;
    begin
      perform public.ledger_set_map_geometry_share(c,f,'room',room,null,old_cmd,withdrawal,false);
      raise exception 'Non-DM withdrew shape';
    exception when raise_exception then if sqlerrm<>'Geometry sharing unavailable.' then raise; end if; end;
  end loop;
  if public.ledger_player_map_geometry(c,'hero',public_map) is not null then raise exception 'Outsider read geometry'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_prepare_map(c,'edit_room',room,f,rect||jsonb_build_object('x',25,'revision',0,'commandId',gen_random_uuid()));
  perform public.ledger_prepare_map(c,'floor_feature',object_id,f,feature||jsonb_build_object('kind','note','revision',0,'commandId',gen_random_uuid()));
  perform public.ledger_prepare_map(c,'sketch_state',drawing,f,jsonb_build_object('revision',0,'visible',false,'commandId',gen_random_uuid()));
  if (select revision from public.ledger_campaigns where id=c)<>rev then raise exception 'Private source edits emitted campaign changes'; end if;
  perform set_config('request.jwt.claim.sub',member::text,true);
  if public.ledger_player_map_geometry(c,'hero',public_map) is distinct from first_view then raise exception 'Private edits changed public snapshot'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  begin
    perform public.ledger_set_map_geometry_share(c,f,'room',room,0,old_cmd,next_cmd,true);
    raise exception 'Shared stale source revision';
  exception when raise_exception then if sqlerrm<>'Source unavailable or changed. Refresh the floor.' then raise; end if; end;
  perform public.ledger_set_map_geometry_share(c,f,'room',room,1,old_cmd,next_cmd,true);
  perform public.ledger_set_map_geometry_share(c,f,'room',room,1,old_cmd,next_cmd,true);
  begin
    perform public.ledger_set_map_geometry_share(c,f,'room',room,null,old_cmd,withdrawal,false);
    raise exception 'Stale sharing record withdrawn';
  exception when raise_exception then if sqlerrm<>'Sharing changed. Reload shared geometry.' then raise; end if; end;
  if (select revision from public.ledger_campaigns where id=c)<>rev+1 then raise exception 'Republish emitted incorrect notification'; end if;
  perform set_config('request.jwt.claim.sub',member::text,true);
  visible:=public.ledger_player_map_geometry(c,'hero',public_map);
  if not visible @> '[{"kind":"room","x":25}]'::jsonb then raise exception 'Updated public room missing'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  select (s->>'lastCommand')::uuid into old_cmd from jsonb_array_elements(public.ledger_map_geometry_shares(c,f)) s
    where s->>'sourceId'=drawing::text;
  begin
    perform public.ledger_set_map_geometry_share(c,f,'sketch',drawing,1,old_cmd,gen_random_uuid(),true);
    raise exception 'Hidden drawing refreshed';
  exception when raise_exception then if sqlerrm<>'Source unavailable or changed. Refresh the floor.' then raise; end if; end;
  perform public.ledger_set_map_geometry_share(c,f,'sketch',drawing,null,old_cmd,withdrawal,false);
  perform public.ledger_set_map_geometry_share(c,f,'sketch',drawing,null,old_cmd,withdrawal,false);
  if (select revision from public.ledger_campaigns where id=c)<>rev+2 then raise exception 'Withdrawal notification mismatch'; end if;
  perform set_config('request.jwt.claim.sub',member::text,true);
  if public.ledger_player_map_geometry(c,'hero',public_map) @> '[{"kind":"polygon"}]'::jsonb then raise exception 'Withdrawn shape readable'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_map_publication(c,f,1,gen_random_uuid(),false,'Forge');
  perform set_config('request.jwt.claim.sub',member::text,true);
  if public.ledger_player_map_geometry(c,'hero',public_map) is not null then raise exception 'Unpublished floor remained readable'; end if;

  -- Four active shares remain on the first floor. Fill the remaining slots on another floor of the same map.
  perform set_config('request.jwt.claim.sub',dm::text,true);
  for i in 1..252 loop
    shape_id:=gen_random_uuid();
    perform public.ledger_prepare_map(c,'room',shape_id,other,rect);
    perform public.ledger_set_map_geometry_share(c,other,'room',shape_id,0,null,gen_random_uuid(),true);
  end loop;
  begin
    perform public.ledger_set_map_geometry_share(c,other,'room',far_room,0,null,gen_random_uuid(),true);
    raise exception 'Exceeded scene limit';
  exception when raise_exception then if sqlerrm<>'A map can share up to 256 shapes.' then raise; end if; end;
  perform public.ledger_prepare_map(c,'scene',map2,null,'{"name":"Second scene"}');
  shape_id:=gen_random_uuid();
  perform public.ledger_prepare_map(c,'sketch',shape_id,map2,'{"kind":"freehand","points":[[2,3],[4,5]]}');
  perform public.ledger_set_map_geometry_share(c,map2,'sketch',shape_id,0,null,gen_random_uuid(),true);
end $$;
rollback;
