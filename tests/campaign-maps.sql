begin;
insert into auth.users(id) values ('61260000-0000-4000-8000-000000000001'),('61260000-0000-4000-8000-000000000002'),('61260000-0000-4000-8000-000000000003');
do $$ begin
  if has_table_privilege('authenticated','ledger_private.floor_features','SELECT,INSERT,UPDATE,DELETE') or
     has_table_privilege('anon','ledger_private.floor_features','SELECT,INSERT,UPDATE,DELETE') or
     has_function_privilege('anon','public.ledger_map_floor(uuid,uuid)','EXECUTE') or
     has_function_privilege('anon','public.ledger_prepare_map(uuid,text,uuid,uuid,jsonb)','EXECUTE') then
    raise exception 'Floor feature access granted outside the DM RPCs'; end if;
  if has_table_privilege('authenticated','ledger_private.floor_sketches','SELECT') then raise exception 'Private sketches granted'; end if;
  if has_table_privilege('authenticated','ledger_private.scene_barriers','SELECT') or has_table_privilege('authenticated','ledger_private.scene_rooms','SELECT') or has_table_privilege('authenticated','ledger_private.floor_passages','SELECT') or has_schema_privilege('authenticated','ledger_private','USAGE')
    then raise exception 'Private scene data granted to clients'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000001',true);
insert into public.ledger_campaigns(name) values ('Map fixture');
select set_config('map.c',(select id::text from public.ledger_campaigns where name='Map fixture'),true);
do $$ declare c uuid:=current_setting('map.c')::uuid; scene uuid:=gen_random_uuid(); floor uuid:=gen_random_uuid(); room uuid:=gen_random_uuid(); passage uuid:=gen_random_uuid(); other_scene uuid:=gen_random_uuid(); link jsonb; shape jsonb:='{"x":10,"y":15,"width":20,"depth":25}';
  door uuid:=gen_random_uuid(); wall uuid:=gen_random_uuid();
  edit_request uuid:=gen_random_uuid();
  sketch uuid:=gen_random_uuid(); sketch_command uuid:=gen_random_uuid();
  polygon jsonb:='{"kind":"polygon","points":[[0,0],[20,0],[10,5],[0,10]]}';
  endpoints jsonb:='{"kind":"door","x1":0,"y1":0,"x2":5,"y2":10}';
