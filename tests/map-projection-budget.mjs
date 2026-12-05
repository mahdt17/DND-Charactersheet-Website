// Run against the migrated local Supabase used by the shared-campaign workflow:
// VITE_SUPABASE_URL="$API_URL" VITE_SUPABASE_PUBLISHABLE_KEY="$ANON_KEY" node tests/map-projection-budget.mjs
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {gzipSync} from 'node:zlib';

const base=new URL(process.env.VITE_SUPABASE_URL);
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname) && ['http:','https:'].includes(base.protocol),
  'The projection budget fixture requires a loopback Supabase URL');
const apiKey=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert(apiKey,'Set VITE_SUPABASE_PUBLISHABLE_KEY to the local publishable/anon key');
const budget=250*1024;
const fixtureId=randomUUID(), floor=randomUUID();
const sketchCount=80, pointCount=128, roomCount=40, doorCount=40, featureCount=40;
const kinds=['terrain','obstacle','object','note'];
let session, campaign;

async function request(path,method,body,headers={}) {
  const response=await fetch(new URL(path,base.origin),{
    method,redirect:'error',
    headers:{apikey:apiKey,'Content-Type':'application/json',...(session && {Authorization:'Bearer '+session.access_token}),...headers},
    body:body===undefined?undefined:JSON.stringify(body)
  });
  if(!response.ok) throw Error(method+' '+path+' returned '+response.status+': '+await response.text());
  return response;
}

function prepare(operation,id,parent,value) {
  return request('/rest/v1/rpc/ledger_prepare_map','POST',{
    p_campaign:campaign,p_operation:operation,p_id:id,p_parent:parent,p_value:value
  });
}

// A seeded walk yields different geometry per stroke while keeping neighboring vertices near each other.
let seed=0x5724c91f;
function integer(limit) {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor((seed/2**32)*limit);
}

function stroke() {
  let x=integer(201),y=integer(151);
  const points=[[x,y]];
  while(points.length<pointCount) {
    const nextX=Math.max(0,Math.min(200,x+integer(19)-9));
    const nextY=Math.max(0,Math.min(150,y+integer(19)-9));
    if(nextX===x && nextY===y) continue;
    x=nextX;y=nextY;
    points.push([x,y]);
  }
  return points;
}

function bounds() {
  const width=5+integer(26),depth=5+integer(21);
  return {x:integer(201-width),y:integer(151-depth),width,depth};
}

try {
  // The local CLI's default email/password signup returns a confirmed session without a mail service.
  session=await (await request('/auth/v1/signup','POST',{
    email:'projection-'+fixtureId+'@example.com',password:'Local-budget-'+randomUUID()
  })).json();
  assert(session.access_token && session.user?.id,'Local email/password signup must return a DM session');
  const created=await request('/rest/v1/ledger_campaigns?select=id','POST',
    {name:'DM floor projection budget'},{Prefer:'return=representation'});
  [{id:campaign}]=await created.json();
  assert(campaign,'Campaign creation must return its generated ID');
  await prepare('scene',floor,null,{name:'Flooded archive'});

  // The RPC serializes writes on the campaign. Send one at a time so cleanup cannot race pending writes.
  for(let i=0;i<sketchCount;i++) await prepare('sketch',randomUUID(),floor,{kind:'freehand',points:stroke()});
  for(let i=0;i<roomCount;i++) await prepare('room',randomUUID(),floor,bounds());
  for(let i=0;i<doorCount;i++) {
    const {x,y,width,depth}=bounds();
    await prepare('barrier',randomUUID(),floor,{kind:'door',x1:x,y1:y,x2:i%2?x:x+width,y2:i%2?y+depth:y});
  }
  for(let i=0;i<featureCount;i++) {
    const area=bounds(),kind=kinds[i%kinds.length];
    const name=['Loose scree','Collapsed column','Survey lantern','Hidden drain'][i%kinds.length];
    await prepare('floor_feature',randomUUID(),floor,{
      kind,label:name+' near survey marker '+(i+1)+' at '+area.x+', '+area.y,
      ...area,visible:true,revision:-1,commandId:randomUUID()
    });
  }

  // Measure the complete PostgREST body, including its serialization and every projected field.
  const response=await request('/rest/v1/rpc/ledger_map_floor','POST',{p_campaign:campaign,p_floor:floor});
  const bytes=Buffer.from(await response.arrayBuffer());
  const projection=JSON.parse(bytes.toString('utf8'));
  assert.equal(projection.id,floor);
  assert.equal(projection.sketches.length,sketchCount);
  assert(projection.sketches.every(sketch=>sketch.visible && sketch.kind==='freehand' && sketch.points.length===pointCount));
  assert.equal(projection.rooms.length,roomCount);
  assert.equal(projection.barriers.length,doorCount);
  assert(projection.barriers.every(barrier=>barrier.kind==='door'));
  assert.equal(projection.features.length,featureCount);
  for(const kind of kinds) assert.equal(projection.features.filter(feature=>feature.visible && feature.kind===kind).length,featureCount/4);
  const compressed=gzipSync(bytes,{level:6}).byteLength;
  console.log('DM ledger_map_floor: '+bytes.byteLength+' UTF-8 bytes, '+compressed+' gzip bytes (budget '+budget+' bytes)');
  assert(compressed<=budget,'Representative DM floor exceeds the 250 KiB gzip budget');
} finally {
  if(campaign) {
    await request('/rest/v1/ledger_campaigns?id=eq.'+campaign+'&dm_id=eq.'+session.user.id,'DELETE');
  }
}
