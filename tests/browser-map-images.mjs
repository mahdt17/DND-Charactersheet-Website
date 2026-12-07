import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';

export async function checkBackdrop(page) {
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('canvas[aria-label="Floor drawing"]');
    if(!canvas)return false;
    const ctx=canvas.getContext('2d');
    const [r,g,b,a]=ctx.getImageData(37*4,23*4,1,1).data;
    return a===255&&r>180&&g>60&&g<155&&b<85&&ctx.getImageData(53*4,33*4,1,1).data[3]===0;
  });
}

export async function importFloorImage(page,maps,client,campaign) {
  const floor=await maps.getByRole('combobox',{name:'Floor',exact:true}).inputValue();
  const tool=maps.getByLabel('Map tool');
  await tool.selectOption('image');
  const png=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=100;canvas.height=60;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#e66b23';ctx.fillRect(0,0,100,60);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const writes=[];
  const record=request=>{
    if(request.method()==='POST'&&(/\/rpc\/ledger_(?:set|reserve)_map_image/.test(request.url())||
        request.url().includes('/storage/v1/object/ledger-map-images/')))writes.push(request.url());
  };
  page.on('request',record);
  try {
    await maps.getByLabel('Import map image').setInputFiles({
      name:'Cellar.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
    });
    async function calibrate(){
      await maps.getByLabel('Calibrate image').check();
      for(const [label,value] of [['Point A X (px)',0],['Point A Y (px)',0],['Point B X (px)',40],['Point B Y (px)',30],['Known distance (ft)',25]])
        await maps.getByLabel(label,{exact:true}).fill(String(value));
    }
    await calibrate();
    assert.equal(await maps.getByLabel('Map image scale').innerText(),'0.5 ft/px');
    assert.deepEqual(writes,[]);
    await maps.getByRole('button',{name:'Save map image'}).click();
    await checkBackdrop(page);
    assert.equal(writes.filter(url=>url.includes('/storage/')).length,1);
    const {data,error}=await client.rpc('ledger_map_floor',{p_campaign:campaign,p_floor:floor});
    assert.ifError(error);
    assert.equal(data.image.scale,0.5);
    const download=await client.storage.from('ledger-map-images').download(data.image.path);
    assert.ifError(download.error);
    assert.equal(download.data.type,'image/webp');
    assert(download.data.size<=2*1024*1024);
    const hash=createHash('sha256').update(Buffer.from(await download.data.arrayBuffer())).digest('hex');
    assert(data.image.path.endsWith('/'+hash+'.webp'));
    await calibrate();
    const otherSession=await client.rpc('ledger_set_map_image',{
      p_campaign:campaign,p_floor:floor,p_hash:hash,p_scale:null,p_revision:data.image.revision,p_command:randomUUID()
    });
    assert.ifError(otherSession.error);
    const save=maps.getByRole('button',{name:'Save map image'});
    await save.click();
    const conflict=maps.getByRole('region',{name:'Map image conflict'});
    await conflict.waitFor();
    assert(await save.isDisabled());
    assert.equal(await maps.getByLabel('Known distance (ft)').inputValue(),'25');
    // The peer cleared the scale, so its saved backdrop now fits the floor.
    await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Floor drawing"]')
      .getContext('2d').getImageData(92*4,52*4,1,1).data[0]>180);
    await conflict.getByRole('button',{name:'Reapply my changes'}).click();
    await save.click();
    await checkBackdrop(page);
    const restored=await client.rpc('ledger_map_floor',{p_campaign:campaign,p_floor:floor});
    assert.ifError(restored.error);
    assert.equal(restored.data.image.scale,0.5);
    assert.equal(restored.data.image.revision,data.image.revision+2);
    assert.equal(writes.filter(url=>url.includes('/storage/')).length,1);
    await tool.selectOption('room');
    return data.image.path;
  } finally {page.off('request',record);}
}

export async function checkPrivateImage(client,path) {
  const {data,error}=await client.storage.from('ledger-map-images').download(path);
  assert(error&&data===null,'DM preparation image must be private');
}