begin
  perform public.ledger_prepare_map(c,'scene',scene,null,'{"name":"Private tower"}');
  perform public.ledger_prepare_map(c,'scene',scene,null,'{"name":"Private tower"}');
  perform public.ledger_prepare_map(c,'floor',floor,scene,'{"name":"Secret vault","elevation":-30}');
  perform public.ledger_prepare_map(c,'sketch',sketch,floor,polygon);
  perform public.ledger_prepare_map(c,'sketch',sketch,floor,polygon);
  if jsonb_array_length(public.ledger_map_floor(c,floor)->'sketches')<>1 or
     public.ledger_map_floor(c,floor)#>'{sketches,0,points}' is distinct from polygon->'points' or
     public.ledger_map_floor(c,scene)->'sketches' is distinct from '[]'::jsonb then raise exception 'Drawing or floor mismatch'; end if;
  begin perform public.ledger_prepare_map(c,'sketch',gen_random_uuid(),floor,'{"kind":"polygon","points":[[1,1],[2,2],[3,3]]}');raise exception 'Zero area polygon accepted';
  exception when check_violation then null; end;
  begin perform public.ledger_prepare_map(c,'sketch',gen_random_uuid(),floor,'{"kind":"freehand","points":[[1,1],[201,0]]}');raise exception 'Stroke outside floor accepted';
  exception when check_violation then null; end;
  perform public.ledger_prepare_map(c,'sketch_state',sketch,floor,jsonb_build_object('commandId',sketch_command,'revision',0,'visible',false));
  perform public.ledger_prepare_map(c,'sketch_state',sketch,floor,jsonb_build_object('commandId',sketch_command,'revision',0,'visible',false));
  perform public.ledger_prepare_map(c,'sketch',sketch,floor,polygon);
  if public.ledger_map_floor(c,floor)#>'{sketches,0,points}' is not null or public.ledger_map_floor(c,floor)#>>'{sketches,0,revision}' is distinct from '1' then raise exception 'Erased drawing replay or projection incorrect'; end if;
  begin perform public.ledger_prepare_map(c,'sketch_state',sketch,floor,jsonb_build_object('commandId',gen_random_uuid(),'revision',0,'visible',false));raise exception 'Stale sketch erase accepted';
  exception when raise_exception then if sqlerrm<>'Drawing changed. Refresh the floor.' then raise; end if; end;
  perform public.ledger_prepare_map(c,'sketch_state',sketch,floor,jsonb_build_object('commandId',gen_random_uuid(),'revision',1,'visible',true));
  if public.ledger_map_floor(c,floor)#>'{sketches,0,points}' is distinct from polygon->'points' then raise exception 'Redo changed drawing geometry'; end if;
  perform public.ledger_prepare_map(c,'room',room,floor,shape);
  perform public.ledger_prepare_map(c,'room',room,floor,shape);
  perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"x":15,"width":30,"revision":0}'||jsonb_build_object('commandId',edit_request));
  perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"x":15,"width":30,"revision":0}'||jsonb_build_object('commandId',edit_request));
  begin perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"x":15,"width":30,"revision":0}'||jsonb_build_object('commandId',gen_random_uuid()));raise exception 'Distinct stale command claimed room edit';
  exception when raise_exception then if sqlerrm<>'Room changed. Refresh the floor and select it again.' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"width":24,"revision":0}');raise exception 'Stale room edit accepted';
  exception when raise_exception then if sqlerrm<>'Room changed. Refresh the floor and select it again.' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'erase',room,floor,'{"revision":0}');raise exception 'Stale tab erased moved room';
  exception when raise_exception then if sqlerrm<>'Room changed. Refresh the floor and select it again.' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'erase',room,floor,'{}');raise exception 'Older client erased moved room';
  exception when raise_exception then if sqlerrm<>'Room changed. Refresh the floor and select it again.' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'edit_room',room,scene,shape||'{"revision":1}');raise exception 'Edited wrong floor';
  exception when raise_exception then if sqlerrm<>'Room unavailable' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"width":200,"revision":1}');raise exception 'Resized outside floor';
  exception when check_violation then null; end;
  perform public.ledger_prepare_map(c,'room',room,floor,shape);
  if public.ledger_map_floor(c,floor)#>>'{rooms,0,width}' is distinct from '30' or
     public.ledger_map_floor(c,floor)#>>'{rooms,0,revision}' is distinct from '1' then raise exception 'Room edit or replay failed'; end if;
  perform public.ledger_prepare_map(c,'barrier',door,floor,endpoints);
  perform public.ledger_prepare_map(c,'barrier',door,floor,endpoints);
  if jsonb_array_length(public.ledger_map_floor(c,floor)->'barriers') is distinct from 1
     or public.ledger_map_floor(c,scene)->'barriers' is distinct from '[]'::jsonb then raise exception 'Barrier floor or retry incorrect'; end if;
  begin perform public.ledger_prepare_map(c,'barrier',door,floor,endpoints||'{"x2":7}');raise exception 'Changed barrier on replay';
  exception when raise_exception then if sqlerrm<>'Barrier change conflict' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'barrier',gen_random_uuid(),floor,endpoints||'{"x2":0,"y2":0}');raise exception 'Zero length accepted';
  exception when check_violation then null; end;
  begin perform public.ledger_prepare_map(c,'barrier',gen_random_uuid(),floor,endpoints||'{"y2":151}');raise exception 'Outside floor accepted';
  exception when check_violation then null; end;
  perform public.ledger_prepare_map(c,'door_state',door,floor,'{"revision":0,"open":true}');
  perform public.ledger_prepare_map(c,'door_state',door,floor,'{"revision":0,"open":true}');
  perform public.ledger_prepare_map(c,'door_state',door,floor,'{"revision":1,"open":false}');
  begin perform public.ledger_prepare_map(c,'door_state',door,floor,'{"revision":0,"open":true}');raise exception 'Stale door reopened';
  exception when raise_exception then if sqlerrm<>'Door changed. Refresh the floor.' then raise; end if; end;
  if public.ledger_map_floor(c,floor)#>'{barriers,0,revision}' is distinct from '2'::jsonb or
     public.ledger_map_floor(c,floor)#>'{barriers,0,open}' is distinct from 'false'::jsonb then raise exception 'Door state incorrect'; end if;
  perform public.ledger_prepare_map(c,'barrier',wall,floor,endpoints||'{"kind":"wall"}');
  begin perform public.ledger_prepare_map(c,'door_state',wall,floor,'{"revision":0,"open":true}');raise exception 'Wall opened';
  exception when raise_exception then if sqlerrm<>'Door unavailable' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'erase_barrier',wall,scene,'{}');raise exception 'Erased from wrong floor';
  exception when raise_exception then if sqlerrm<>'Barrier unavailable' then raise; end if; end;
  if jsonb_array_length(public.ledger_map_catalog(c))<>1 or public.ledger_map_catalog(c)#>>'{0,floors,0,elevation}' is distinct from '-30' or
     jsonb_array_length(public.ledger_map_floor(c,floor)->'rooms')<>1 then raise exception 'Map creation or replay failed'; end if;
  link:=jsonb_build_object('kind','pit','toFloor',floor,'fromX',20,'fromY',15,'toX',25,'toY',30);
  perform public.ledger_prepare_map(c,'passage',passage,scene,link);
  perform public.ledger_prepare_map(c,'passage',passage,scene,link);
  if jsonb_array_length(public.ledger_map_floor(c,scene)->'passages')<>1 or public.ledger_map_floor(c,floor)#>>'{passages,0,fromFloor}' is distinct from scene::text then raise exception 'Passage endpoints or replay incorrect'; end if;
  begin perform public.ledger_prepare_map(c,'passage',passage,scene,link||'{"toY":50}'); raise exception 'Changed passage on replay';
  exception when raise_exception then if sqlerrm<>'Passage change conflict' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'passage',gen_random_uuid(),floor,link||jsonb_build_object('toFloor',scene)); raise exception 'Uphill pit accepted';
  exception when raise_exception then if sqlerrm not like 'Choose a different floor%' then raise; end if; end;
  perform public.ledger_prepare_map(c,'scene',other_scene,null,'{"name":"Other map"}');
  begin perform public.ledger_prepare_map(c,'passage',gen_random_uuid(),other_scene,link); raise exception 'Cross-map passage accepted';
  exception when raise_exception then if sqlerrm not like 'Choose a different floor%' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'room',room,floor,shape||'{"width":35}');raise exception 'Overwrote committed room';
  exception when raise_exception then if sqlerrm='Overwrote committed room' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'room',gen_random_uuid(),floor,shape||'{"width":200}');raise exception 'Out of bounds room';
  exception when check_violation then null; end;
  -- A new encounter references the same persistent campaign. Closing it preserves the map.
  perform public.ledger_combat_command(c,null,'start','{"name":"Vault fight"}');
  perform public.ledger_combat_command(c,(public.ledger_combat_state(c)->>'id')::uuid,'end','{}');
  if public.ledger_map_floor(c,floor)#>>'{rooms,0,width}' is distinct from '30' then raise exception 'Map reset'; end if;
  perform set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000002',true);
  insert into public.characters(user_id,id,name) values(auth.uid(),'hero','Scout');
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',c);
  begin perform public.ledger_prepare_map(c,'sketch',gen_random_uuid(),floor,polygon);raise exception 'Player created drawing';
  exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
  if public.ledger_map_catalog(c)<>'[]' or public.ledger_map_floor(c,floor) is not null
    then raise exception 'Player accessed private floor'; end if;
  begin perform public.ledger_prepare_map(c,'erase_passage',passage,floor,'{}');raise exception 'Player erased passage';
  exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'door_state',door,floor,'{"revision":2,"open":true}');raise exception 'Player opened door';
  exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'erase',room,floor,'{}');raise exception 'Player erased room';
  exception when raise_exception then if sqlerrm='Player erased room' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"revision":1}');raise exception 'Player edited room';
  exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
  perform set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000003',true);
  if public.ledger_map_floor(c,floor) is not null or public.ledger_map_catalog(c)<>'[]' then raise exception 'Nonmember read map'; end if;
  begin perform public.ledger_prepare_map(c,'erase_barrier',wall,floor,'{}');raise exception 'Nonmember erased wall';
  exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
  perform set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000001',true);
  perform public.ledger_prepare_map(c,'erase_passage',passage,floor,'{}');
  perform public.ledger_prepare_map(c,'erase_barrier',door,floor,'{}');
  perform public.ledger_prepare_map(c,'barrier',door,floor,endpoints);
  if public.ledger_map_floor(c,floor)#>>'{barriers,0,id}' is distinct from wall::text or
     jsonb_array_length(public.ledger_map_floor(c,floor)->'barriers')<>1 then raise exception 'Erased door reappeared'; end if;
  perform public.ledger_prepare_map(c,'passage',passage,scene,link);
  if public.ledger_map_floor(c,scene)->'passages'<>'[]' or public.ledger_map_floor(c,floor)->'passages'<>'[]' then raise exception 'Erased passage reappeared'; end if;
  perform public.ledger_prepare_map(c,'erase',room,floor,'{"revision":1}');
  perform public.ledger_prepare_map(c,'erase',room,floor,'{"revision":1}');
  begin perform public.ledger_prepare_map(c,'edit_room',room,floor,shape||'{"revision":1}');raise exception 'Edited erased room';
  exception when raise_exception then if sqlerrm<>'Room unavailable' then raise; end if; end;
  perform public.ledger_prepare_map(c,'room',room,floor,shape);
  if public.ledger_map_floor(c,floor)->'rooms'<>'[]' then raise exception 'Late request resurrected an erased room'; end if;
