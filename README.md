# Adventurer’s Ledger

A React + Vite D&D workspace, hosted on GitHub Pages with Supabase email/password authentication and per-user cloud storage.

## Features

- Responsive character roster and sheets with light/dark themes.
- Guided level-1 creation: species/subrace, class, background, standard array/point buy/custom scores, class skills, Half-Elf choices, starting class equipment, initial subclasses, and spells.
- Guided single-class advancement through level 20: subclass choices, ASIs or recorded custom feats, new spell choices, and Constitution HP adjustments.
- 319 SRD spells, 334 monsters, 237 equipment entries, 15 conditions, and 33 rule sections.
- Class spell preparation, known-spell limits, level-appropriate spell access, regular and Pact Magic slots, rituals, and concentration tracking.
- Dice roller, advantage/disadvantage, ability/skill/save rolls, weapon attacks from equipped gear, armor calculation, HP/temp HP, conditions, inspiration, death-save counters, hit dice, rests, and custom resource counters.
- Inventory, currency, custom actions, feature references, character notes, JSON import/export, and printable sheets.
- Private campaign notebooks and party rosters; saved encounters with creature references, initiative, turn order, and separate combatant HP.
- Disposable in-memory demo, independent from authenticated character storage.

## Rules scope

Creation offers **3.5, 5e (2014), 5.5e (2024), and Custom**. The chosen edition controls catalogs, spell progression, level-up choices, ability bonuses, exhaustion and rest behavior. Custom mode uses a chosen base ruleset and admits every edition plus homebrew. A class from a different edition uses manually configured progression rather than borrowing same-name class slots from the base edition.

3.5 sheets provide base attack bonus, Fortitude/Reflex/Will saves, skill ranks and level-0 slots. Bundled class tables prefill base saves and attack progression. Reference-only classes and races require explicit hit dice and speed; reference spells require an explicit level. Skill budgets, prerequisites, caster-level damage, metamagic, psionics, critical confirmation, multiclassing and conversions remain manual. Custom actions and resource counters support these rules.

This is not complete D&D Beyond parity: multiclassing, realtime collaboration, campaign invitations, maps/VTT, purchased-book content, and full 2024 automation are not implemented. Campaigns are private notebooks. Custom feats/subclasses, conditional or magical bonuses, race-specific spell uses, certain subrace choices (such as High Elf cantrips), and class-specific recovery abilities require manual tracking. Casting spends resources and rolls attacks, damage, and healing where structured spell data is available. Targets, hit resolution, saving throws, resistances, and other effects remain table decisions. Prepared cleric/druid/paladin spells use base class lists; domain and other expanded lists can be recorded in custom features. Choosing skill expertise manually does not validate feature eligibility. Armor uses the first equipped armor and one shield; review multiple armor selections and magic bonuses with the DM.

Existing saved fields are preserved when loading and editing. Legacy characters with incomplete choices can use Edit, Manage spells, inventory, skills, resources, and the level-up flow to fill gaps. Gear selection adds inventory and equips starting weapons/armor; background currency is moved into the purse for newly created characters. Editing AC directly opts out of automatic armor calculation until equipment is toggled again.

## Development

Copy `.env.example` to `.env` and provide:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

In Supabase → Authentication → URL Configuration, include `https://mahdt17.github.io/DND-Charactersheet-Website/` in the redirect allowlist. The signup email template should link to `{{ .ConfirmationURL }}` so the verification link carries the app's return address.

Never put a Supabase secret/service-role key in frontend code. Without Supabase configuration, the demo remains usable.

```sh
npm ci
npm run dev
npm test
npx playwright install chromium
npm run test:browser
npm run build
```

Browser tests support `BROWSER_EXECUTABLE_PATH` for an existing Chromium installation. They exercise the demo and simulated storage failure/recovery. The adapter tests verify query construction, owner filtering, workspace exclusion, round trips, and error propagation against a fake Supabase client; they do not replace live authentication/RLS integration testing.

The existing GitHub Actions deployment publishes `main` using the repository’s Supabase public environment secrets. The configured Pages base path remains `/DND-Charactersheet-Website/`.

## Storage and reliability

