begin;
insert into auth.users(id) values ('3ac60000-0000-4000-8000-000000000001'),('3ac60000-0000-4000-8000-000000000002'),('3ac60000-0000-4000-8000-000000000003');
do $$ begin
  if has_table_privilege('authenticated','ledger_private.map_publications','SELECT,INSERT,UPDATE,DELETE') or
     has_function_privilege('anon','public.ledger_player_map(uuid,text,uuid)','EXECUTE') or
     has_function_privilege('anon','public.ledger_player_maps(uuid,text)','EXECUTE') or
     has_function_privilege('anon','public.ledger_set_map_publication(uuid,uuid,integer,uuid,boolean,text)','EXECUTE') then
    raise exception 'Unexpected publication privileges'; end if;
end $$;
set local role authenticated;
do $$
declare
  dm uuid:='3ac60000-0000-4000-8000-000000000001'; player uuid:='3ac60000-0000-4000-8000-000000000002';
  second uuid:='3ac60000-0000-4000-8000-000000000003'; camp uuid; floor uuid:=gen_random_uuid(); secret uuid:=gen_random_uuid();
  owned uuid:=gen_random_uuid(); delegated uuid:=gen_random_uuid(); enemy uuid:=gen_random_uuid(); temporary uuid:=gen_random_uuid();
  other uuid:=gen_random_uuid(); cmd uuid:=gen_random_uuid(); pub uuid; live uuid; rev bigint; view jsonb; catalog jsonb;
  token jsonb:='{"kind":"pc","name":"Hero","x":15,"y":40}'; pet jsonb; mob jsonb;
