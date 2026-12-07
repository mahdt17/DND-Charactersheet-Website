import {sheetWithInstituteAccess} from './instituteAccess.js';

const fields='id,name';
export const invitePattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function result(query) {
  const {data,error}=await query;
  if(error)throw Error(error.message);
  return data;
}

export function campaignService(client,userId) {
  const campaigns=()=>client.from('ledger_campaigns');
  const sheets=()=>client.from('ledger_campaign_sheets');
  const channels=new Map();
  const encounterReads=new Map();
  const mapImages=()=>client.storage.from('ledger-map-images');

  // A claim fixes the object's generation before Storage removes its bytes.
  // Unfinished claims remain available on a later visit, including after a campaign is deleted.
  async function cleanupMapImages() {
    try {
      let paths;
      const attempted=new Set();
      do {
        paths=await result(client.rpc('ledger_claim_map_image_cleanup'));
        if(!paths.length||paths.some(path=>attempted.has(path)))return;
        paths.forEach(path=>attempted.add(path));
        await result(mapImages().remove(paths));
        await result(client.rpc('ledger_finish_map_image_cleanup',{p_paths:paths}));
      } while(paths.length===100);
    } catch {
      // Cleanup is opportunistic. A failed cleanup must not invalidate a committed edit.
    }
  }

  async function uploadMapImage(campaign,hash,blob) {
    if(blob.type!=='image/webp'||!blob.size||blob.size>2*1024*1024)
      throw Error('Map images must be WebP files of at most 2 MiB.');
    await cleanupMapImages();
    const reserve=()=>result(client.rpc('ledger_reserve_map_image',{p_campaign:campaign,p_hash:hash}));
    const reservation=await reserve();
    if(reservation.exists)return;
    try {
      await result(mapImages().upload(reservation.path,blob,{contentType:'image/webp',upsert:false}));
    } catch(error) {
      // A competing tab may have uploaded the bytes, or Storage's reply may have been lost.
      const confirmed=await reserve().catch(()=>null);
      if(!confirmed?.exists||confirmed.path!==reservation.path)throw error;
    }
  }

  return {
    userId,
    async list() {
      const [hosted,assigned]=await Promise.all([
        result(campaigns().select(fields).eq('dm_id',userId).order('name')),
        result(sheets().select('campaign_id,character_id,campaign:ledger_campaigns(name)').eq('user_id',userId)),
      ]);
      return {hosted,assigned};
    },
    start(name) {
      return result(campaigns().insert({name:name.trim()}).select(fields).single());
    },
    async removeCampaign(id) {
      const removed=await result(campaigns().delete().eq('id',id).eq('dm_id',userId).select('id').single());
      await cleanupMapImages();
      return removed;
    },
    assign(code,characterId) {
      return result(sheets().insert({campaign_id:code.trim(),character_id:characterId}));
    },
    leave(campaignId,ownerId,characterId) {
      return result(sheets().delete().eq('campaign_id',campaignId).eq('user_id',ownerId).eq('character_id',characterId));
    },
    roster(id) {
      return result(sheets().select('user_id,character_id,sheet:characters!inner(name,race,class_name,level,updated_at)').eq('campaign_id',id));
    },
    async sheet(id,member) {
      const row=await result(sheets().select('sheet:characters!inner(data,institute_access,updated_at)').eq('campaign_id',id)
        .eq('user_id',member.user_id).eq('character_id',member.character_id).maybeSingle());
      if(!row?.sheet)return null;
      return {updated_at:row.sheet.updated_at,data:sheetWithInstituteAccess(row.sheet)};
    },
    reward(campaign,member,field,adding,entry) {
      return result(client.rpc('ledger_change_reward',{p_campaign:campaign,p_owner:member.user_id,p_sheet:member.character_id,p_field:field,p_add:adding,p_entry:entry}));
    },
    editSheet(campaign,member,edit,value) {
      return result(client.rpc('ledger_edit_shared_sheet',{p_campaign:campaign,p_owner:member.user_id,p_sheet:member.character_id,p_edit:edit,p_value:value}));
    },
    async rewardUpdate(character) {
      return result(client.from('characters').select('data,institute_access')
        .eq('user_id',userId).eq('id',character.id).or('data->>campaignRewardVersion.neq.'+(Number(character.campaignRewardVersion)||0)+',live_timer_version.gt.'+(Number(character.combatClockVersion)||0)).maybeSingle());
    },
    async membership(characterId) {
      const row=await result(sheets().select('campaign_id').eq('user_id',userId).eq('character_id',characterId).maybeSingle());
      return row?.campaign_id||'';
    },
    mapCatalog(id) {
      void cleanupMapImages();
      return result(client.rpc('ledger_map_catalog',{p_campaign:id}));
    },
    mapFloor(id,floor) { return result(client.rpc('ledger_map_floor',{p_campaign:id,p_floor:floor})); },
    mapPublication(campaign,floor) {
      return result(client.rpc('ledger_map_publication',{p_campaign:campaign,p_floor:floor}));
    },
    setMapPublication(campaign,floor,revision,commandId,published,label) {
      return result(client.rpc('ledger_set_map_publication',{p_campaign:campaign,p_floor:floor,p_revision:revision,
        p_command:commandId,p_published:published,p_label:label}));
    },
    playerMaps(campaign,sheet) {
      return result(client.rpc('ledger_player_maps',{p_campaign:campaign,p_sheet:sheet}));
    },
    playerMap(campaign,sheet,map) {
      return result(client.rpc('ledger_player_map',{p_campaign:campaign,p_sheet:sheet,p_map:map}));
    },
    playerMapGeometry(campaign,sheet,map) {
      return result(client.rpc('ledger_player_map_geometry',{p_campaign:campaign,p_sheet:sheet,p_map:map}));
    },
    playerFloorView(campaign,sheet,map) {
      return result(client.rpc('ledger_player_floor_view',{p_campaign:campaign,p_sheet:sheet,p_map:map}));
    },
    readFog(campaign,floor,member) {
      return result(client.rpc('ledger_dm_fog',{p_campaign:campaign,p_floor:floor,p_owner:member.user_id,p_sheet:member.character_id}));
    },
    editFog(campaign,floor,member,revision,id,action,rect) {
      return result(client.rpc('ledger_edit_fog',{p_campaign:campaign,p_floor:floor,p_owner:member.user_id,p_sheet:member.character_id,
        p_revision:revision,p_command:id,p_action:action,p_x:rect.x,p_y:rect.y,p_width:rect.width,p_height:rect.height}));
    },
    mapGeometryShares(campaign,floor) {
      return result(client.rpc('ledger_map_geometry_shares',{p_campaign:campaign,p_floor:floor}));
    },
    setMapGeometryShare(campaign,floor,sourceKind,source,sourceRevision,previous,command,shared) {
      return result(client.rpc('ledger_set_map_geometry_share',{p_campaign:campaign,p_floor:floor,p_source_kind:sourceKind,
        p_source:source,p_source_revision:sourceRevision,p_previous:previous,p_command:command,p_shared:shared}));
    },
    mapActors(campaign,floor,encounter=null) {
      return result(client.rpc('ledger_map_actors',{p_campaign:campaign,p_floor:floor,p_encounter:encounter}));
    },
    saveMapActor(campaign,floor,encounter,id,revision,commandId,value) {
      return result(client.rpc('ledger_set_map_actor',{p_campaign:campaign,p_floor:floor,p_encounter:encounter,
        p_actor:id,p_revision:revision,p_command:commandId,p_value:value}));
    },
    traversePassage(campaign,floor,actor,passage,revision,command) {
      return result(client.rpc('ledger_traverse_map_passage',{p_campaign:campaign,p_floor:floor,
        p_actor:actor,p_passage:passage,p_revision:revision,p_command:command}));
    },
    actorSight(campaign,floor,actor) {
      return result(client.rpc('ledger_actor_sight',{p_campaign:campaign,p_floor:floor,p_actor:actor}));
    },
    actorLight(campaign,floor,actor) {
      return result(client.rpc('ledger_actor_light',{p_campaign:campaign,p_floor:floor,p_actor:actor}));
    },
    setActorLight(campaign,floor,actor,command,settings) {
      return result(client.rpc('ledger_set_actor_light',{p_campaign:campaign,p_floor:floor,p_actor:actor,
        p_command:command,p_revision:settings.revision,p_enabled:settings.enabled,p_bright:settings.bright,p_outer:settings.outer}));
    },
    saveActorSight(campaign,floor,actor,command,settings) {
      return result(client.rpc('ledger_set_actor_sight',{p_campaign:campaign,p_floor:floor,p_actor:actor,
        p_command:command,p_revision:settings.revision,p_name:settings.name,p_light:settings.light,
        p_sight:settings.sight,p_darkvision:settings.darkvision}));
    },
    manageMap(campaign,operation,scene,floor,revision,value={}) {
      if(operation==='edit_floor'&&value.ambient!==undefined)
        return result(client.rpc('ledger_edit_lit_floor',{p_campaign:campaign,p_scene:scene,p_floor:floor,p_revision:revision,p_value:value}));
      return result(client.rpc('ledger_manage_map',{p_campaign:campaign,p_operation:operation,p_scene:scene,
        p_floor:floor,p_revision:revision,p_value:value}));
    },
    loadMapImage(path) { return result(mapImages().download(path)); },
    async saveMapImage(campaign,floor,{hash,blob,scale,revision,commandId}) {
      if((hash!==null&&(typeof hash!=='string'||!/^[0-9a-f]{64}$/.test(hash)))||(hash===null&&blob))
        throw Error('Invalid map image fingerprint.');
      if(blob)await uploadMapImage(campaign,hash,blob);
      await result(client.rpc('ledger_set_map_image',{
        p_campaign:campaign,p_floor:floor,p_hash:hash,p_scale:hash===null?null:scale??null,p_revision:revision,p_command:commandId,
      }));
      if(blob||hash===null)await cleanupMapImages();
    },
    prepareMap(campaign,operation,id,parent,value) {
      return result(client.rpc('ledger_prepare_map',{p_campaign:campaign,p_operation:operation,p_id:id,p_parent:parent,p_value:value}));
    },
    endedEncounters(id) { return result(client.rpc('ledger_ended_encounters',{p_campaign:id})); },
    downloadEncounter(id,encounter) { return result(client.rpc('ledger_download_encounter',{p_campaign:id,p_encounter:encounter})); },
    adjustEffect(campaign,member,effect,seconds) {
      return result(client.rpc('ledger_adjust_effect',{p_campaign:campaign,p_owner:member.user_id,p_sheet:member.character_id,p_key:effect.timerInstance||effect.id,p_before:effect.remainingSeconds??null,p_seconds:seconds}));
    },
    advanceTurn(campaign,encounter,serial) { return result(client.rpc('ledger_advance_turn',{p_campaign:campaign,p_encounter:encounter,p_serial:serial})); },
    playerEncounter(campaign,character) {
      return result(client.rpc('ledger_player_combat_state',{p_campaign:campaign,p_character:character}));
    },
    encounter(id) {
      if(!encounterReads.has(id)){
        const read=result(client.rpc('ledger_combat_state',{p_campaign:id})).finally(()=>encounterReads.delete(id));
        encounterReads.set(id,read);
      }
      return encounterReads.get(id);
    },
    combat(id,encounter,action,payload={}) {
      return result(client.rpc('ledger_combat_command',{p_campaign:id,p_encounter:encounter,p_action:action,p_payload:payload}));
    },
    subscribe(id,refresh,viewDocument=globalThis.document) {
      let entry=channels.get(id);
      if(entry){
        entry.listeners.set(refresh,viewDocument);
      }else{
        const listeners=new Map([[refresh,viewDocument]]);
        const channel=client.channel('dm-campaign-'+id+'-'+crypto.randomUUID());
        entry={listeners,channel};
        channels.set(id,entry);
        let lastRevision,reading=false;
        function notify(){for(const watcher of listeners.keys())watcher();}
        function observe(revision){
          if(lastRevision===revision)return;
          lastRevision=revision;notify();
        }
        // A connected socket can miss a change. Compare one small revision for all
        // views, then fetch their content only when the campaign actually changes.
        async function checkRevision(){
          if(reading||![...listeners.values()].some(view=>!view?.hidden))return;
          reading=true;
          const before=lastRevision;
          try{
            const row=await result(campaigns().select('revision').eq('id',id).maybeSingle());
            if(lastRevision===before)observe(row?.revision??null);
          }catch{notify();}finally{reading=false;}
        }
        entry.timer=setInterval(checkRevision,10000);
        channel.on('postgres_changes',{event:'UPDATE',schema:'public',table:'ledger_campaigns',filter:'id=eq.'+id},event=>{
          if(event.new?.revision!=null)observe(event.new.revision);else notify();
        }).subscribe(state=>{if(state==='SUBSCRIBED')notify();});
      }
      return ()=>{
        entry.listeners.delete(refresh);
        if(!entry.listeners.size&&channels.get(id)===entry){
          channels.delete(id);clearInterval(entry.timer);void client.removeChannel(entry.channel);
        }
      };
    },
  };
}