For a new database, apply `supabase/schema.sql` followed by `supabase/shared_campaigns.sql`, `supabase/institute_access.sql` and `supabase/delete_campaign.sql`, then `supabase/live_campaign_play.sql` followed by `supabase/shared_sheet_edits.sql`, `supabase/private_encounter_initiative.sql`, `supabase/encounter_logs.sql`, `supabase/live_turn_clock.sql`, `supabase/player_initiative.sql`, and `supabase/visible_turn_clock.sql` (run each migration from `private_encounter_initiative.sql` onward in its own transaction). Existing installations can apply each missing migration once. Private notebooks, encounters and homebrew stay in the per-user `ledger-workspace` row.

Signed-in DMs can open **Campaigns → Start a DM campaign** and give players its invite code. Players select their own characters under **Share a character with your DM**. Each character belongs to one shared campaign at a time. The DM can read all saved sheet fields. Saves, assignments and removals update the open roster through Supabase Realtime, with a refresh on reconnect, tab focus and a ten-second fallback. Players can withdraw access from the same panel.

Character and workspace edits are debounced per record, with serialized writes per record. Failed writes remain pending and can be retried. The app warns before leaving with unsaved changes and flushes before sign-out or wizard completion. Loading failures are reported instead of replacing the character list with an empty list. Multiple browser tabs are not conflict-merged; avoid editing the same record in two tabs simultaneously.

## Data and attribution

SRD JSON is vendored from [5e-bits/5e-database](https://github.com/5e-bits/5e-database), `src/2014/en`, so the app works without runtime calls to a third-party rules API. The license and attribution are in `src/data/LICENSE.md` and linked in the app footer.

This work includes material taken from the System Reference Document 5.1 by Wizards of the Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document, licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).

## Modernization feature coverage

The `codex/modernize-editions-wizard` branch resumes the seven areas requested in “Modernize DND Website”:

1. Full DnD Tools reference catalog: 15,608 entries across all 14 public categories, including 5,035 spells, 3,666 feats and 1,054 classes, verified on September 15, 2026. Feat pages reported both 3,666 and 3,667; both sort directions returned the same 3,666 distinct source IDs. The importer reconciles pagination before publishing. It saves names, stable source identifiers, and source links, preserving distinct same-name entries. Full descriptions remain on DnD Tools. This index does not provide automated 3.5 character mechanics.
2. Creation and advancement spell choices: compact paginated rows, name search, school/level/type filters, visible selected spells, selection counts, and expandable details.
3. Edition selection and cross-edition construction: recovered the original unfinished files and integrated the edition catalogs, eight-step setup, revised level-up flow, 3.5 training controls and Homebrew workshop. Custom characters can mix classes, races and spells, retaining distinct catalog IDs. Homebrew JSON packs can be imported and exported.
4. Weapon attacks roll attack and potential damage together; spell casting selects an available slot and rolls supported attacks, damage, or healing, including cantrip scaling and Eldritch Blast/Scorching Ray attack counts. Damage rolls do not imply a hit or modify a target.
5. Exhaustion: persisted level 0–6 with 2014 disadvantage, reduced speed and effective maximum HP, or revised −2 to d20 tests and −5 ft. speed per level. Advantage and disadvantage cancel. Long rests can reduce exhaustion after qualifying recovery; 3.5 conditions remain separate from the 5e exhaustion scale.
6. Separate class Features, Feats, and Traits tabs with persistent notes.
7. Suggested next improvements: prerequisite-aware multiclass planning, reusable homebrew feature automation, and per-spell target/save resolution. The current update includes edition-specific regression coverage and stable source IDs as foundations.

The reference index is generated by `python scripts/import_dndtools.py` without extra Python dependencies. Run from the repository root. It rejects missing counts, repeated pagination and unreconciled final counts before writing a complete manifest. When source pages disagree, it traverses both sort directions and verifies source IDs; the manifest records observed source counts. Verified temporary category checkpoints allow an interrupted import to resume within one hour. The verified index is committed with the app. CI checks its manifest, category counts, unique IDs and source URLs without scraping. Refreshing source data is an explicit maintenance task. Normal app use reads bundled JSON rather than scraping DnD Tools.

Additional regression checks: `node tests/casting.mjs`, `node tests/editions.mjs`, and `node tests/browser-editions.mjs`. The edition data check requires the generated reference catalog.

### Revised edition catalog recovery

