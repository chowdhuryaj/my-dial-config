import {a8Canvas} from './dial.mjs';
import {packIcon} from './documents.mjs';
import {mark} from './icons.mjs';
import {BUILTINS,ICON_ID,iconRefs} from './schema.mjs';
import {decode64} from './wire.mjs';
import {armed,button,box,dialog,el,field,h3,hint,input,pair,row,select,strong,tag,toggle,titleCase,download} from './ui.mjs';

export function mask(pixels,channel,threshold,invert) {
  const out = new Uint8Array(784);
  if (pixels.length !== 784*4) throw Error('Expected a 28 × 28 image.');
  for (let i=0;i<784;i++) {
    const k=i*4,a=pixels[k+3];
    const luma=(pixels[k]*.2126+pixels[k+1]*.7152+pixels[k+2]*.0722);
    let v=channel==='alpha'?a:luma;
    if (invert) v=255-v;
    if (threshold>0) v=v>=threshold?255:0;
    out[i]=Math.round(channel==='alpha'?v:v*a/255);
  }
  return out;
}
async function loadSource(file) {
  if (file.size > 4*1024*1024) throw Error('Choose a PNG or SVG under 4 MiB.');
  if (/\.svg$/i.test(file.name)) {
    const text=await file.text();
    const root = new DOMParser().parseFromString(text,'image/svg+xml').documentElement;
    if (root.localName!=='svg' || root.querySelector('script, foreignObject, image, animate, animateTransform') ||
        /<!DOCTYPE|@import|\bon\w+\s*=|href\s*=\s*["'](?!#)|url\(\s*["']?(?!#)/i.test(text))
      throw Error('Use a plain SVG with local paths only.');
    file=new Blob([text],{type:'image/svg+xml'});
  } else {
    const head=new DataView(await file.slice(0,24).arrayBuffer());
    if (head.byteLength<24 || head.getUint32(0)!==0x89504e47 || head.getUint32(4)!==0x0d0a1a0a ||
        head.getUint32(16)>4096 || head.getUint32(20)>4096) throw Error('Choose a PNG up to 4096 × 4096 or a plain SVG.');
  }
  const img=new Image(), url=URL.createObjectURL(file);
  try {
    img.src=url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw Error('Image has no dimensions.');
    return img;
  } finally { URL.revokeObjectURL(url); }
}
export function iconChooser(v,current,choose) {
  dialog('Tile icon',close=>{
    const make=(name,node,label)=>button([node,el('small',{},label)],()=>{choose(name);close();},'',
      {'aria-pressed':current===name,title:label});
    const custom = v.ws.draft.icons.filter(i=>i.size===784);
    return box('stack',pair(button('No icon',()=>{choose('');close();}),
      button([mark('edit',16),'Icon Studio'],()=>{ close();iconStudio(v,choose); },'primary')),
      custom.length>0 && [h3('Custom'),box('iconGrid',custom.map(i=>make('u:'+i.name,a8Canvas(decode64(i.data)),i.name)))],
      h3('Built-in symbols'),box('iconGrid',BUILTINS.map(id=>make(id,mark(id,24),titleCase(id)))));
  },'wide');
}
export function iconStudio(v,choose) {
  dialog('Icon Studio',close=>{
    let source=null, bytes, version=0;
    const canvas=el('canvas',{width:28,height:28}), ctx=canvas.getContext('2d',{willReadFrequently:true});
    const preview=box('maskPreview');
    const error=el('p',{className:'error',role:'alert'});
    const name=el('input',{type:'text',maxLength:15,placeholder:'e.g. radiology',autocomplete:'off','aria-label':'Icon name',oninput:refresh});
    const glyph=el('input',{type:'text',maxLength:6,value:'R',autocomplete:'off','aria-label':'Glyph',oninput:()=>{
      source=null;file.value='';version++;refresh();
    }});
    const file=el('input',{type:'file',accept:'.png,.svg,image/png,image/svg+xml','aria-label':'PNG or SVG',onchange:async()=>{
      if (!file.files[0]) return;
      const id=++version;
      try {
        const img=await loadSource(file.files[0]);
        if(id!==version)return;
        source=img;glyph.value='';refresh();
      } catch (e) {
        if (id!==version) return;
        source=null;file.value='';glyph.value='';refresh();error.textContent=e.message;
      }
    }});
    const channel=select('Mask source',{alpha:'Transparency',luma:'Brightness'},'alpha',refresh);
    const threshold=el('input',{type:'range',min:0,max:255,value:0,'aria-label':'Threshold',oninput:refresh});
    const value=el('output',{});
    const invert=toggle('Invert mask',false,refresh);
    const color=input('Preview color','#00b8d9',refresh,{type:'color',oninput:refresh});
    const footer=box('stack');
    function stage(){
      try {
        const next=packIcon(name.value,bytes);
        v.edit('Icon · '+next.name,d=>{
          const i=d.icons.findIndex(ic=>ic.name===name.value);
          if (i<0) d.icons.push(next);
          else d.icons[i]=next;
          if (choose) {
            const p=d.profiles.find(q=>q.id===v.ui.profile);
            const row=p.slots[v.ui.layer]??=[];
            const tile=row[v.ui.tile]??={};
            tile.i='u:'+next.name;
          }
        });
        close();
      } catch (e) { error.textContent=e.message; }
    }
    function refresh() {
      error.textContent='';
      ctx.clearRect(0,0,28,28);
      if (source) {
        const scale=28/Math.max(source.naturalWidth,source.naturalHeight);
        const w=source.naturalWidth*scale,h=source.naturalHeight*scale;
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(source,(28-w)/2,(28-h)/2,w,h);
      } else if(glyph.value) {
        ctx.fillStyle='#fff';
        ctx.font='bold 24px sans-serif';
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.fillText(glyph.value,14,15,27);
      }
      const cut=+threshold.value;
      value.value=cut || 'Smooth';
      bytes=mask(ctx.getImageData(0,0,28,28).data,channel.value,cut,invert.querySelector('input').checked);
      preview.replaceChildren(a8Canvas(bytes,color.value),a8Canvas(bytes,color.value));
      const exists=v.ws.draft.icons.some(i=>i.name===name.value);
      const used=v.ws.draft.profiles.filter(p=>iconRefs(p).has(name.value)).map(p=>p.name);
      const valid=ICON_ID.test(name.value) && bytes.some(v=>v) && (exists||v.ws.draft.icons.length<48);
      const save=exists ? armed('Replace icon','Replace this icon everywhere?',stage) :
        button(choose?'Add to tile':'Add to library',stage,'primary');
      save.disabled=!valid;
      footer.replaceChildren(hint(exists?'Replacing this icon affects '+(used.join(', ')||'the library')+'.':
        'Use 1–15 lowercase letters, numbers, dashes or underscores. Empty masks cannot be saved.'),
        pair(tag('28 × 28 · 784 bytes'),save));
    }
    refresh();
    return box('stack',preview,row(field('Glyph',glyph),field('Preview color',color)),
      field('Or load a local PNG or SVG',file),row(field('Mask source',channel),invert),
      hint('For an opaque background, use Brightness and invert dark artwork. Tiles supply their own display color.'),
      pair(strong('Threshold'),value),threshold,field('Icon name',name),error,footer);
  });
}
export function iconLibrary(v) {
  const w=v.ws;
  return box('stack',
    pair(h3('Custom icons'),button([mark('tab_new',16),'Icon Studio'],()=>iconStudio(v),'small')),
    hint('Only 28 × 28 A8 masks render on the dial. Every stored file is preserved in Snapshots.'),
    w.draft.icons.length===0 && hint('No custom icons yet. Choose one of 38 built-ins on a tile or open Icon Studio.'),
    w.draft.icons.map(icon=>{
      const used=w.draft.profiles.filter(p=>iconRefs(p).has(icon.name)).map(p=>p.name);
      const del=armed('Delete','Delete icon?',()=>v.edit('Removed '+icon.name,d=>d.icons=d.icons.filter(i=>i.name!==icon.name)));
      del.disabled=!!used.length;
      return box('libraryItem',row(icon.size===784?a8Canvas(decode64(icon.data)):mark('hard'),strong(icon.name),tag(icon.size+' B')),
        hint(used.length?'Used by '+used.join(', ')+'. Clear those tiles to delete.':'Unused'),
        row(button('Export A8',()=>download(icon.name+'.a8',new Blob([decode64(icon.data)])),'small'),del));
    }),tag(w.draft.icons.length+' / 48 custom icons'));
}
