begin;
insert into auth.users(id) values('19a20000-0000-4000-8000-000000000001'),('19a20000-0000-4000-8000-000000000002'),('19a20000-0000-4000-8000-000000000003');
do $$ begin
  if has_table_privilege('authenticated','ledger_private.map_actors','SELECT,INSERT,UPDATE,DELETE') or
     has_table_privilege('anon','ledger_private.map_actors','SELECT') or
     has_function_privilege('anon','public.ledger_map_actors(uuid,uuid,uuid)','EXECUTE') or
     has_function_privilege('anon','public.ledger_set_map_actor(uuid,uuid,uuid,uuid,integer,uuid,jsonb)','EXECUTE') then
    raise exception 'Unexpected actor privileges'; end if;
end $$;
set local role authenticated;
do $$
declare
  dm uuid:='19a20000-0000-4000-8000-000000000001'; player uuid:='19a20000-0000-4000-8000-000000000002';
  outsider uuid:='19a20000-0000-4000-8000-000000000003'; campaign uuid; scene uuid:=gen_random_uuid(); upper_id uuid:=gen_random_uuid();
  goblin uuid:=gen_random_uuid(); twin uuid:=gen_random_uuid(); hero uuid:=gen_random_uuid(); wolf uuid:=gen_random_uuid();
  encounter uuid; create_id uuid:=gen_random_uuid(); edit_id uuid:=gen_random_uuid();
  monster jsonb:='{"kind":"monster","name":"Goblin","x":5,"y":10,"hp":7,"maxHp":7}';
  changed jsonb:=monster||'{"hp":2,"x":200,"dismissed":true}'; sheet jsonb; companion jsonb; projected jsonb;
  start_revision bigint;