Restored separate 2024 reference datasets from `5e-bits/5e-database/src/2024/en`: 339 spells, 12 classes, 9 species, 17 feats, 4 backgrounds, 12 subclasses, 232 features, 67 traits, and 287 progression records. The compendium loads revised references separately and supports spell level/school filters. Characters marked 2024 use these revised progression records; unlabeled characters retain 2014 behavior. Original draft files are preserved in the prior checkout. The recovered 3.5 SRD contributes 608 spells, 44 classes, seven races and 114 feats with descriptions, in addition to the complete DnD Tools name-and-link reference index.

### Rebuilding licensed edition data

`python scripts/build-edition-data.py /path/to/5e-database /path/to/srd-v3.5` rebuilds the combined edition datasets from local source checkouts. The 3.5 source is [olimot/srd-v3.5](https://github.com/olimot/srd-v3.5); its Open Game Content declaration and complete license are distributed in `public/OGL-1.0a.txt`. Source descriptions are converted to plain text, with tables retained for class progression. Revised data comes from SRD 5.2.1 under CC BY 4.0; see `src/data/LICENSE.md`. DnD Tools entries are name-and-source-link references, not a redistributed copy of all source-book prose.

DMs can open a shared sheet and use **Manage items and feats** to give or remove entries. In the campaign roster, **Start live encounter** opens an initiative order shared with the party. Players roll from their character sheets, and the DM enters NPC or enemy initiative totals. The DM cycles through every combatant. Player sheets keep the last announced turn highlighted until the next visible combatant acts. Revealing the active combatant announces its turn immediately.

For the DM map preparation feature, apply `supabase/campaign_maps.sql` in one transaction after `supabase/live_turn_clock.sql`. Open a hosted campaign and choose **DM maps** to create private maps, floors and rooms. Each floor starts with a 200 × 150 ft workspace. Draw with two clicks or enter coordinates; hiding the grid preserves distances. Use **Connect floors** to place stairs, ladders, or a one-way pit between two floors of the same map. The DM can inspect either endpoint.

Use **Draw wall** or **Draw door** to place two endpoints on the selected floor, or enter the coordinates in feet. The preview follows the current zoom and snapping settings. Choose **Add wall** or **Add door** to save. Doors start closed. The DM can open, close or erase them from the list under the canvas. Open doors appear as dashed lines. These private drawing tools are available during exploration and combat. Movement and visibility rules for barriers are tracked in the VTT roadmap.

Choose **Edit** beside a room to move or resize its outline. Click its new top-left corner or type the coordinates and dimensions in feet. The dashed outline previews the change. **Save room** commits it and **Cancel room edit** discards the preview. If another tab has changed the room, refresh the floor and select it again.

**Undo room edit** and **Redo room edit** cover the last 32 saved room moves or resizes during the current floor view. Each undo or redo saves the restored bounds. A new room edit clears redo. Refreshing drops history for rooms changed in another tab. Switching floors or closing the editor clears this local history.

Use **Freehand** to drag a stroke or **Polygon** to click an outline in vertex order. Both tools also accept coordinates in feet. The preview stays on the device until you save. **Undo drawing** and **Redo drawing** cover the last 32 drawing additions and erasures on the open floor. Reopening the editor keeps saved drawings and starts a fresh history. Each drawing supports 128 points. Longer strokes simplify as you draw. Each floor allows 256 stored drawings, including erased drawings retained for retries and undo.

Choose **Map image** in the DM floor editor to import a PNG, JPEG, or WebP. The preview fits the floor by default. For a map with a known distance, enable **Calibrate image**, mark two points or enter their pixel coordinates, and enter the distance in feet. **Save map image** places it beneath the drawings at the top-left of the floor. Each floor keeps its own scale, and the floor boundary clips images that extend beyond it. If another DM session changes the image while you are calibrating it, the editor preserves your measurements and shows the latest saved version. Choose **Discard my changes** to use that version or **Reapply my changes** and then **Save map image** to keep your calibration.

The browser converts the image to WebP before upload, with a maximum edge of 2,048 pixels and a 2 MiB limit. The campaign map SQL creates the private Storage bucket. Each campaign has ten image slots, and identical converted images can share a slot across floors. Abandoned uploads are eligible for cleanup after 15 minutes. Opening DM maps, importing images, removing an image, or deleting a campaign can collect unused files.

Apply `supabase/manage_campaign_maps.sql` in one transaction after the campaign map schema to enable map and floor settings. **Edit floor** changes the name and elevation. Deletion asks for confirmation and checks for intervening edits.

Use **Map layers** to choose which kinds of marks appear on your device. A hidden grid still permits snapping. Set **Grid shape** to square or hex, or turn off **Show 5-ft grid** for a gridless view. The ruler always measures the straight-line distance in feet. Line, rectangle and corridor tools save editable drawing-layer content as strokes or polygon outlines. The **Terrain, objects and notes** tool saves labeled footprints on the selected floor and supports moving, resizing, erasing, undo and redo. Terrain and obstacle marks currently serve as DM annotations.

Apply `supabase/edit_map_sketches.sql` and `supabase/map_actors.sql` after map management, each in one transaction. Choose **Move or resize drawing** to edit a saved outline and undo or redo its geometry change.

Use **Actors** to place characters, monsters, mounts and companions. You can assign a controller, link a companion to a parent actor, or duplicate an enemy with independent hit points. A linked character uses HP from its sheet. Encounter-only tokens expire when the encounter ends. Permanent actors stay on the floor. Dismiss a token to hide it and restore it from the actor list.

Apply `supabase/player_maps.sql` after `supabase/map_actors.sql`. In **DM maps**, enter a player-facing floor label and choose **Publish floor**. Players can use **Open map** on a shared character sheet during exploration or combat. The published view shows actors linked to that character or delegated to its player. **Unpublish floor** withdraws access.

Apply `supabase/player_map_geometry.sql` after the player maps migration. Use **Share floor geometry** to give players a copy of an individual room, outline, or terrain, obstacle or object footprint. Later edits to the private shape appear for players when the DM chooses **Refresh shared shape**. **Withdraw shape** removes the copy.

Players can select a token on the map or in the actor list, change the grid and zoom, and dock the map beside the sheet, enter fullscreen, or open a separate window. The separate window stays linked to the open sheet and keeps the same floor, selected token, grid and zoom. Closing that window returns the map to the sheet.

To move a token between floors, the DM saves it at a passage entrance, opens **Edit** for that actor, and chooses the destination under **Passage travel**. Stairs and ladders work both ways. Pits lead down. The token arrives at the mapped exit with its HP, controller and relationships intact. Linked creatures can travel separately. Players see the change on published floors they can access.

Apply `supabase/map_sight.sql` after the player map geometry migration. Under **Edit** → **Player sight and visibility**, give a linked character a scene sight range and a darkvision range in feet. Give another token a public name and set the light at its position to let eligible characters see it. A blank public name keeps it private to its owner and controller. The server checks the active sheet, floor, distance, walls and closed doors before returning the public name and position. This controls token visibility. Shared drawings still go to everyone with access to that floor.

In the DM actor editor, **Choose actor source** starts a token from a compendium monster or one of the DM's saved character sheets. Copies of monsters track their own hit points. A token linked to a saved sheet displays HP from that character.
### Carried lights on the player map

Apply `supabase/map_lighting.sql` after `supabase/map_sight.sql`. Set the floor’s ambient light under **Edit floor**. New token visibility settings inherit it. Existing token lighting overrides can be switched to **Use floor lighting**.

In the DM actor editor, open **Carried light source**, enable **Emit light**, and set both radii in feet from the token. A bright radius of 20 and an outer radius of 40 gives 20 feet of bright light followed by 20 feet of dim light. Turn off **Emit light** to put the light out while keeping its radii.

The source follows the token, including between floors. A wall or closed door can block the light or the observer’s view. A hidden carrier can illuminate a publicly named token without revealing the carrier. When the carrier is dismissed, its light goes out.

### Character fog of war

Apply `supabase/map_fog.sql` after the lighting migration. In **DM maps**, open **Character fog of war**, choose a shared sheet and enable fog for the current floor. Pick two corners on the preview or enter a rectangle in feet, then choose **Reveal rectangle** or **Conceal rectangle**. Squares are five feet wide. Turning fog off preserves that sheet’s revealed squares for the next time it is enabled.

A player can always locate owned or controlled tokens. Other tokens must be in both sight and explored territory. A shared shape appears once the rectangle that contains it is fully explored. The server filters the floor before it reaches the browser.