end $$;
do $$
declare c uuid:=current_setting('map.c')::uuid; floor uuid:=gen_random_uuid(); upper_floor uuid:=gen_random_uuid();
  other_campaign uuid; feature uuid:=gen_random_uuid(); actor text; patch jsonb;
  creation jsonb:='{"kind":"note","label":"Behind the secret door","x":199,"y":149,"width":1,"depth":1,"visible":true,"revision":-1}';
  edit jsonb; hidden jsonb; restored jsonb; expected jsonb; actual jsonb;
begin
  perform public.ledger_prepare_map(c,'scene',floor,null,'{"name":"Feature fixture"}');
  perform public.ledger_prepare_map(c,'floor',upper_floor,floor,'{"name":"Upper room","elevation":15}');
  creation:=creation||jsonb_build_object('commandId',gen_random_uuid());
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,creation);
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,creation);
  expected:=(creation-'commandId')||jsonb_build_object('revision',0,'id',feature,'lastCommand',creation->'commandId');
  if public.ledger_map_floor(c,floor)->'features' is distinct from jsonb_build_array(expected) or
     public.ledger_map_floor(c,upper_floor)->'features' is distinct from '[]'::jsonb then
    raise exception 'Feature projection after creation or retry is incorrect'; end if;

  edit:=creation||'{"kind":"obstacle","label":"Rubble","x":0,"y":0,"width":200,"depth":150,"revision":0}'
       ||jsonb_build_object('commandId',gen_random_uuid());
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,edit);
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,edit);
  for patch in select value from jsonb_array_elements(jsonb_build_array(creation,
    edit||'{"label":"Spoofed retry"}',edit||jsonb_build_object('commandId',gen_random_uuid()),edit||'{"revision":1}')) loop
    begin perform public.ledger_prepare_map(c,'floor_feature',feature,floor,patch); raise exception 'Accepted conflicting feature command';
    exception when raise_exception then if sqlerrm<>'Feature changed. Refresh the floor.' then raise; end if; end;
  end loop;
  begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,edit); raise exception 'Edit created absent feature';
  exception when raise_exception then if sqlerrm<>'Feature changed. Refresh the floor.' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'floor_feature',feature,upper_floor,creation); raise exception 'Reused feature ID on another floor';
  exception when raise_exception then if sqlerrm<>'Feature changed. Refresh the floor.' then raise; end if; end;
  insert into public.ledger_campaigns(name) values('Other feature fixture') returning id into other_campaign;
  begin perform public.ledger_prepare_map(other_campaign,'floor_feature',feature,floor,edit); raise exception 'Cross-campaign feature edit';
  exception when raise_exception then if sqlerrm<>'Floor unavailable' then raise; end if; end;
  if public.ledger_map_floor(other_campaign,floor) is not null then raise exception 'Cross-campaign feature projection'; end if;

  for patch in select value from jsonb_array_elements(
    '[{"x":-1},{"y":-1},{"width":0},{"depth":0},{"width":2},{"depth":2},{"x":200},{"y":150},
      {"kind":"player"},{"label":""},{"label":"   "}]'::jsonb||jsonb_build_array(jsonb_build_object('label',repeat('x',101)))) loop
    begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,creation||patch); raise exception 'Accepted invalid feature %',patch;
    exception when check_violation then null; end;
  end loop;
  for patch in select value from jsonb_array_elements(
    '[{"visible":"true"},{"revision":-2},{"label":17},{"kind":null},{"commandId":null},{"x":"10"},{"y":null}]'::jsonb) loop
    begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,creation||patch); raise exception 'Accepted malformed feature %',patch;
    exception when raise_exception then if sqlerrm<>'Invalid floor feature' then raise; end if; end;
  end loop;
  begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,creation-'width'); raise exception 'Accepted missing feature bounds';
  exception when raise_exception then if sqlerrm<>'Invalid floor feature' then raise; end if; end;
  begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,creation||'{"x":1.5}'); raise exception 'Accepted fractional coordinate';
  exception when invalid_text_representation then null; end;

  hidden:=edit||jsonb_build_object('revision',1,'visible',false,'commandId',gen_random_uuid());
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,hidden);
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,hidden);
  expected:=(hidden-'commandId')||jsonb_build_object('revision',2,'id',feature,'lastCommand',hidden->'commandId');
  if public.ledger_map_floor(c,floor)->'features' is distinct from jsonb_build_array(expected) then
    raise exception 'Lost hidden feature or changed revision on retry'; end if;
  for i in 1..255 loop
    perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,creation||
      jsonb_build_object('kind',case when i%2=0 then 'terrain' else 'object' end,'commandId',gen_random_uuid()));
  end loop;
  begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),floor,creation); raise exception 'Exceeded feature limit';
  exception when raise_exception then if sqlerrm<>'Floor feature limit reached' then raise; end if; end;
  restored:=edit||jsonb_build_object('revision',2,'commandId',gen_random_uuid());
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,restored);
  perform public.ledger_prepare_map(c,'floor_feature',feature,floor,restored);
  select value into actual from jsonb_array_elements(public.ledger_map_floor(c,floor)->'features') where value->>'id'=feature::text;
  expected:=(restored-'commandId')||jsonb_build_object('revision',3,'id',feature,'lastCommand',restored->'commandId');
  if actual is distinct from expected or jsonb_array_length(public.ledger_map_floor(c,floor)->'features')<>256 then
    raise exception 'Restoring a feature at capacity changed bounds, visibility, revision, or count'; end if;
  perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),upper_floor,creation);

  foreach actor in array array['61260000-0000-4000-8000-000000000002','61260000-0000-4000-8000-000000000003'] loop
    perform set_config('request.jwt.claim.sub',actor,true);
    if public.ledger_map_floor(c,floor) is not null then raise exception 'Disclosed DM floor features'; end if;
    begin perform public.ledger_prepare_map(c,'floor_feature',feature,floor,restored); raise exception 'Unauthorized feature retry';
    exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
    begin perform public.ledger_prepare_map(c,'floor_feature',gen_random_uuid(),upper_floor,creation); raise exception 'Unauthorized feature creation';
    exception when raise_exception then if sqlerrm<>'Map preparation unavailable' then raise; end if; end;
  end loop;
  perform set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000001',true);