begin
  perform set_config('request.jwt.claim.sub',dm::text,true);
  insert into public.ledger_campaigns(name) values('Actor fixture') returning id into campaign;
  perform public.ledger_prepare_map(campaign,'scene',scene,null,'{"name":"Lair"}');
  perform public.ledger_prepare_map(campaign,'floor',upper_id,scene,'{"name":"Upper","elevation":10}');
  select (public.ledger_map_catalog(campaign)#>>'{0,revision}')::bigint into start_revision;
  perform public.ledger_set_map_actor(campaign,scene,null,goblin,-1,create_id,monster);
  perform public.ledger_set_map_actor(campaign,scene,null,goblin,-1,create_id,monster);
  perform public.ledger_set_map_actor(campaign,scene,null,twin,-1,gen_random_uuid(),monster);
  perform public.ledger_set_map_actor(campaign,scene,null,goblin,0,edit_id,changed);
  perform public.ledger_set_map_actor(campaign,scene,null,goblin,0,edit_id,changed);
  perform public.ledger_set_map_actor(campaign,scene,null,goblin,-1,create_id,monster);
  projected:=public.ledger_map_actors(campaign,scene);
  if jsonb_array_length(projected)<>2 or not projected @> jsonb_build_array(jsonb_build_object('id',goblin,'revision',1,'hp',2,'x',200,'dismissed',true))
    or not projected @> jsonb_build_array(jsonb_build_object('id',twin,'revision',0,'hp',7,'x',5,'dismissed',false))
    or public.ledger_map_actors(campaign,upper_id)<>'[]'::jsonb then raise exception 'Actor replay or duplicate instance mismatch'; end if;
  if (public.ledger_map_catalog(campaign)#>>'{0,revision}')::bigint<>start_revision+3 then raise exception 'Scene revision mismatch'; end if;
  begin perform public.ledger_set_map_actor(campaign,scene,null,goblin,0,edit_id,monster);raise exception 'Changed replay accepted';
  exception when raise_exception then if sqlerrm<>'Actor changed. Refresh the floor.' then raise; end if; end;
  begin perform public.ledger_set_map_actor(campaign,scene,null,goblin,0,gen_random_uuid(),monster);raise exception 'Stale command accepted';
  exception when raise_exception then if sqlerrm<>'Actor changed. Refresh the floor.' then raise; end if; end;
  perform public.ledger_set_map_actor(campaign,scene,null,goblin,1,gen_random_uuid(),changed||'{"dismissed":false}');
  begin perform public.ledger_set_map_actor(campaign,scene,null,goblin,2,gen_random_uuid(),changed||'{"x":201}');raise exception 'Outside floor accepted';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claim.sub',player::text,true);
  insert into public.characters(user_id,id,name) values(player,'hero','Rider');
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',campaign);
  if public.ledger_map_actors(campaign,scene)<>'[]'::jsonb then raise exception 'Player read DM actors'; end if;
  begin perform public.ledger_set_map_actor(campaign,scene,null,goblin,2,gen_random_uuid(),monster);raise exception 'Player changed actor';
  exception when raise_exception then if sqlerrm<>'Map actor unavailable.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if public.ledger_map_actors(campaign,scene)<>'[]'::jsonb then raise exception 'Outsider read DM actors'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  sheet:=jsonb_build_object('kind','pc','name','Rider','x',0,'y',150,'ownerId',player,'sheetId','hero','controllerId',player);
  perform public.ledger_set_map_actor(campaign,scene,null,hero,-1,gen_random_uuid(),sheet);
  begin perform public.ledger_set_map_actor(campaign,scene,null,hero,0,gen_random_uuid(),sheet||'{"hp":7,"maxHp":7}');raise exception 'Copied linked HP';
  exception when check_violation then null; end;
  begin perform public.ledger_set_map_actor(campaign,scene,null,hero,0,gen_random_uuid(),sheet||'{"sheetId":"other"}');raise exception 'Linked absent sheet';
  exception when raise_exception then if sqlerrm<>'Sheet unavailable.' then raise; end if; end;
  begin perform public.ledger_set_map_actor(campaign,scene,null,hero,0,gen_random_uuid(),sheet||jsonb_build_object('controllerId',outsider));raise exception 'Assigned outsider';
  exception when raise_exception then if sqlerrm<>'Controller unavailable.' then raise; end if; end;
  perform public.ledger_combat_command(campaign,null,'start','{"name":"Wolf encounter"}');
  encounter:=(public.ledger_combat_state(campaign)->>'id')::uuid;
  companion:=jsonb_build_object('name','Wolf','kind','companion','x',20,'y',20,'parentId',hero);
  perform public.ledger_set_map_actor(campaign,scene,encounter,wolf,-1,gen_random_uuid(),companion);
  begin perform public.ledger_set_map_actor(campaign,scene,null,hero,0,gen_random_uuid(),sheet||jsonb_build_object('parentId',wolf));raise exception 'Permanent child of encounter actor';
  exception when raise_exception then if sqlerrm<>'Parent actor unavailable.' then raise; end if; end;
  begin perform public.ledger_set_map_actor(campaign,upper_id,null,gen_random_uuid(),-1,gen_random_uuid(),companion);raise exception 'Cross-floor parent';
  exception when raise_exception then if sqlerrm<>'Parent actor unavailable.' then raise; end if; end;
  perform public.ledger_set_map_actor(campaign,scene,null,twin,0,gen_random_uuid(),monster||jsonb_build_object('parentId',goblin));
  begin perform public.ledger_set_map_actor(campaign,scene,null,goblin,2,gen_random_uuid(),monster||jsonb_build_object('parentId',twin));raise exception 'Relationship cycle';
  exception when raise_exception then if sqlerrm<>'A parent relationship would create a cycle.' then raise; end if; end;
  if jsonb_array_length(public.ledger_map_actors(campaign,scene,encounter))<>4 or jsonb_array_length(public.ledger_map_actors(campaign,scene))<>3
    or jsonb_array_length(public.ledger_map_actors(campaign,scene,gen_random_uuid()))<>3 then raise exception 'Encounter actor projection mismatch'; end if;
  perform public.ledger_combat_command(campaign,encounter,'end','{}');
  if jsonb_array_length(public.ledger_map_actors(campaign,scene,encounter))<>3 then raise exception 'Ended encounter still visible'; end if;
  begin perform public.ledger_set_map_actor(campaign,scene,encounter,wolf,0,gen_random_uuid(),companion);raise exception 'Ended encounter edited';
  exception when raise_exception then if sqlerrm<>'This encounter has ended.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',player::text,true);
  delete from public.ledger_campaign_sheets where user_id=player and character_id='hero';
  perform set_config('request.jwt.claim.sub',dm::text,true);
  if not public.ledger_map_actors(campaign,scene) @> jsonb_build_array(jsonb_build_object('id',hero,'ownerId',null,'sheetId',null,'controllerId',null,'hp',null)) then
    raise exception 'Withdrawn sheet or controller still projected'; end if;
  for i in 1..256 loop
    perform public.ledger_set_map_actor(campaign,upper_id,null,gen_random_uuid(),-1,gen_random_uuid(),monster);
  end loop;
  insert into public.characters(user_id,id,name) values(dm,'local-warden','Warden');
  perform public.ledger_set_map_actor(campaign,scene,null,gen_random_uuid(),-1,gen_random_uuid(),
    '{"kind":"npc","name":"Warden","x":20,"y":10,"sourceRef":"sheet:local-warden"}');
  begin perform public.ledger_set_map_actor(campaign,scene,null,gen_random_uuid(),-1,gen_random_uuid(),
    '{"kind":"npc","name":"Foreign","x":20,"y":10,"sourceRef":"sheet:hero"}');raise exception 'Linked foreign DM sheet';
  exception when raise_exception then if sqlerrm<>'DM source sheet unavailable.' then raise; end if; end;
  perform public.ledger_set_map_actor(campaign,scene,null,gen_random_uuid(),-1,gen_random_uuid(),monster||'{"sourceRef":"monster:goblin"}');
  if not public.ledger_map_actors(campaign,scene) @> '[{"sourceRef":"sheet:local-warden"},{"sourceRef":"monster:goblin"}]'::jsonb then
    raise exception 'Missing actor sources'; end if;
  begin perform public.ledger_set_map_actor(campaign,upper_id,null,gen_random_uuid(),-1,gen_random_uuid(),monster);raise exception 'Exceeded floor actor cap';
  exception when raise_exception then if sqlerrm<>'Floor actor limit reached.' then raise; end if; end;
  perform public.ledger_set_map_actor(campaign,scene,null,gen_random_uuid(),-1,gen_random_uuid(),monster);
end $$;
reset role;
do $$ begin
  if exists(select from ledger_private.map_actors where encounter_id is not null and name='Wolf') then raise exception 'Expired actors retained'; end if;
end $$;
set local role authenticated;
do $$
declare
  dm uuid:='19a20000-0000-4000-8000-000000000001'; player uuid:='19a20000-0000-4000-8000-000000000002';
  camp uuid; upper_floor uuid:=gen_random_uuid(); lower_floor uuid:=gen_random_uuid();
  pit uuid:=gen_random_uuid(); ladder uuid:=gen_random_uuid(); actor uuid:=gen_random_uuid(); parent uuid:=gen_random_uuid();
  cmd uuid:=gen_random_uuid(); rev bigint; edit jsonb:='{"name":"Owl","kind":"familiar","x":10,"y":20,"hp":3,"maxHp":5}';
  endpoints jsonb:=jsonb_build_object('fromX',10,'fromY',20,'toFloor',lower_floor,'toX',10,'toY',20);
begin
  if has_function_privilege('anon','public.ledger_traverse_map_passage(uuid,uuid,uuid,uuid,integer,uuid)','EXECUTE') then
    raise exception 'Anonymous travel grant'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  insert into public.ledger_campaigns(name) values('Passage travel') returning id into camp;
  perform public.ledger_prepare_map(camp,'scene',upper_floor,null,'{"name":"Archive"}');
  perform public.ledger_prepare_map(camp,'floor',lower_floor,upper_floor,'{"name":"Lower","elevation":-10}');
  perform public.ledger_prepare_map(camp,'passage',pit,upper_floor,endpoints||'{"kind":"pit"}');
  perform public.ledger_prepare_map(camp,'passage',ladder,upper_floor,endpoints||'{"kind":"ladder"}');
  perform set_config('request.jwt.claim.sub',player::text,true);
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',camp);
  begin perform public.ledger_traverse_map_passage(camp,upper_floor,actor,pit,0,cmd);raise exception 'Player accepted';
  exception when raise_exception then if sqlerrm<>'Passage travel unavailable.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_map_actor(camp,upper_floor,null,parent,-1,gen_random_uuid(),edit||'{"name":"Rider"}');
  edit:=edit||jsonb_build_object('controllerId',player,'parentId',parent);
  perform public.ledger_set_map_actor(camp,upper_floor,null,actor,-1,gen_random_uuid(),edit||'{"x":9}');
  begin perform public.ledger_traverse_map_passage(camp,upper_floor,actor,pit,0,cmd);raise exception 'Travel away from entrance';
  exception when raise_exception then if sqlerrm<>'Place the actor at the passage entrance first.' then raise; end if; end;
  perform public.ledger_set_map_actor(camp,upper_floor,null,actor,0,gen_random_uuid(),edit);
  perform public.ledger_set_map_publication(camp,upper_floor,0,gen_random_uuid(),true,'Entry');
  select revision into rev from public.ledger_campaigns where id=camp;
  if public.ledger_traverse_map_passage(camp,upper_floor,actor,pit,1,cmd)<>lower_floor then raise exception 'Wrong exit'; end if;
  perform public.ledger_traverse_map_passage(camp,upper_floor,actor,pit,1,cmd);
  if (select revision from public.ledger_campaigns where id=camp)<>rev+1 then raise exception 'Departure or replay revision'; end if;
  if not public.ledger_map_actors(camp,lower_floor) @> jsonb_build_array(jsonb_build_object('id',actor,'parentId',parent,'hp',3,'revision',2)) then raise exception 'Travel lost actor state'; end if;
  begin perform public.ledger_traverse_map_passage(camp,lower_floor,actor,pit,2,gen_random_uuid());raise exception 'Uphill pit';
  exception when raise_exception then if sqlerrm<>'This passage is unavailable in that direction.' then raise; end if; end;
  begin perform public.ledger_traverse_map_passage(camp,lower_floor,actor,ladder,1,gen_random_uuid());raise exception 'Stale travel';
  exception when raise_exception then if sqlerrm<>'Actor changed. Refresh the floor.' then raise; end if; end;
  perform public.ledger_set_map_actor(camp,lower_floor,null,actor,2,gen_random_uuid(),edit||'{"hp":2}');
  perform public.ledger_set_map_publication(camp,lower_floor,0,gen_random_uuid(),true,'Vault');
  select revision into rev from public.ledger_campaigns where id=camp;
  perform public.ledger_traverse_map_passage(camp,lower_floor,actor,ladder,3,gen_random_uuid());
  if (select revision from public.ledger_campaigns where id=camp)<>rev+1 then raise exception 'Same-coordinate published move missed'; end if;
  perform public.ledger_traverse_map_passage(camp,upper_floor,parent,ladder,0,gen_random_uuid());
  select (f->>'revision')::bigint into rev from jsonb_array_elements(public.ledger_map_catalog(camp)#>'{0,floors}') f
    where f->>'id'=lower_floor::text;
  perform public.ledger_manage_map(camp,'delete_floor',upper_floor,lower_floor,rev,'{"confirm":true}');
  if not public.ledger_map_actors(camp,upper_floor) @> jsonb_build_array(jsonb_build_object('id',actor,'revision',5,'parentId',null,'hp',2))
    then raise exception 'Deleting the other floor lost or stranded the surviving child'; end if;
end $$;
rollback;
