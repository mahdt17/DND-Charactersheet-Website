begin;
insert into auth.users(id) values('a9f30000-0000-4000-8000-000000000001'),('a9f30000-0000-4000-8000-000000000002'),('a9f30000-0000-4000-8000-000000000003');
do $$ begin
  if has_function_privilege('authenticated','ledger_private.ledger_player_map(uuid,text,uuid)','execute') or
     has_table_privilege('authenticated','ledger_private.map_fog','select') or
     has_function_privilege('anon','public.ledger_player_floor_view(uuid,text,uuid)','execute') then raise exception 'Fog grants'; end if;
end $$;
set local role authenticated;
do $$
declare
  dm uuid:='a9f30000-0000-4000-8000-000000000001'; scout uuid:='a9f30000-0000-4000-8000-000000000002';
  mage uuid:='a9f30000-0000-4000-8000-000000000003'; camp uuid; floor_id uuid:=gen_random_uuid(); map_id uuid;
  room uuid:=gen_random_uuid(); target uuid:=gen_random_uuid(); observer uuid; member_id uuid;
  cmd uuid:=gen_random_uuid(); rev bigint; result jsonb;
begin
  perform set_config('request.jwt.claim.sub',dm::text,true);
  insert into public.ledger_campaigns(name) values('Character fog') returning id into camp;
  perform public.ledger_prepare_map(camp,'scene',floor_id,null,'{"name":"Upper floor"}');
  perform public.ledger_prepare_map(camp,'room',room,floor_id,'{"x":10,"y":10,"width":10,"depth":10}');
  perform public.ledger_set_map_geometry_share(camp,floor_id,'room',room,0,null,gen_random_uuid(),true);
  perform public.ledger_set_map_publication(camp,floor_id,0,gen_random_uuid(),true,'Atrium');
  perform public.ledger_set_map_actor(camp,floor_id,null,target,-1,gen_random_uuid(),'{"name":"Hidden identity","kind":"npc","x":10,"y":10}');
  perform public.ledger_set_actor_sight(camp,floor_id,target,0,gen_random_uuid(),'Guide','bright',0,0);
  foreach member_id in array array[scout,mage] loop
    perform set_config('request.jwt.claim.sub',member_id::text,true);
    insert into public.characters(user_id,id,name) values(member_id,'hero','Observer');
    insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',camp);
    map_id:=(public.ledger_player_maps(camp,'hero')#>>'{0,id}')::uuid;
    perform set_config('request.jwt.claim.sub',dm::text,true);
    observer:=gen_random_uuid();
    perform public.ledger_set_map_actor(camp,floor_id,null,observer,-1,gen_random_uuid(),jsonb_build_object(
      'kind','pc','name','Observer','ownerId',member_id,'sheetId','hero','x',5,'y',5));
    perform public.ledger_set_actor_sight(camp,floor_id,observer,0,gen_random_uuid(),'','bright',60,0);
    perform public.ledger_edit_fog(camp,floor_id,member_id,'hero',0,gen_random_uuid(),'enable',null,null,null,null);
  end loop;
  select revision into rev from public.ledger_campaigns where id=camp;
  perform public.ledger_edit_fog(camp,floor_id,scout,'hero',1,cmd,'reveal',2,2,1,1);
  perform public.ledger_edit_fog(camp,floor_id,scout,'hero',1,cmd,'reveal',2,2,1,1);
  if (select revision from public.ledger_campaigns where id=camp)<>rev+1 then raise exception 'Fog replay notified twice'; end if;
  begin perform public.ledger_edit_fog(camp,floor_id,scout,'hero',1,cmd,'reveal',2,2,2,2);raise exception 'Changed replay';
  exception when raise_exception then if sqlerrm<>'Fog changed. Reload the floor mask.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',scout::text,true);
  result:=public.ledger_player_floor_view(camp,'hero',map_id);
  if not (result->'actors') @> '[{"name":"Guide"}]' or result->'geometry'<>'[]' then raise exception 'Partial room disclosure'; end if;
  if public.ledger_dm_fog(camp,floor_id,mage,'hero') is not null then raise exception 'Player read another mask'; end if;
  begin perform public.ledger_edit_fog(camp,floor_id,scout,'hero',2,gen_random_uuid(),'disable',null,null,null,null);raise exception 'Player disabled fog';
  exception when raise_exception then if sqlerrm<>'Fog settings unavailable.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_edit_fog(camp,floor_id,scout,'hero',2,gen_random_uuid(),'reveal',2,2,2,2);
  perform set_config('request.jwt.claim.sub',scout::text,true);
  if jsonb_array_length(public.ledger_player_map_geometry(camp,'hero',map_id))<>1 then raise exception 'Explored room missing'; end if;
  perform set_config('request.jwt.claim.sub',mage::text,true);
  result:=public.ledger_player_floor_view(camp,'hero',map_id);
  if result->'geometry'<>'[]' or jsonb_array_length(result->'actors')<>1 or result#>>'{actors,0,name}'<>'Observer'
    or position('1' in (result->>'fog'))>0 then raise exception 'Cross-character fog leak'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_edit_fog(camp,floor_id,scout,'hero',3,gen_random_uuid(),'disable',null,null,null,null);
  perform public.ledger_edit_fog(camp,floor_id,scout,'hero',4,gen_random_uuid(),'enable',null,null,null,null);
  perform set_config('request.jwt.claim.sub',scout::text,true);
  if jsonb_array_length(public.ledger_player_map_geometry(camp,'hero',map_id))<>1 then raise exception 'Exploration memory lost'; end if;
  delete from public.ledger_campaign_sheets where user_id=scout and character_id='hero';
  if public.ledger_player_floor_view(camp,'hero',map_id) is not null then raise exception 'Revoked sheet kept access'; end if;
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',camp);
  if public.ledger_player_floor_view(camp,'hero',map_id) ? 'fog' then raise exception 'Rejoined sheet inherited stale mask'; end if;
end $$;
rollback;