end $$;
-- Exercise Storage policies with real JWT role settings. These object rows are
-- metadata-only fixtures inside this rolled-back transaction. The browser test
-- exercises actual WebP bytes through the Storage API.
reset role;
do $$ begin
  if not exists(select from storage.buckets where id='ledger-map-images' and not public
    and file_size_limit=2097152 and allowed_mime_types=array['image/webp']) then raise exception 'Invalid map image bucket limits'; end if;
  if has_table_privilege('authenticated','ledger_private.map_images','SELECT') or
    has_function_privilege('anon','public.ledger_claim_map_image_cleanup()','execute') then raise exception 'Private images granted'; end if;
end $$;
set local role authenticated;
do $$
declare c uuid:=current_setting('map.c')::uuid; floor uuid:=gen_random_uuid(); upper_floor uuid:=gen_random_uuid();
  other_campaign uuid; hash text:=repeat('a',64); path text; unfilled text; malformed text;
  cmd uuid:=gen_random_uuid(); reservation jsonb; actor text;
begin
  perform public.ledger_prepare_map(c,'scene',floor,null,'{"name":"Image fixture"}');
  perform public.ledger_prepare_map(c,'floor',upper_floor,floor,'{"name":"Upper floor","elevation":10}');
  if public.ledger_map_floor(c,floor)->'image' is distinct from '{"path":null,"scale":null,"revision":0,"commandId":null}'::jsonb then
    raise exception 'Wrong initial image projection'; end if;
  begin perform public.ledger_reserve_map_image(c,'../filename.webp'); raise exception 'Accepted source filename';
  exception when raise_exception then if sqlerrm<>'Invalid image hash' then raise; end if; end;
  reservation:=public.ledger_reserve_map_image(c,hash);
  path:=reservation->>'path';
  if reservation->'exists' is distinct from 'false'::jsonb or path not like c::text||'/%/'||hash||'.webp' or
    reservation is distinct from public.ledger_reserve_map_image(c,hash) then raise exception 'Reservation replay mismatch'; end if;
  unfilled:=public.ledger_reserve_map_image(c,repeat('b',64))->>'path';
  begin perform public.ledger_set_map_image(c,floor,hash,1,0,cmd); raise exception 'Attached absent bytes';
  exception when raise_exception then if sqlerrm<>'Map image unavailable' then raise; end if; end;
  begin insert into storage.objects(bucket_id,name) values('ledger-map-images',path||'1'); raise exception 'Uploaded to unreserved path';
  exception when insufficient_privilege then null; end;

  malformed:=public.ledger_reserve_map_image(c,repeat('c',64))->>'path';
  insert into storage.objects(bucket_id,name,metadata) values('ledger-map-images',malformed,'{"size":2097153,"mimetype":"image/webp"}');
  begin perform public.ledger_set_map_image(c,floor,repeat('c',64),1,0,cmd); raise exception 'Attached oversized bytes';
  exception when raise_exception then if sqlerrm<>'Map image unavailable' then raise; end if; end;
  insert into storage.objects(bucket_id,name,metadata) values('ledger-map-images',path,'{"size":42,"mimetype":"image/webp"}');
  if public.ledger_reserve_map_image(c,hash) is distinct from jsonb_build_object('path',path,'exists',true) then
    raise exception 'Uploaded image was not reused'; end if;
  update storage.objects set metadata='{}' where bucket_id='ledger-map-images' and name=path;
  if found then raise exception 'Overwrote immutable map bytes'; end if;

  perform public.ledger_set_map_image(c,floor,hash,null,0,cmd);
  perform public.ledger_set_map_image(c,floor,hash,null,0,cmd);
  if public.ledger_map_floor(c,floor)->'image' is distinct from jsonb_build_object('path',path,'revision',1,'scale',null,'commandId',cmd)
    then raise exception 'Image attach or exact retry failed'; end if;
  begin perform public.ledger_set_map_image(c,floor,hash,2,0,cmd); raise exception 'Replay changed scale';
  exception when raise_exception then if sqlerrm<>'Map image changed. Refresh the floor.' then raise; end if; end;
  begin perform public.ledger_set_map_image(c,floor,hash,2,0,gen_random_uuid()); raise exception 'Stale image change';
  exception when raise_exception then if sqlerrm<>'Map image changed. Refresh the floor.' then raise; end if; end;
  begin perform public.ledger_set_map_image(c,floor,hash,1001,1,gen_random_uuid()); raise exception 'Invalid image scale accepted';
  exception when raise_exception then if sqlerrm<>'Invalid map image change' then raise; end if; end;
  begin perform public.ledger_set_map_image(c,floor,null,1,1,gen_random_uuid()); raise exception 'Scale persisted without bytes';
  exception when raise_exception then if sqlerrm<>'Invalid map image change' then raise; end if; end;
  perform public.ledger_set_map_image(c,floor,hash,0.125,1,gen_random_uuid());
  if public.ledger_map_floor(c,floor)#>>'{image,scale}' is distinct from '0.125' then raise exception 'Calibration failed'; end if;
  perform public.ledger_set_map_image(c,upper_floor,hash,2,0,gen_random_uuid());
  perform public.ledger_set_map_image(c,floor,null,null,2,gen_random_uuid());
  if public.ledger_map_floor(c,floor)#>'{image,path}' is distinct from 'null'::jsonb or
    public.ledger_map_floor(c,upper_floor)#>>'{image,path}' is distinct from path then raise exception 'Shared image detached from another floor'; end if;

  insert into public.ledger_campaigns(name) values('Other image fixture') returning id into other_campaign;
  perform public.ledger_prepare_map(other_campaign,'scene',other_campaign,null,'{"name":"Other image scene"}');
  begin perform public.ledger_set_map_image(other_campaign,other_campaign,hash,1,0,cmd); raise exception 'Attached foreign campaign image';
  exception when raise_exception then if sqlerrm<>'Map image unavailable' then raise; end if; end;
  if public.ledger_reserve_map_image(other_campaign,hash)->>'path'=path then raise exception 'Cross-campaign path reused'; end if;
  for i in 1..7 loop perform public.ledger_reserve_map_image(c,lpad(to_hex(i),64,'0')); end loop;
  begin perform public.ledger_reserve_map_image(c,repeat('f',64)); raise exception 'Exceeded campaign image byte budget';
  exception when raise_exception then if sqlerrm<>'All 10 campaign image slots are in use. Remove an image from every floor using it and retry. Recent uploads can hold a slot for up to 15 minutes.' then raise; end if; end;

  foreach actor in array array['61260000-0000-4000-8000-000000000002','61260000-0000-4000-8000-000000000003'] loop
    perform set_config('request.jwt.claim.sub',actor,true);
    if exists(select from storage.objects where name=path and bucket_id='ledger-map-images') or
      public.ledger_map_floor(c,upper_floor) is not null then raise exception 'Player or nonmember read private image'; end if;
    begin insert into storage.objects(bucket_id,name) values('ledger-map-images',unfilled); raise exception 'Unauthorized image upload';
    exception when insufficient_privilege then null; end;
    begin perform public.ledger_reserve_map_image(c,hash); raise exception 'Unauthorized image reservation';
    exception when raise_exception then if sqlerrm<>'Map image unavailable' then raise; end if; end;
    begin perform public.ledger_set_map_image(c,upper_floor,null,null,1,cmd); raise exception 'Unauthorized image edit';
    exception when raise_exception then if sqlerrm<>'Map image unavailable' then raise; end if; end;
  end loop;
  perform set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000001',true);
  if public.ledger_claim_map_image_cleanup()<>'[]' then raise exception 'Claimed an active reservation'; end if;
  perform set_config('map.image_path',path,true);
  perform set_config('map.image_unfilled',unfilled,true);
  perform set_config('map.image_floor',upper_floor::text,true);
