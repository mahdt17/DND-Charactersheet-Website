import React, {useRef, useState} from 'react';

function ManagementControls({api, campaignId, scene, floor, onSaved}) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  async function run(action) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message || 'Could not complete the map change.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function open(operation) {
    void run(async () => {
      // The floor editor can save geometry without reloading the map selector.
      // Capture the current revision when opening, then keep it through confirmation.
      setDraft(null);
      const maps = await api.mapCatalog(campaignId);
      const currentMap = maps.find(map => map.id === scene.id);
      const isFloor = operation.endsWith('_floor');
      const target = isFloor ? currentMap?.floors.find(item => item.id === floor?.id) : currentMap;
      if (!target) throw Error('This map or floor is no longer available. Reload maps.');
      setDraft({
        operation, isFloor, deleting: operation.startsWith('delete_'), id: target.id,
        revision: target.revision, originalName: target.name, name: target.name,
        elevation: String(target.elevation ?? ''), ambient: target.ambient ?? 'bright', floorCount: currentMap.floors.length,
      });
    });
  }

  function submit(event) {
    event.preventDefault();
    if (!draft) return;
    void run(async () => {
      const value = draft.deleting ? {confirm: true} : {name: draft.name.trim()};
      if (draft.isFloor && !draft.deleting) {
        value.elevation = Number(draft.elevation);
        value.ambient = draft.ambient;
      }
      await api.manageMap(campaignId, draft.operation, scene.id, draft.isFloor ? draft.id : null, draft.revision, value);
      setDraft(null);
      await onSaved();
    });
  }

  const kind = draft?.isFloor ? 'floor' : 'map';
  return <section aria-label="Map and floor settings">
    {!draft && <div className="l-toolbar">
      <button type="button" className="l-button" disabled={busy} onClick={() => open('edit_map')}>Edit map</button>
      <button type="button" className="l-button" disabled={busy || !floor} onClick={() => open('edit_floor')}>Edit floor</button>
      <button type="button" className="l-button" disabled={busy} onClick={() => open('delete_map')}>Delete map</button>
      <button type="button" className="l-button" disabled={busy || !floor || scene.floors.length <= 1}
        title={scene.floors.length <= 1 ? 'A map must keep at least one floor.' : undefined}
        onClick={() => open('delete_floor')}>Delete floor</button>
    </div>}
    {draft && <form onSubmit={submit}><fieldset disabled={busy}>
      <legend>{draft.deleting ? 'Delete' : 'Edit'} {kind}</legend>
      {draft.deleting ? <p>
        {draft.isFloor
          ? <>Permanently delete <strong>{draft.originalName}</strong>, its contents, and its passages to other floors?</>
          : <>Permanently delete <strong>{draft.originalName}</strong> and all {draft.floorCount} {draft.floorCount === 1 ? 'floor' : 'floors'} and their contents?</>}
      </p> : <div className="l-toolbar">
        <label className="l-field">New {kind} name<input autoFocus required maxLength={100} value={draft.name}
          onChange={event => setDraft({...draft, name: event.target.value})}/></label>
        {draft.isFloor && <label className="l-field">Floor elevation (ft)<input type="number" required
          min="-100000" max="100000" step="1" value={draft.elevation}
          onChange={event => setDraft({...draft, elevation: event.target.value})}/></label>}
        {draft.isFloor && <label className="l-field">Ambient light<select aria-label="Ambient light" value={draft.ambient}
          onChange={event=>setDraft({...draft,ambient:event.target.value})}>
          <option value="bright">Bright light</option><option value="dim">Dim light</option><option value="dark">Ordinary darkness</option>
        </select></label>}
      </div>}
      <div className="l-toolbar">
        <button type="button" className="l-button" autoFocus={draft.deleting}
          onClick={() => {setDraft(null); setError('');}}>Cancel</button>
        <button type="submit" className="l-button" disabled={draft.deleting
          ? draft.isFloor && draft.floorCount <= 1 : !draft.name.trim()}>
          {draft.deleting ? 'Confirm delete' : 'Save'} {kind}
        </button>
      </div>
    </fieldset></form>}
    {error && <p role="alert">{error}{' '}
      <button type="button" className="l-button" disabled={busy} onClick={() => {
        void run(async () => {setDraft(null); await onSaved();});
      }}>Reload maps</button>
    </p>}
  </section>;
}

export default function ManageCampaignMap(props) {
  if (!props.scene) return null;
  return <ManagementControls key={[props.campaignId, props.scene.id, props.floor?.id].join('/')} {...props}/>;
}