// Coalesce notifications during a fetch. Ignore any result that arrives after leaving the view.
export function watchRoster(api,id,onRows,onError,read=api.roster,{refreshOnTurn=false,viewDocument=document}={}) {
  let stopped=false,running=false,again=false;
  async function refresh() {
    if(stopped)return;
    if(running){again=true;return;}
    running=true;
    do {
      again=false;
      try{const rows=await read(id);if(!stopped)onRows(rows);}
      catch(e){if(!stopped)onError(e.message);}
    }while(again&&!stopped);
    running=false;
  }
  const viewWindow=viewDocument.defaultView||window;
  const focus=()=>{if(!viewDocument.hidden)void refresh();};
  const interval=id?null:setInterval(focus,10000);
  const unsubscribe=id?api.subscribe(id,focus,viewDocument):()=>{};
  if(refreshOnTurn)window.addEventListener('ledger-turn-advanced',focus);
  viewWindow.addEventListener('focus',focus);
  viewDocument.addEventListener('visibilitychange',focus);
  void refresh();
  return ()=>{stopped=true;clearInterval(interval);window.removeEventListener('ledger-turn-advanced',focus);viewWindow.removeEventListener('focus',focus);viewDocument.removeEventListener('visibilitychange',focus);unsubscribe();};
}

