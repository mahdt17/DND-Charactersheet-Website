begin;
insert into auth.users(id) values ('61270000-0000-4000-8000-000000000001'),
  ('61270000-0000-4000-8000-000000000002'),('61270000-0000-4000-8000-000000000003');
do $$ begin
  if has_function_privilege('anon','public.ledger_manage_map(uuid,text,uuid,uuid,bigint,jsonb)','execute')
    or has_table_privilege('authenticated','ledger_private.deleted_map_ids','SELECT') then
    raise exception 'Private map management permissions exposed';
  end if;
end $$;

create function public.ledger_test_map_revision(c uuid, s uuid, f uuid default null) returns bigint
language sql stable as $$
  select case when f is null then (m->>'revision')::bigint
    else (select (entry->>'revision')::bigint from jsonb_array_elements(m->'floors') entry where entry->>'id'=f::text) end
  from jsonb_array_elements(public.ledger_map_catalog(c)) m where m->>'id'=s::text
$$;
create function public.ledger_test_map_must_reject(c uuid, op text, s uuid, f uuid, rev bigint, val jsonb, expected text) returns void
language plpgsql as $$
begin
  begin
    perform public.ledger_manage_map(c,op,s,f,rev,val);
  exception when raise_exception then
    if sqlerrm=expected then return; end if;
    raise;
  end;
  raise exception 'Unexpectedly accepted % (expected %)',op,expected;
end $$;

grant execute on function public.ledger_test_map_revision(uuid,uuid,uuid),
  public.ledger_test_map_must_reject(uuid,text,uuid,uuid,bigint,jsonb,text) to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','61270000-0000-4000-8000-000000000001',true);
do $$
declare
  c uuid; second_campaign uuid; s uuid:=gen_random_uuid(); basement uuid:=gen_random_uuid();
  pit uuid:=gen_random_uuid(); rev bigint; old_map bigint; old_floor bigint; actor text;
  changed text:='Map or floor changed. Reload maps and review your change.';
  downhill text:='This elevation would prevent a pit from leading down.';
  confirmed jsonb:='{"confirm":true}';
