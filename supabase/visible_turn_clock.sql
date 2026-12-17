-- A separate clock for announced turns keeps hidden turns out of player snapshots.
alter table ledger_private.campaign_encounters add column player_clock jsonb not null default '{}';

create function ledger_private.next_player_clock(campaign uuid, encounter jsonb, previous jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  dm_turn jsonb:=encounter->'turn';
  actor text:=dm_turn->>'actor';
  visible_ids jsonb;
  history jsonb;
  sequence_no bigint;
  round_no integer;
begin
  if actor is null then return '{}'; end if;
  select coalesce(jsonb_object_agg(id,true),'{}') into visible_ids from (
    select npc->>'id' as id from jsonb_array_elements(encounter->'npcs') npc
    where encounter->'visibility'->(npc->>'id')='true'::jsonb
    union all
    select s.user_id::text||':'||s.character_id from public.ledger_campaign_sheets s
    where s.campaign_id=campaign and coalesce(encounter->'visibility'->(s.user_id::text||':'||s.character_id),'true')='true'::jsonb
  ) visible;
  -- Keep at most one announced turn per visible participant, newest first.
  select coalesce(jsonb_agg(item order by pos),'[]') into history
  from jsonb_array_elements(previous->'history') with ordinality as items(item,pos)
  where visible_ids ? (item->>'actor');
  if not (visible_ids ? actor) or (previous->'dmSerial'=dm_turn->'serial' and history#>>'{0,actor}'=actor) then
    return previous||jsonb_build_object('history',history);
  end if;

  sequence_no:=coalesce((previous->>'serial')::bigint,0)+1;
  round_no:=case when previous->>'round' is null then 1
    when (dm_turn->>'round')::int>(previous->>'dmRound')::int then (previous->>'round')::int+1
    else (previous->>'round')::int end;
  select coalesce(jsonb_agg(item order by pos),'[]') into history
  from jsonb_array_elements(history) with ordinality as items(item,pos) where item->>'actor'<>actor;
  return jsonb_build_object('dmSerial',dm_turn->'serial','dmRound',dm_turn->'round','round',round_no,'serial',sequence_no,
    'history',jsonb_build_array(jsonb_build_object('actor',actor,'round',round_no,'serial',sequence_no))||history);
end $$;

create function ledger_private.record_player_turn() returns trigger language plpgsql set search_path='' as $$
begin
  if old.state->'turn' is distinct from new.state->'turn'
    or old.state->'visibility' is distinct from new.state->'visibility'
    or old.state->'npcs' is distinct from new.state->'npcs' then
    new.player_clock:=ledger_private.next_player_clock(new.campaign_id,new.state,old.player_clock);
  end if;
  return new;
end $$;
create trigger record_player_turn before update of state on ledger_private.campaign_encounters
for each row execute function ledger_private.record_player_turn();

-- Existing encounters keep their round number. Only the current actor has a
-- known turn at upgrade time, so a concealed opening waits for a visible turn.
update ledger_private.campaign_encounters set player_clock=ledger_private.next_player_clock(campaign_id,state,
  jsonb_build_object('round',state#>'{turn,round}','dmRound',state#>'{turn,round}'))
where state->'turn' is not null;

create function ledger_private.player_combat_view(campaign uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare encounter jsonb; visible_entries jsonb; announced jsonb;
begin
  encounter:=ledger_private.ledger_combat_state(campaign);
  if encounter is null then return null; end if;
  select coalesce(jsonb_agg(entry order by pos),'[]') into visible_entries
  from jsonb_array_elements(encounter->'entries') with ordinality as roster(entry,pos)
  where entry->'visible'='true'::jsonb;
  encounter:=jsonb_set(encounter,'{entries}',visible_entries);
  select item||jsonb_build_object('name',entry->'name') into announced
  from ledger_private.campaign_encounters e
  cross join lateral jsonb_array_elements(e.player_clock->'history') with ordinality as turns(item,pos)
  join jsonb_array_elements(visible_entries) as roster(entry) on entry->>'id'=item->>'actor'
  where e.campaign_id=campaign order by pos limit 1;
  if announced is not null then encounter:=encounter||jsonb_build_object('turn',announced); end if;
  return encounter;
end $$;

create or replace function public.ledger_player_combat_state(p_campaign uuid,p_character text)
returns jsonb language sql stable security definer set search_path='' as $$
  select ledger_private.player_combat_view(p_campaign)
  where exists(select from public.ledger_campaign_sheets
    where campaign_id=p_campaign and user_id=auth.uid() and character_id=p_character);
$$;

create or replace function public.ledger_combat_state(p_campaign uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare view_state jsonb; cursor_state jsonb; visible_actor jsonb;
begin
  if not exists(select from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid()) then
    return ledger_private.player_combat_view(p_campaign);
  end if;
  view_state:=ledger_private.ledger_combat_state(p_campaign);
  if view_state is null then return null; end if;
  select state->'turn' into cursor_state from ledger_private.campaign_encounters where campaign_id=p_campaign;
  if cursor_state is null then return view_state; end if;
  select e into visible_actor from jsonb_array_elements(view_state->'entries') e where e->>'id'=cursor_state->>'actor';
  return view_state||jsonb_build_object('turn',jsonb_build_object('serial',cursor_state->'serial','round',cursor_state->'round','actor',visible_actor->'id','name',visible_actor->'name'));
end $$;
revoke all on function ledger_private.next_player_clock(uuid,jsonb,jsonb),
  ledger_private.record_player_turn(),ledger_private.player_combat_view(uuid) from public,anon,authenticated;
