import {PDFDocument,StandardFonts,TextAlignment,rgb} from 'pdf-lib';
import {sheetData} from './characterPdfData.js';

const clean=value=>String(value??'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/[\x00-\x09\x0b-\x1f]/g,'').trim();
const rect=field=>field.acroField.getWidgets()[0].getRectangle();
const title=key=>({'other-profs':'Proficiencies and languages',hd:'Hit dice','additional-features':'Additional features and traits'}[key]||key).replace(/-/g,' ').replace(/^./,c=>c.toUpperCase());

// Bound unbroken words as well as ordinary prose. Respect intentional blank lines.
function wrap(value,width,measure){
  const out=[];
  for(const line of value.split('\n')){
    let current='';
    for(const word of line.split(/\s+/)){
      if(!word)continue;
      if(current&&measure(current+' '+word)>width){out.push(current);current='';}
      if(measure(word)>width){
        for(const ch of word){
          if(current&&measure(current+ch)>width){out.push(current);current='';}
          current+=ch;
        }
      }else current+=(current?' ':'')+word;
    }
    out.push(current);
  }
  return out;
}

// WinAnsi cannot represent every character name. Keep the original Unicode /V
// and use the browser's font fallback only for the affected widget appearance.
function metrics(font){
  const supported=new Set(font.getCharacterSet());
  const native=s=>Array.from(s).every(ch=>ch==='\n'||supported.has(ch.codePointAt(0)));
  let canvas,ctx;
  function context(){
    if(!ctx){
      canvas=document.createElement('canvas');
      ctx=canvas.getContext('2d');
      ctx.font='100px Arial, sans-serif';
    }
    return ctx;
  }
  function measure(s,size){
    return native(s)?font.widthOfTextAtSize(s,size):context().measureText(s).width*size/100;
  }
  async function write(pdf,field,rows,size){
    const value=rows.join('\n');
    field.setFontSize(size);
    field.setText(value);
    if(native(value))return;
    const {width,height}=rect(field),scale=3;
    const c=context();
    canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
    c.scale(scale,scale);c.font=size+'px Arial, sans-serif';c.fillStyle='#161616';
    const center=field.getAlignment()===TextAlignment.Center;
    c.textAlign=center?'center':'left';
    rows.forEach((s,i)=>c.fillText(s,center?width/2:1,field.isMultiline()?size+i*size*1.2:height/2+size*.33,width-2));
    field.setImage(await pdf.embedPng(canvas.toDataURL()));
    c.font='100px Arial, sans-serif';
  }
  return {measure,write};
}

// Keep the original page 3 even for a noncaster. Extra spell sheets share
// only the blank artwork, never the same field names or slot counters.
async function fillSpellSheets(pdf,form,spellSheets,fields,checks){
  const original=pdf.getPage(2);
  const widgets=form.getFields().filter(f=>/^(casting|slots|spent|spell|prepared)-/.test(f.getName()));
  const capacity=Array.from({length:10},(_,level)=>widgets.filter(f=>f.getName().startsWith('spell-'+level+'-')).length);
  let frame,index=0;
  for(const sheet of spellSheets){
    const count=Math.max(1,...sheet.levels.map((rows,level)=>Math.ceil(rows.length/capacity[level])));
    for(let part=0;part<count;part++){
      const prefix=index?'sheet-'+(index+1)+'-':'';
      let page=original;
      if(index){
        page=pdf.addPage([original.getWidth(),original.getHeight()]);
        page.drawPage(frame);
        for(const widget of widgets){
          const name=prefix+widget.getName(),box=widget.getName().startsWith('prepared-');
          const copy=box?form.createCheckBox(name):form.createTextField(name);
          if(!box)copy.setAlignment(widget.getAlignment());
          copy.addToPage(page,{...rect(widget),borderWidth:0,backgroundColor:undefined,borderColor:undefined});
          if(!box)copy.setFontSize(10);
        }
      }else if(count>1||spellSheets.length>1){
        frame=await pdf.embedPage(original);
        await frame.embed();
      }
      const label=sheet.name+(count>1?' ('+(part+1)+'/'+count+')':'');
      fields[prefix+'casting-class']=label;
      fields[prefix+'casting-ability']=sheet.ability;
      fields[prefix+'casting-dc']=sheet.dc;
      fields[prefix+'casting-attack']=sheet.attack;
      const note=part?'Slots on first sheet for this class':sheet.sharedWith?'Shared slots on '+sheet.sharedWith+' sheet':'';
      const caption=form.createTextField(prefix+'spell-caption');
      caption.addToPage(page,{x:32,y:662,width:548,height:14,borderWidth:0,backgroundColor:undefined,borderColor:undefined});
      fields[prefix+'spell-caption']=[fields['character-name'],'R = Ritual    C = Concentration',note].filter(Boolean).join('     /     ');
      sheet.levels.forEach((spells,level)=>{
        if(!part&&sheet.slots[level]){
          fields[prefix+'slots-'+level]=sheet.slots[level];
          fields[prefix+'spent-'+level]=sheet.spent[level];
        }
        const start=part*capacity[level];
        spells.slice(start,start+capacity[level]).forEach((spell,i)=>{
          const suffix=level+'-'+(i+1);
          fields[prefix+'spell-'+suffix]=spell.name;
          if(level)checks[prefix+'prepared-'+suffix]=spell.prepared;
        });
      });
      index++;
    }
  }
}

export async function renderCharacterPdf(bytes,{fields:values,checks:marks,spellSheets}){
  const fields={...values},checks={...marks};
  const pdf=await PDFDocument.load(bytes),form=pdf.getForm();
  const font=form.getDefaultFont(),{measure,write}=metrics(font);
  pdf.setTitle(clean(fields['character-name'])+' - Character sheet');
  await fillSpellSheets(pdf,form,spellSheets,fields,checks);
  const byName=new Map(form.getFields().map(field=>[field.getName(),field]));
  const overflow=[];
  for(const [name,raw] of Object.entries(fields)){
    const field=byName.get(name),{width,height}=rect(field);
    const value=clean(raw);
    if(!value)continue;
    if(field.isMultiline()){
      const size=10,capacity=Math.floor((height-4)/(size*1.2));
      const paragraphs=value.split('\n').map(p=>wrap(p,width-5,s=>measure(s,size)));
      const rows=paragraphs.flat();
      if(rows.length>capacity){
        // Let overflow reflow at full page width, preserving paragraph breaks.
        let skip=capacity-1;
        const remaining=[];
        for(const paragraph of paragraphs){
          if(skip>=paragraph.length){skip-=paragraph.length;continue;}
          remaining.push(paragraph.slice(skip).join(' '));
          skip=0;
        }
        overflow.push([title(name)+' (continued)',remaining.join('\n')]);
        rows.splice(capacity-1,Infinity,'(continued)');
      }
      await write(pdf,field,rows,size);
    }else{
      let line=value.replace(/\n/g,' ');
      const max=Math.min(height-3,name.endsWith('spell-caption')?9:name.startsWith('character-name')?16:height>20?15:11);
      const size=Math.max(7,Math.min(max,(width-4)/measure(line,1)));
      if(measure(line,size)>width-3){
        if(!name.startsWith('weapon-')&&name!=='character-name-2')overflow.push([title(name),line]);
        let prefix='';
        for(const ch of line){
          if(measure(prefix+ch+'…',size)>width-3)break;
          prefix+=ch;
        }
        line=prefix+'…';
      }
      await write(pdf,field,[line],size);
    }
  }
  for(const [name,checked] of Object.entries(checks))if(checked)byName.get(name).check();

  if(!overflow.length)return pdf.save();
  const bounds={x:38,y:40,width:536,height:684};
  const size=11,limit=Math.floor((bounds.height-6)/(size*1.2));
  const pages=[[]];
  for(const [heading,body] of overflow){
    const rows=wrap(clean(body),bounds.width-6,s=>measure(s,size));
    let page=pages.at(-1);
    if(page.length+4>limit){page=[];pages.push(page);}
    if(page.length)page.push('');
    page.push(heading.toUpperCase());
    for(const line of rows){
      if(page.length>=limit){page=[heading.replace(/ \(continued\)$/i,'').toUpperCase()+' (CONTINUED)'];pages.push(page);}
      page.push(line);
    }
  }
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const total=pdf.getPageCount()+pages.length;
  for(const rows of pages){
    const page=pdf.addPage([612,792]),n=pdf.getPageCount();
    page.drawRectangle({x:24,y:24,width:564,height:744,borderWidth:1.5,borderColor:rgb(.2,.18,.16)});
    const field=form.createTextField('details-'+n);
    field.enableMultiline();
    field.addToPage(page,{...bounds,borderWidth:0,backgroundColor:undefined,borderColor:undefined});
    const header=form.createTextField('page-name-'+n);
    header.addToPage(page,{x:38,y:736,width:430,height:23,borderWidth:0,backgroundColor:undefined,borderColor:undefined});
    await write(pdf,header,[byName.get('character-name').getText()||'Character sheet'],14);
    page.drawText('PAGE '+n+' OF '+total,{x:490,y:744,font:bold,size:9});
    page.drawLine({start:{x:38,y:730},end:{x:574,y:730},thickness:.65});
    await write(pdf,field,rows,size);
  }
  return pdf.save();
}

export async function downloadCharacterSheet(char,view){
  const response=await fetch(new URL('../assets/character-sheet.pdf',import.meta.url));
  if(!response.ok)throw Error('Could not load sheet template');
  const bytes=await renderCharacterPdf(await response.arrayBuffer(),sheetData(char,view));
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  link.download=(clean(char.name).replace(/[<>:"/\\|?*\n]/g,'-').slice(0,100)||'Character')+' - Character Sheet.pdf';
  document.body.append(link);
  try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);}
}