end $$;
reset role;
-- Advance the lease clock just for these fixtures.
update ledger_private.map_images set reserved_until=now()-interval '1 minute'
  where path in (current_setting('map.image_path'),current_setting('map.image_unfilled'));
set local role authenticated;
do $$
declare c uuid:=current_setting('map.c')::uuid; path text:=current_setting('map.image_path');
  unfilled text:=current_setting('map.image_unfilled'); claimed jsonb; actor text;
begin
  claimed:=public.ledger_claim_map_image_cleanup();
  if claimed is distinct from jsonb_build_array(unfilled) then raise exception 'Cleanup missed expired upload or claimed attached image'; end if;
  begin insert into storage.objects(bucket_id,name) values('ledger-map-images',unfilled); raise exception 'Wrote to claimed reservation';
  exception when insufficient_privilege then null; end;
  foreach actor in array array['61260000-0000-4000-8000-000000000002','61260000-0000-4000-8000-000000000003'] loop
    perform set_config('request.jwt.claim.sub',actor,true);
    if public.ledger_claim_map_image_cleanup()<>'[]' then raise exception 'Foreign cleanup disclosed object keys'; end if;
    perform public.ledger_finish_map_image_cleanup(array[unfilled]);
  end loop;
  perform set_config('request.jwt.claim.sub','61260000-0000-4000-8000-000000000001',true);
  if public.ledger_claim_map_image_cleanup() is distinct from claimed then raise exception 'Unauthorized cleanup consumed claim'; end if;
  perform public.ledger_finish_map_image_cleanup(array[unfilled]);
  if public.ledger_reserve_map_image(c,repeat('b',64))->>'path'=unfilled then raise exception 'New upload reused a claimed path'; end if;
  delete from public.ledger_campaigns where id=c;
  if not found then raise exception 'Campaign deletion failed'; end if;
  claimed:=public.ledger_claim_map_image_cleanup();
  if not(claimed ? path) or jsonb_array_length(claimed)<>10 then raise exception 'Campaign deletion lost cleanup ownership'; end if;
  perform public.ledger_finish_map_image_cleanup(array[path]);
  if not(public.ledger_claim_map_image_cleanup() ? path) then raise exception 'Released slot while bytes still exist'; end if;
end $$;
rollback;