begin
  insert into public.ledger_campaigns(name) values('Map management fixture') returning id into c;
  insert into public.ledger_campaigns(name) values('Other management fixture') returning id into second_campaign;
  perform public.ledger_prepare_map(c,'scene',s,null,'{"name":"Tower"}');
  perform public.ledger_prepare_map(c,'floor',basement,s,'{"name":"Vault","elevation":-20}');
  old_map:=public.ledger_test_map_revision(c,s);
  perform public.ledger_manage_map(c,'edit_map',s,null,old_map,'{"name":" Tower Keep "}');
  if public.ledger_map_catalog(c)#>>'{0,name}' is distinct from 'Tower Keep' then raise exception 'Map name missing'; end if;
  perform public.ledger_test_map_must_reject(c,'edit_map',s,null,old_map,'{"name":"Stale"}',changed);
  perform public.ledger_test_map_must_reject(c,'delete_map',s,null,old_map,confirmed,changed);
  perform public.ledger_test_map_must_reject(second_campaign,'delete_map',s,null,public.ledger_test_map_revision(c,s),confirmed,'Map management unavailable.');
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,gen_random_uuid(),0,'{}','Floor unavailable.');
  perform public.ledger_test_map_must_reject(c,'edit_map',s,null,public.ledger_test_map_revision(c,s),'{"name":"   "}','Enter a name between 1 and 100 characters.');

  rev:=public.ledger_test_map_revision(c,s,basement);
  perform public.ledger_manage_map(c,'edit_floor',s,basement,rev,'{"name":"Deep vault","elevation":-30}');
  if public.ledger_map_catalog(c)#>>'{0,floors,0,name}' is distinct from 'Deep vault' or
     public.ledger_map_catalog(c)#>>'{0,floors,0,elevation}' is distinct from '-30' then raise exception 'Floor update missing'; end if;
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,basement,rev,'{"name":"Stale","elevation":0}',changed);
  rev:=public.ledger_test_map_revision(c,s,basement);
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,basement,rev,'{"name":"Vault","elevation":-100001}',
    'Enter a whole-number elevation between -100000 and 100000 feet.');
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,basement,rev,'{"name":"Vault","elevation":1.5}',
    'Enter a whole-number elevation between -100000 and 100000 feet.');
  perform public.ledger_prepare_map(c,'passage',pit,s,jsonb_build_object(
    'kind','pit','toFloor',basement,'fromX',5,'fromY',5,'toX',5,'toY',5));
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,s,public.ledger_test_map_revision(c,s,s),'{"name":"Ground","elevation":-31}',downhill);
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,basement,public.ledger_test_map_revision(c,s,basement),'{"name":"Vault","elevation":0}',downhill);
  perform public.ledger_manage_map(c,'edit_floor',s,basement,public.ledger_test_map_revision(c,s,basement),'{"name":"Vault","elevation":-40}');
  perform public.ledger_prepare_map(c,'erase_passage',pit,s,'{}');
  perform public.ledger_manage_map(c,'edit_floor',s,s,public.ledger_test_map_revision(c,s,s),'{"name":"Lower","elevation":-45}');

  old_map:=public.ledger_test_map_revision(c,s);
  old_floor:=public.ledger_test_map_revision(c,s,s);
  perform public.ledger_prepare_map(c,'room',gen_random_uuid(),s,'{"x":5,"y":5,"width":20,"depth":10}');
  perform public.ledger_test_map_must_reject(c,'delete_floor',s,s,old_floor,confirmed,changed);
  perform public.ledger_test_map_must_reject(c,'delete_map',s,null,old_map,confirmed,changed);
  rev:=public.ledger_test_map_revision(c,s,s);
  perform public.ledger_test_map_must_reject(c,'delete_floor',s,s,rev,'{"confirm":false}','Confirm deletion first.');
  perform public.ledger_test_map_must_reject(c,'delete_map',s,null,public.ledger_test_map_revision(c,s),'{}','Confirm deletion first.');

  -- Both a campaign player and an unrelated account have the authenticated role.
  perform set_config('request.jwt.claim.sub','61270000-0000-4000-8000-000000000002',true);
  insert into public.characters(user_id,id,name) values(auth.uid(),'management-player','Map Player');
  insert into public.ledger_campaign_sheets(character_id,campaign_id) values('management-player',c);
  foreach actor in array array['61270000-0000-4000-8000-000000000002','61270000-0000-4000-8000-000000000003'] loop
    perform set_config('request.jwt.claim.sub',actor,true);
    perform public.ledger_test_map_must_reject(c,'edit_map',s,null,old_map,'{"name":"Unauthorized"}','Map management unavailable.');
    perform public.ledger_test_map_must_reject(c,'edit_floor',s,s,rev,'{"name":"Unauthorized","elevation":0}','Map management unavailable.');
    perform public.ledger_test_map_must_reject(c,'delete_floor',s,s,rev,confirmed,'Map management unavailable.');
    perform public.ledger_test_map_must_reject(c,'delete_map',s,null,old_map,confirmed,'Map management unavailable.');
    if public.ledger_map_catalog(c)<>'[]'::jsonb then raise exception 'Private management projection exposed'; end if;
  end loop;
  perform set_config('request.jwt.claim.sub','61270000-0000-4000-8000-000000000001',true);
  perform public.ledger_prepare_map(c,'passage',gen_random_uuid(),basement,jsonb_build_object(
    'kind','stairs','toFloor',s,'fromX',1,'fromY',2,'toX',3,'toY',4));
  old_floor:=public.ledger_test_map_revision(c,s,basement);
  perform public.ledger_manage_map(c,'delete_floor',s,s,public.ledger_test_map_revision(c,s,s),confirmed);
  if public.ledger_map_floor(c,s) is not null or public.ledger_map_floor(c,basement)->'passages' is distinct from '[]'::jsonb
    or jsonb_array_length(public.ledger_map_catalog(c)#>'{0,floors}')<>1 then raise exception 'Floor deletion or passage cleanup failed'; end if;
  perform public.ledger_test_map_must_reject(c,'edit_floor',s,basement,old_floor,'{"name":"Stale","elevation":-40}',changed);
  perform public.ledger_test_map_must_reject(c,'delete_floor',s,basement,public.ledger_test_map_revision(c,s,basement),confirmed,'A map must keep at least one floor.');
  begin
    perform public.ledger_prepare_map(c,'floor',s,s,'{"name":"Ghost floor","elevation":0}');
    raise exception 'Deleted floor resurrected';
  exception when raise_exception then if sqlerrm<>'This map or floor was deleted.' then raise; end if; end;
  perform public.ledger_manage_map(c,'delete_map',s,null,public.ledger_test_map_revision(c,s),confirmed);
  if public.ledger_map_catalog(c)<>'[]'::jsonb or public.ledger_map_floor(c,basement) is not null then raise exception 'Map deletion failed'; end if;
  begin
    perform public.ledger_prepare_map(c,'scene',s,null,'{"name":"Tower"}');
    raise exception 'Deleted map resurrected';
  exception when raise_exception then if sqlerrm<>'This map or floor was deleted.' then raise; end if; end;
end $$;
rollback;
