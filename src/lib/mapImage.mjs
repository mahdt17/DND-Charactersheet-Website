import {floorWidth,floorDepth} from './mapDrawing.mjs';

export const maxMapImageBytes=2*1024*1024;
const maxSourceBytes=16*1024*1024;
const maxSourcePixels=40_000_000;
const maxEdge=2048;

export function fitImageScale(width,height){
  return Math.min(floorWidth/width,floorDepth/height);
}

export function imageDraftStatus(baseRevision,image,commandId){
  if(baseRevision===null)return 'idle';
  const revision=image?.revision??0;
  if(revision<baseRevision)return 'stale';
  if(revision===baseRevision)return 'current';
  return revision===baseRevision+1&&commandId&&image.commandId===commandId?'confirmed':'conflict';
}

export function calibrationScale(a,b,feet,width,height){
  const inBounds=({x,y})=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<=width&&y<=height;
  if(!inBounds(a)||!inBounds(b)||!Number.isFinite(feet)||feet<=0)return null;
  const pixels=Math.hypot(b.x-a.x,b.y-a.y);
  const scale=feet/pixels;
  return scale>0&&scale<=1000?scale:null;
}

export function previewPixel(clientX,clientY,bounds,width,height){
  const pixel=(value,start,length,limit)=>Math.min(limit,Math.max(0,Math.round((value-start)*limit/length)));
  return {x:pixel(clientX,bounds.left,bounds.width,width),y:pixel(clientY,bounds.top,bounds.height,height)};
}

// Read the encoded dimensions before allocating a decoded bitmap or canvas.
export function rasterHeader(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const tag=(offset,length)=>String.fromCharCode(...bytes.subarray(offset,offset+length));
  if(bytes.length>=24&&bytes[0]===137&&tag(1,7)==='PNG\r\n\x1a\n'&&tag(12,4)==='IHDR')
    return {type:'image/png',width:view.getUint32(16),height:view.getUint32(20)};
  if(bytes.length>=30&&tag(0,4)==='RIFF'&&tag(8,4)==='WEBP'){
    const kind=tag(12,4);
    if(kind==='VP8X'){
      const size=i=>1+bytes[i]+(bytes[i+1]<<8)+(bytes[i+2]<<16);
      return {type:'image/webp',width:size(24),height:size(27)};
    }
    if(kind==='VP8L'&&bytes[20]===47){
      const packed=view.getUint32(21,true);
      return {type:'image/webp',width:(packed&16383)+1,height:((packed>>>14)&16383)+1};
    }
    if(kind==='VP8 '&&bytes[23]===157&&bytes[24]===1&&bytes[25]===42)
      return {type:'image/webp',width:view.getUint16(26,true)&16383,height:view.getUint16(28,true)&16383};
  }
  if(bytes[0]===255&&bytes[1]===216){
    let i=2;
    while(i+4<bytes.length&&bytes[i]===255){
      while(bytes[i]===255)i++;
      const marker=bytes[i++];
      if(i+2>bytes.length||marker===218||marker===217)break;
      if(marker===1||(marker>=208&&marker<=215))continue;
      const length=view.getUint16(i);
      if(length<2||i+length>bytes.length)break;
      if(length>=8&&marker>=192&&marker<=207&&![196,200,204].includes(marker))
        return {type:'image/jpeg',width:view.getUint16(i+5),height:view.getUint16(i+3)};
      i+=length;
    }
  }
  return null;
}

export async function prepareMapImage(file){
  if(!file.size||file.size>maxSourceBytes)throw Error('Choose an image up to 16 MiB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const header=rasterHeader(bytes);
  if(!header||(file.type&&file.type!==header.type))throw Error('Choose a PNG, JPEG, or WebP image.');
  if(!header.width||!header.height||header.width*header.height>maxSourcePixels)
    throw Error('Choose an image with 40 megapixels or fewer.');
  let bitmap;
  try{bitmap=await createImageBitmap(new Blob([bytes],{type:header.type}));}
  catch{throw Error('This image could not be decoded. Choose another image.');}
  try{
    const ratio=Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
    canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Image conversion is unavailable in this browser.');
    ctx.imageSmoothingQuality='high';
    while(true){
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.86));
      if(blob?.type!=='image/webp')throw Error('This browser could not convert the image to WebP.');
      if(blob.size<=maxMapImageBytes){
        const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
        const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
        return {blob,hash,width:canvas.width,height:canvas.height};
      }
      if(canvas.width===1&&canvas.height===1)throw Error('The converted image exceeds 2 MiB.');
      canvas.width=Math.max(1,Math.floor(canvas.width*.75));
      canvas.height=Math.max(1,Math.floor(canvas.height*.75));
      ctx.imageSmoothingQuality='high';
    }
  }finally{bitmap.close();}
}