begin
  perform set_config('request.jwt.claim.sub',dm::text,true);
  insert into public.ledger_campaigns(name) values('Player map permissions') returning id into camp;
  perform public.ledger_prepare_map(camp,'scene',floor,null,'{"name":"DM secret dungeon"}');
  perform public.ledger_prepare_map(camp,'floor',secret,floor,'{"name":"Sealed floor","elevation":20}');
  perform public.ledger_prepare_map(camp,'room',gen_random_uuid(),floor,'{"x":0,"y":0,"width":10,"depth":10}');
  if public.ledger_map_publication(camp,floor) is distinct from '{"published":false,"label":"","revision":0,"lastCommand":null}'::jsonb then
    raise exception 'New floors must be private'; end if;
  perform set_config('request.jwt.claim.sub',player::text,true);
  insert into public.characters(user_id,id,name) values(player,'hero','First'),(player,'other','Other');
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values ('hero',camp),('other',camp);
  perform set_config('request.jwt.claim.sub',second::text,true);
  insert into public.characters(user_id,id,name) values(second,'hero','Same local sheet ID');
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values ('hero',camp);
  perform set_config('request.jwt.claim.sub',dm::text,true);
  token:=token||jsonb_build_object('ownerId',player,'sheetId','hero');
  pet:=jsonb_build_object('kind','familiar','name','Cat','x',2,'y',5,'hp',4,'maxHp',5,'parentId',owned,'controllerId',player);
  mob:='{"kind":"monster","name":"Hidden ambusher","x":2,"y":5,"hp":4,"maxHp":5}';
  select revision into rev from public.ledger_campaigns where id=camp;
  perform public.ledger_set_map_actor(camp,floor,null,owned,-1,gen_random_uuid(),token);
  perform public.ledger_set_map_actor(camp,floor,null,other,-1,gen_random_uuid(),token||jsonb_build_object('ownerId',second));
  perform public.ledger_set_map_actor(camp,floor,null,delegated,-1,gen_random_uuid(),pet);
  perform public.ledger_set_map_actor(camp,floor,null,enemy,-1,gen_random_uuid(),mob);
  perform public.ledger_set_map_actor(camp,secret,null,gen_random_uuid(),-1,gen_random_uuid(),token);
  if (select revision from public.ledger_campaigns where id=camp)<>rev then raise exception 'Unpublished activity emitted'; end if;
  perform set_config('request.jwt.claim.sub',player::text,true);
  if public.ledger_player_maps(camp,'hero')<>'[]'::jsonb or public.ledger_player_map(camp,'hero',floor) is not null or
    public.ledger_map_publication(camp,floor) is not null then raise exception 'Unpublished map leaked'; end if;
  begin perform public.ledger_set_map_publication(camp,floor,0,cmd,true,'Hacked');raise exception 'Player published floor';
  exception when raise_exception then if sqlerrm<>'Map publication unavailable.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_map_publication(camp,floor,0,cmd,true,'Village square');
  perform public.ledger_set_map_publication(camp,floor,0,cmd,true,'Village square');
  begin perform public.ledger_set_map_publication(camp,floor,0,cmd,true,'Changed replay');raise exception 'Changed replay accepted';
  exception when raise_exception then if sqlerrm<>'Publication changed. Refresh the floor.' then raise; end if; end;
  if (select revision from public.ledger_campaigns where id=camp)<>rev+1 then raise exception 'Publication notification mismatch'; end if;
  perform public.ledger_set_map_actor(camp,floor,null,enemy,0,gen_random_uuid(),mob||'{"x":3}');
  perform public.ledger_set_map_actor(camp,floor,null,delegated,0,gen_random_uuid(),pet||'{"hp":1}');
  if (select revision from public.ledger_campaigns where id=camp)<>rev+1 then raise exception 'Hidden actor or private HP change emitted'; end if;
  perform public.ledger_set_map_actor(camp,floor,null,owned,0,gen_random_uuid(),token||'{"x":20}');
  if (select revision from public.ledger_campaigns where id=camp)<>rev+2 then raise exception 'Public actor move omitted'; end if;
  perform set_config('request.jwt.claim.sub',player::text,true);
  catalog:=public.ledger_player_maps(camp,'hero'); pub:=(catalog#>>'{0,id}')::uuid;
  if pub is null or pub=floor or catalog<>jsonb_build_array(jsonb_build_object('id',pub,'label','Village square')) then raise exception 'Private catalog fields leaked'; end if;
  view:=public.ledger_player_map(camp,'hero',pub);
  if view-'actors' is distinct from catalog->0 or jsonb_array_length(view->'actors')<>2 or not view->'actors' @>
    jsonb_build_array(jsonb_build_object('id',owned,'kind','pc','name','Hero','x',20,'y',40),jsonb_build_object('id',delegated,'kind','familiar','name','Cat','x',2,'y',5)) or
    exists(select from jsonb_array_elements(view->'actors') t where t-array['id','kind','name','x','y']<>'{}'::jsonb) then
    raise exception 'Player DTO mismatch'; end if;
  if public.ledger_player_map(camp,'other',pub)->'actors' is distinct from jsonb_build_array(jsonb_build_object('id',delegated,'kind','familiar','name','Cat','x',2,'y',5)) or
    public.ledger_player_map(camp,'absent',pub) is not null or public.ledger_player_map(camp,'hero',secret) is not null then raise exception 'Sheet scope mismatch'; end if;
  perform set_config('request.jwt.claim.sub',second::text,true);
  if public.ledger_player_map(camp,'hero',pub)->'actors' is distinct from jsonb_build_array(jsonb_build_object('id',other,'kind','pc','name','Hero','x',15,'y',40)) then
    raise exception 'Sheet ID collision crossed players'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_combat_command(camp,null,'start','{"name":"Bridge encounter"}'); live:=(public.ledger_combat_state(camp)->>'id')::uuid;
  perform public.ledger_set_map_actor(camp,floor,live,temporary,-1,gen_random_uuid(),pet);
  perform set_config('request.jwt.claim.sub',player::text,true);
  if jsonb_array_length(public.ledger_player_map(camp,'hero',pub)->'actors')<>3 then raise exception 'Live actor missing'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_combat_command(camp,live,'end','{}');
  perform public.ledger_set_map_actor(camp,floor,null,delegated,1,gen_random_uuid(),pet||'{"dismissed":true}');
  perform set_config('request.jwt.claim.sub',player::text,true);
  if jsonb_array_length(public.ledger_player_map(camp,'hero',pub)->'actors')<>1 then raise exception 'Dismissed or ended actor exposed'; end if;
  delete from public.ledger_campaign_sheets where campaign_id=camp and user_id=player;
  if public.ledger_player_maps(camp,'hero')<>'[]'::jsonb or public.ledger_player_map(camp,'hero',pub) is not null then raise exception 'Withdrawn player retained access'; end if;
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',camp);
  if public.ledger_player_map(camp,'hero',pub)->'actors' is distinct from '[]'::jsonb then raise exception 'Withdrawn actor link revived'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_map_publication(camp,floor,1,gen_random_uuid(),false,'Village square');
  perform set_config('request.jwt.claim.sub',second::text,true);
  if public.ledger_player_maps(camp,'hero')<>'[]'::jsonb or public.ledger_player_map(camp,'hero',pub) is not null then raise exception 'Unpublished alias retained access'; end if;
end $$;
rollback;
