// Keep the catalog and detail reads tied to the same character and public map ID.
export async function readPlayerMap(api,campaignId,characterId,requestedId){
  const catalog=await api.playerMaps(campaignId,characterId);
  const selected=catalog.find(map=>map.id===requestedId)||catalog[0];
  if(!selected)return {catalog:[],floor:null};
  const floor=await api.playerMap(campaignId,characterId,selected.id);
  if(floor?.id!==selected.id){
    // A DM can unpublish the floor between the two reads.
    return {catalog:catalog.filter(map=>map.id!==selected.id),floor:null};
  }
  return {catalog,floor};
}
