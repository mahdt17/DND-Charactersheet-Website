import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fitImageScale,calibrationScale,imageDraftStatus,previewPixel,rasterHeader,prepareMapImage,maxMapImageBytes} from '../src/lib/mapImage.mjs';

function png(width,height){
  const bytes=Buffer.alloc(33);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
  bytes.writeUInt32BE(13,8);bytes.write('IHDR',12);
  bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);
  return bytes;
}

test('the default fit preserves aspect ratio inside the 200 by 150 foot floor',()=>{
  assert.equal(fitImageScale(400,200),.5);
  assert.equal(fitImageScale(100,600),.25);
});

test('drafts only clear for their confirmed command on the expected revision',()=>{
  const other={revision:4,path:'replacement.webp',commandId:'other'};
  assert.equal(imageDraftStatus(null,other),'idle');
  assert.equal(imageDraftStatus(4,other,'mine'),'current');
  assert.equal(imageDraftStatus(5,other,'mine'),'stale');
  assert.equal(imageDraftStatus(3,other,'mine'),'conflict');
  assert.equal(imageDraftStatus(3,{...other,path:null},undefined),'conflict');
  assert.equal(imageDraftStatus(3,{...other,commandId:'mine'},'mine'),'confirmed');
  assert.equal(imageDraftStatus(2,{...other,commandId:'mine'},'mine'),'conflict');
  // Reapply rebases the retained draft. Its next save gets a fresh command.
  assert.equal(imageDraftStatus(other.revision,other,undefined),'current');
  assert.equal(imageDraftStatus(other.revision,{revision:5,commandId:'reapplied'},'reapplied'),'confirmed');
});

test('calibration uses the Euclidean distance in stored pixels',()=>{
  const a={x:20,y:30},b={x:50,y:70};
  assert.equal(calibrationScale(a,b,5,100,100),.1);
  assert.equal(calibrationScale(b,a,5,100,100),.1);
  for(const invalid of [a,{x:'',y:70},{x:20,y:101},{x:-1,y:0},{x:1.2,y:7}])
    assert.equal(calibrationScale(a,invalid,5,100,100),null);
  for(const feet of ['',0,-1,Infinity,50001])
    assert.equal(calibrationScale(a,b,feet,100,100),null);
  assert.equal(calibrationScale(a,b,50000,100,100),1000);
});

test('a responsive preview maps pointer positions to the same stored pixel coordinates',()=>{
  assert.deepEqual(previewPixel(90,65,{left:40,top:40,width:200,height:100},800,400),{x:200,y:100});
  assert.deepEqual(previewPixel(100,50,{left:0,top:0,width:400,height:200},800,400),{x:200,y:100});
  assert.deepEqual(previewPixel(-1,201,{left:0,top:0,width:400,height:200},800,400),{x:0,y:400});
});

test('raster signatures supply dimensions for PNG, JPEG and all WebP encodings',()=>{
  assert.deepEqual(rasterHeader(png(420,360)),{type:'image/png',width:420,height:360});
  const jpeg=Buffer.from([255,216,255,224,0,4,0,0,255,194,0,8,8,1,104,1,164,1]);
  assert.deepEqual(rasterHeader(jpeg),{type:'image/jpeg',width:420,height:360});
  assert.equal(rasterHeader(jpeg.subarray(0,15)),null);
  for(const encoding of ['VP8 ','VP8L','VP8X']){
    const webp=Buffer.alloc(40);
    webp.write('RIFF',0);webp.write('WEBP',8);webp.write(encoding,12);
    if(encoding==='VP8 '){
      Buffer.from([157,1,42]).copy(webp,23);webp.writeUInt16LE(420,26);webp.writeUInt16LE(360,28);
    }else if(encoding==='VP8L'){
      webp[20]=47;webp.writeUInt32LE((359<<14)|419,21);
    }else{webp.writeUIntLE(419,24,3);webp.writeUIntLE(359,27,3);}
    assert.deepEqual(rasterHeader(webp),{type:'image/webp',width:420,height:360});
  }
});

test('invalid imports fail before bitmap allocation',async()=>{
  await assert.rejects(prepareMapImage(new Blob(['<svg/>'],{type:'image/png'})),/PNG, JPEG, or WebP/);
  await assert.rejects(prepareMapImage(new Blob([png(10,20)],{type:'image/svg+xml'})),/PNG, JPEG, or WebP/);
  await assert.rejects(prepareMapImage(new Blob([png(16384,16384)],{type:'image/png'})),/40 megapixels/);
  await assert.rejects(prepareMapImage({size:17*1024*1024}),/16 MiB/);
});

test('import re-encodes and downsizes until within the byte budget, then hashes the stored bytes',async()=>{
  const originalBitmap=globalThis.createImageBitmap,originalDocument=globalThis.document;
  const draws=[],output=new Blob(['normalized webp'],{type:'image/webp'});
  let closed=false;
  const canvas={
    getContext:()=>({drawImage:(bitmap,x,y,w,h)=>draws.push([w,h])}),
    toBlob:resolve=>resolve(draws.length===1?new Blob([new Uint8Array(maxMapImageBytes+1)],{type:'image/webp'}):output)
  };
  try{
    globalThis.document={createElement:()=>canvas};
    globalThis.createImageBitmap=async()=>({width:4096,height:1024,close:()=>{closed=true;}});
    const result=await prepareMapImage(new Blob([png(4096,1024)],{type:'image/png'}));
    assert.deepEqual(draws,[[2048,512],[1536,384]]);
    assert.equal(result.width,1536);assert.equal(result.height,384);
    assert.equal(result.blob,output);assert(closed);
    assert.equal(result.hash,createHash('sha256').update('normalized webp').digest('hex'));
  }finally{
    if(originalBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=originalBitmap;
    if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;
  }
});
