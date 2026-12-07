begin;
insert into auth.users(id) values('98ed0000-0000-4000-8000-000000000001'),('98ed0000-0000-4000-8000-000000000002'),('98ed0000-0000-4000-8000-000000000003');
do $$ begin
  if has_function_privilege('anon','public.ledger_actor_sight(uuid,uuid,uuid)','EXECUTE')
    or has_table_privilege('authenticated','ledger_private.map_actor_sight','SELECT') then raise exception 'Sight grants'; end if;
end $$;
set local role authenticated;
do $$
declare
  dm uuid:='98ed0000-0000-4000-8000-000000000001'; elf uuid:='98ed0000-0000-4000-8000-000000000002';
  human_id uuid:='98ed0000-0000-4000-8000-000000000003'; camp uuid; floor_id uuid:=gen_random_uuid();
  elf_token uuid:=gen_random_uuid(); human_token uuid:=gen_random_uuid(); target uuid:=gen_random_uuid();
  door uuid:=gen_random_uuid(); cmd uuid:=gen_random_uuid(); published uuid; actor jsonb; projection jsonb; member_id uuid;
  origin jsonb:='{"name":"Lookout","kind":"pc","x":10,"y":10,"sheetId":"hero"}';
begin
  perform set_config('request.jwt.claim.sub',dm::text,true);
  insert into public.ledger_campaigns(name) values('Light fixture') returning id into camp;
  perform public.ledger_prepare_map(camp,'scene',floor_id,null,'{"name":"Private floor"}');
  perform public.ledger_set_map_publication(camp,floor_id,0,gen_random_uuid(),true,'Gatehouse');
  foreach member_id in array array[elf,human_id] loop
    perform set_config('request.jwt.claim.sub',member_id::text,true);
    insert into public.characters(user_id,id,name) values(member_id,'hero','Lookout');
    insert into public.ledger_campaign_sheets(character_id,campaign_id) values('hero',camp);
  end loop;
  published:=(public.ledger_player_maps(camp,'hero')#>>'{0,id}')::uuid;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_map_actor(camp,floor_id,null,elf_token,-1,gen_random_uuid(),origin||jsonb_build_object('ownerId',elf));
  perform public.ledger_set_map_actor(camp,floor_id,null,human_token,-1,gen_random_uuid(),origin||jsonb_build_object('ownerId',human_id));
  perform public.ledger_set_map_actor(camp,floor_id,null,target,-1,gen_random_uuid(),'{"kind":"monster","name":"Secret spy","x":40,"y":10}');
  perform public.ledger_set_actor_sight(camp,floor_id,elf_token,0,gen_random_uuid(),'','bright',60,30);
  perform public.ledger_set_actor_sight(camp,floor_id,human_token,0,gen_random_uuid(),'','bright',60,0);
  perform public.ledger_set_actor_sight(camp,floor_id,target,0,cmd,'Silhouette','dark',0,0);
  perform public.ledger_set_actor_sight(camp,floor_id,target,0,cmd,'Silhouette','dark',0,0);
  begin perform public.ledger_set_actor_sight(camp,floor_id,target,0,cmd,'Other','dark',0,0);raise exception 'Conflicting retry accepted';
  exception when raise_exception then if sqlerrm<>'Sight settings changed. Reload the actor.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',elf::text,true);
  projection:=public.ledger_player_map(camp,'hero',published);
  select item into actor from jsonb_array_elements(projection->'actors') item where item->>'name'='Silhouette';
  if actor is null or (actor->>'id')::uuid=target or actor-'id'<>'{"name":"Silhouette","kind":"monster","x":40,"y":10}'
    or position('Secret spy' in projection::text)>0 then raise exception 'Wrong darkvision projection'; end if;
  if public.ledger_actor_sight(camp,floor_id,target) is not null then raise exception 'Private settings exposed'; end if;
  begin perform public.ledger_set_actor_sight(camp,floor_id,target,1,gen_random_uuid(),'Revealed','bright',0,0);raise exception 'Player changed visibility';
  exception when raise_exception then if sqlerrm<>'Actor sight unavailable.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',human_id::text,true);
  if jsonb_array_length(public.ledger_player_map(camp,'hero',published)->'actors')<>1 then raise exception 'Ordinary sight in darkness'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_actor_sight(camp,floor_id,target,1,gen_random_uuid(),'Silhouette','dim',0,0);
  perform public.ledger_prepare_map(camp,'barrier',door,floor_id,'{"kind":"door","x1":20,"x2":20,"y1":5,"y2":15}');
  perform set_config('request.jwt.claim.sub',elf::text,true);
  if jsonb_array_length(public.ledger_player_map(camp,'hero',published)->'actors')<>1 then raise exception 'Closed door failed to block'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_prepare_map(camp,'door_state',door,floor_id,'{"open":true,"revision":0}');
  perform set_config('request.jwt.claim.sub',human_id::text,true);
  if not (public.ledger_player_map(camp,'hero',published)->'actors') @> jsonb_build_array(actor) then raise exception 'Open door or dim light hid target'; end if;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.ledger_set_map_actor(camp,floor_id,null,target,0,gen_random_uuid(),'{"kind":"monster","name":"Secret spy","x":71,"y":10}');
  perform set_config('request.jwt.claim.sub',human_id::text,true);
  if jsonb_array_length(public.ledger_player_map(camp,'hero',published)->'actors')<>1 then raise exception 'Target beyond range'; end if;
end $$;
rollback;
