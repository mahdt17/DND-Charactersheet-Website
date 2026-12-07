-- Character sheets always use player visibility, including sheets owned by the DM.
create or replace function public.ledger_player_combat_state(p_campaign uuid, p_character text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  encounter jsonb;
  visible_entries jsonb;
  active_entry jsonb;
begin
  if not exists (
    select from public.ledger_campaign_sheets
    where campaign_id=p_campaign and user_id=auth.uid() and character_id=p_character
  ) then return null; end if;

  encounter:=public.ledger_combat_state(p_campaign);
  if encounter is null then return null; end if;

  select coalesce(jsonb_agg(entry order by position),'[]'::jsonb) into visible_entries
  from jsonb_array_elements(encounter->'entries') with ordinality as roster(entry,position)
  where entry->'visible'='true'::jsonb;
  encounter:=jsonb_set(encounter,'{entries}',visible_entries);

  if encounter ? 'turn' then
    select entry into active_entry from jsonb_array_elements(visible_entries) as roster(entry)
    where entry->>'id'=encounter#>>'{turn,actor}';
    encounter:=jsonb_set(encounter,'{turn}',jsonb_build_object(
      'serial',encounter#>'{turn,serial}', 'round',encounter#>'{turn,round}',
      'actor',active_entry->'id', 'name',active_entry->'name'));
  end if;
  return encounter;
end $$;
revoke all on function public.ledger_player_combat_state(uuid,text) from public,anon;
grant execute on function public.ledger_player_combat_state(uuid,text) to authenticated;
