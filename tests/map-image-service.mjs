import assert from 'node:assert/strict';
import test from 'node:test';
import {campaignService} from '../src/lib/sharedCampaigns.js';

const hash='c'.repeat(64),path='campaign/generation/'+hash+'.webp';
const blob=new Blob(['compressed fixture'],{type:'image/webp'});
const command={hash,blob,scale:0.5,revision:2,commandId:'command-id'};
const claim='ledger_claim_map_image_cleanup',finish='ledger_finish_map_image_cleanup';
const reserve='ledger_reserve_map_image',bind='ledger_set_map_image';
const ok=data=>({data,error:null}),fail=message=>({data:null,error:{message}});

function fixture(handlers={}) {
  const calls=[];
  const defaults={
    [claim]:()=>ok([]),[finish]:()=>ok(null),[reserve]:()=>ok({path,exists:false}),[bind]:()=>ok(null),
    upload:()=>ok({path}),download:()=>ok(blob),remove:()=>ok([]),
  };
  function call(name,...args) {
    calls.push({name,args});
    return (handlers[name]||defaults[name])(...args);
  }
  const client={
    rpc:(name,args)=>call(name,args),
    storage:{from(bucket){
      assert.equal(bucket,'ledger-map-images');
      return {
        upload:(...args)=>call('upload',...args),download:(...args)=>call('download',...args),
        remove:(...args)=>call('remove',...args),
      };
    }},
    from(name){assert.equal(name,'ledger_campaigns');return {
      delete(){return this;},eq(){return this;},select(){return this;},single(){return call('deleteCampaign');},
    };},
  };
  return {api:campaignService(client,'dm'),calls,names:()=>calls.map(call=>call.name)};
}

test('upload uses the reserved generation, then binds by hash and revision',async()=>{
  const {api,calls,names}=fixture();
  await api.saveMapImage('campaign','floor',command);
  assert.deepEqual(names(),[claim,reserve,'upload',bind,claim]);
  assert.deepEqual(calls[1].args,[{p_campaign:'campaign',p_hash:hash}]);
  assert.deepEqual(calls[2].args,[path,blob,{contentType:'image/webp',upsert:false}]);
  assert.deepEqual(calls[3].args,[{p_campaign:'campaign',p_floor:'floor',p_hash:hash,p_scale:0.5,p_revision:2,p_command:'command-id'}]);
  assert.equal(await api.loadMapImage(path),blob);
  assert.deepEqual(calls.at(-1).args,[path]);
});

test('retry after losing the bind response reuses the existing bytes and command',async()=>{
  let stored=false,attempts=0;
  const {api,calls,names}=fixture({
    [reserve]:()=>ok({path,exists:stored}),upload:()=>{stored=true;return ok({path});},
    [bind]:()=>++attempts===1?fail('Lost response'):ok(null),
  });
  await assert.rejects(api.saveMapImage('campaign','floor',command),/Lost response/);
  await api.saveMapImage('campaign','floor',command);
  assert.equal(names().filter(name=>name==='upload').length,1);
  const commands=calls.filter(call=>call.name===bind);
  assert.deepEqual(commands[0].args,commands[1].args);
});

test('upload error is recoverable only when Storage confirms the same reserved object',async()=>{
  for(const [confirmation,recovered] of [
    [{path,exists:true},true],[{path:'another-generation',exists:true},false],[{path,exists:false},false],
  ]){
    let reads=0;
    const {api,names}=fixture({
      [reserve]:()=>ok(++reads===1?{path,exists:false}:confirmation),upload:()=>fail('Upload failed'),
    });
    const save=api.saveMapImage('campaign','floor',command);
    if(recovered)await save;
    else await assert.rejects(save,/Upload failed/);
    assert.equal(names().includes(bind),recovered);
  }
});

test('recalibration only writes metadata and removal sends an explicit null',async()=>{
  const {api,calls,names}=fixture();
  await api.saveMapImage('campaign','floor',{...command,blob:undefined});
  await api.saveMapImage('campaign','floor',{...command,hash:null,blob:undefined});
  assert.deepEqual(names(),[bind,bind,claim]);
  assert.equal(calls[1].args[0].p_hash,null);
  assert.equal(calls[1].args[0].p_scale,null);
});

test('invalid encodings, oversized blobs and missing fingerprints never upload',async()=>{
  const {api,calls}=fixture();
  for(const bad of [
    {blob:new Blob(['raw'],{type:'image/png'})},
    {blob:new Blob([new Uint8Array(2*1024*1024+1)],{type:'image/webp'})},
    {hash:null},{hash:undefined},
  ])await assert.rejects(api.saveMapImage('campaign','floor',{...command,...bad}));
  assert.deepEqual(calls,[]);
});

test('campaign deletion drains full pages through Storage before finishing claims',async()=>{
  const first=Array.from({length:100},(_,n)=>'old/path-'+n),last=['old/last'];
  const pages=[first,last];
  const {api,calls,names}=fixture({deleteCampaign:()=>ok({id:'campaign'}),[claim]:()=>ok(pages.shift())});
  assert.deepEqual(await api.removeCampaign('campaign'),{id:'campaign'});
  assert.deepEqual(names(),['deleteCampaign',claim,'remove',finish,claim,'remove',finish]);
  assert.deepEqual(calls[2].args,[first]);
  assert.deepEqual(calls[3].args,[{p_paths:first}]);
  assert.deepEqual(calls[5].args,[last]);
  assert.deepEqual(calls[6].args,[{p_paths:last}]);
});

test('failed cleanup preserves committed writes and leaves claims for a later retry',async()=>{
  const {api,names}=fixture({
    [claim]:()=>ok([path]),remove:()=>fail('offline'),deleteCampaign:()=>ok({id:'campaign'}),
  });
  await api.saveMapImage('campaign','floor',{...command,hash:null,blob:undefined,scale:null});
  assert.deepEqual(await api.removeCampaign('campaign'),{id:'campaign'});
  assert.deepEqual(names(),[bind,claim,'remove','deleteCampaign',claim,'remove']);
});

test('a repeated full claim cannot trap the triggering edit in an endless cleanup loop',async()=>{
  const paths=Array.from({length:100},(_,n)=>'old/path-'+n);
  const {api,names}=fixture({[claim]:()=>ok(paths),deleteCampaign:()=>ok({id:'campaign'})});
  assert.deepEqual(await api.removeCampaign('campaign'),{id:'campaign'});
  assert.deepEqual(names(),['deleteCampaign',claim,'remove',finish,claim]);
});

test('old backend supports catalog and campaign deletion, floor refresh never scans storage',async()=>{
  const {api,names}=fixture({
    [claim]:()=>fail('RPC missing'),ledger_map_catalog:()=>ok([]),ledger_map_floor:()=>ok({rooms:[]}),
    deleteCampaign:()=>ok({id:'campaign'}),
  });
  assert.deepEqual(await api.mapCatalog('campaign'),[]);
  assert.deepEqual(await api.removeCampaign('campaign'),{id:'campaign'});
  assert.deepEqual(await api.mapFloor('campaign','floor'),{rooms:[]});
  assert.deepEqual(names(),[claim,'ledger_map_catalog','deleteCampaign',claim,'ledger_map_floor']);
});
