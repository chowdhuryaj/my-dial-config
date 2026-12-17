import {mark, radialIcon, svg} from './icons.mjs';
import {DECK, pageSize, prettyKey, radialName, resolveSlot, slotLabel} from './controls.mjs';
import {faceButtons} from './reading.mjs';
import {decode64} from './wire.mjs';

const center = 233;
function point(radius,angle,x=center,y=center) {
  return [x + radius * Math.sin(angle*Math.PI/180),y - radius * Math.cos(angle*Math.PI/180)];
}
function segment(a,step,r0,r1) {
  const start = a-step/2+.8, stop = a+step/2-.8;
  return `M${point(r0,start)} L${point(r1,start)} A${r1} ${r1} 0 0 1 ${point(r1,stop)} L${point(r0,stop)} A${r0} ${r0} 0 0 0 ${point(r0,start)} Z`;
}
function label(x,y,value,size=15,width=140,role='') {
  const s = String(value);
  const chars = Array.from(s);
  const units = chars.reduce((a,c) => a + (/[wiWMQ@]/.test(c) ? .84 : /[ilt1 .,]/.test(c) ? .34 : .61),0);
  const px = Math.max(10,Math.min(size,width/Math.max(1,units)));
  const crop = units*px > width*1.15;
  return svg('text',{x,y,'font-size':px,class:role,'text-anchor':'middle','dominant-baseline':'central'},
    crop ? chars.slice(0,Math.max(2,Math.floor(width/(px*.64))-1)).join('')+'…' : s);
}
function makeFace(name) {
  return svg('svg',{viewBox:'0 0 466 466',class:'face',id:'dial',role:'group','aria-label':name},
    svg('circle',{cx:center,cy:center,r:232,class:'oled'}));
}
function hit(name,id,selected,fn,shape,children,extra='') {
  const g = svg('g',{class:'hit '+extra,role:'button',tabindex:0,'aria-label':name,'data-key':'face-'+id,
    'aria-pressed':selected == null ? null : selected},svg('title',{},name),shape,...children);
  g.addEventListener('click',()=>fn());
  g.addEventListener('keydown',e=>{
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) fn(); }
    if (['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const all = [...g.parentNode.querySelectorAll('.hit')];
      const delta = ['ArrowUp','ArrowLeft'].includes(e.key) ? -1 : 1;
      all[(all.indexOf(g) + delta + all.length) % all.length].focus();
    }
  });
  return g;
}
function rect(x,y,w,h,r=14) { return svg('rect',{x:x-w/2,y:y-h/2,width:w,height:h,rx:r,class:'surface'}); }
function circle(x,y,r) { return svg('circle',{cx:x,cy:y,r,class:'surface'}); }

// Shared with src/engine/rads.h. Render labels in addition to hardware icons for review.
const rects = [[152,94,136,56],[314,94,136,56],[82,212,102,110],[233,212,158,158],
  [384,212,102,110],[114,336,110,62],[233,336,108,62],[352,336,110,62],[233,412,168,48]];
export function radsFace(r,pacs,selected,onSelect,onPage) {
  const face = makeFace(pacs ? 'Rads PACS buttons' : 'Rads Dictate buttons');
  const titles = ['Undo','Redo','Field','Dictate','Field','Word','Delete','Word'];
  face.append(svg('circle',{cx:233,cy:233,r:229,class:'bezel'}),
    label(233,36,pacs ? 'PACS' : 'POWERSCRIBE',13,150,'firmware'));
  faceButtons(r,pacs).forEach(({id,label:name,key},i) => {
    const [x,y,w,h] = rects[i];
    const mic = i === 3;
    const title = pacs && !mic ? name : titles[i];
    const nav = !pacs && (i === 2 || i === 4);
    const word = !pacs && (i === 5 || i === 7);
    const texts = mic ? [
      mark('mic',31,x-15.5,y-51),label(x,y-1,'Dictate',23,130,'bold'),
      label(x,y+25,prettyKey(key),16,125,'value'),label(x,y+46,r.ptt_ms ? 'Tap or hold' : 'Tap only',12,105,'soft')
    ] : [
      nav && mark(i===2 ? 'tab_prev':'tab_next',24,x-12,y-39),
      word && mark(i===5 ? 'back':'next',16,x+(i===5?-33:17),y-18),
      label(word ? x+(i===5?7:-7) : x,nav ? y+2 : y-10,title,17,w-12,'bold'),
      label(x,nav ? y+25 : y+13,prettyKey(key),14,w-12,'value')
    ];
    face.append(hit(`${name} · ${prettyKey(key)}`,id,selected===id,()=>onSelect(id),
      mic ? circle(x,y,79) : rect(x,y,w,h),texts,(mic?'mic ':'')+(!key?'unbound':'')));
  });
  const [x,y,w,h] = rects[8], page = pacs ? 'Dictate' : 'PACS';
  face.append(hit(`Preview ${page} face`,'turn',null,onPage,rect(x,y,w,h,24),
    [label(x+(pacs ? 9 : -9),y,page,16),mark(pacs ? 'back' : 'next',17,x+(pacs ? -46 : 24),y-8)]));
  return face;
}
export function a8Canvas(bytes,color = '#f2f4f8') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 28;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(28,28);
  const rgb = [1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  bytes.forEach((a,i) => img.data.set([...rgb,a],4*i));
  ctx.putImageData(img,0,0);
  return canvas;
}
function glyph(id,icons,x,y,size,color) {
  if (!id) return null;
  if (id.startsWith('u:')) {
    const icon = icons.find(i => 'u:'+i.name === id);
    if (icon?.size !== 784) return label(x,y,'?',size);
    const src = a8Canvas(decode64(icon.data),color).toDataURL();
    return svg('image',{href:src,x:x-size/2,y:y-size/2,width:size,height:size});
  }
  return mark(id,size,x-size/2,y-size/2);
}
export function profileFace(p,layer,selected,icons,choose) {
  const face = makeFace(p.name + ' Deck, layer ' + (layer+1));
  const [radius,w,h] = {4:[140,124,84],6:[148,108,76],8:[158,88,62]}[p.tiles];
  face.append(svg('circle',{cx:233,cy:233,r:228,stroke:p.accent,fill:'none','stroke-width':3}));
  const draw = i => {
    const middle = i===8, s = p.slots[layer]?.[i] || {};
    const [x,y] = point(middle ? 0 : radius,i*360/p.tiles), tint = s.c || p.accent;
    const shape = middle ? circle(x,y,54) : rect(x,y,w,h);
    if (s.bg && s.bg !== '#000000') shape.style.fill = s.bg;
    const fallback = middle ? 'Center' : 'Tile '+(i+1);
    const node = hit(fallback+(s.l?' · '+s.l:''),'tile'+i,selected===i,()=>choose(i),shape,[
      glyph(s.i,icons,x,y-10,26,tint),
      label(x,y+(s.i ? 15 : 0),s.l || fallback,15,middle ? 86 : w-8,s.l ? 'bold' : 'soft'),
      s.hold && svg('circle',{cx:x+(middle ? 32 : w/2-10),cy:y-(middle ? 31 : h/2-10),r:3.5,fill:tint})
    ],'tile');
    node.style.color = tint;
    face.append(node);
  };
  for (let i=0;i<p.tiles;i++) draw(i);
  draw(8);
  return face;
}
export function fanTargets(path,radius) {
  let [x,y] = point(Math.min(190,radius),path[0]*45),axis = path[0]*45+180;
  for (let i=1;i<path.length;i++) {
    [x,y] = target(path[i]);
    if (Math.hypot(x-center,y-center) >= 65) axis = Math.atan2(x-center,center-y)*180/Math.PI+180;
  }
  function target(i) {
    const [px,py] = point(190,axis+(i-2)*36,x,y);
    const r = Math.hypot(px-center,py-center), scale = Math.min(1,186/r);
    return [center+(px-center)*scale,center+(py-center)*scale];
  }
  return {hub:[x,y],children:Array.from({length:5},(_,i)=>target(i))};
}
export function slotIndex(page,path,i) {
  if (page >= 0) return DECK + page*12 + i;
  let start = 0;
  for (const idx of path) start = 8+5*(start+idx);
  return start+i;
}
export function radialFace(config,p,page,path,selected,choose,back,icons) {
  const fan = path.length > 0, quick = page >= 0;
  const face = makeFace(quick ? 'Quick Deck preview' : fan ? 'Fan level '+path.length : 'Trackpad shortcuts');
  const count = quick ? pageSize(config,p,page) : fan ? 5 : 8;
  const rim = config.pad_ring_mode === 'off' ? 161 : config.pad_ring_r ?? 165;
  const radius = config.pad_ring_mode === 'off' ? 197 : Math.min(207,(rim + 233)/2);
  const directional = quick && (p?.quick_pages?.[page] === 'D' ||
    (!p?.quick_pages?.[page] || p.quick_pages[page]==='.') && config.quick_pages?.[page] === 'D');
  const centerLabel = quick ? page ? 'Page '+(page+1) : 'Home' : 'Trackpad';
  const layout = fan ? fanTargets(path,radius) : null;
  const canOpen = !quick && path.length < 3;
  if (fan) {
    const [hx,hy] = layout.hub;
    for (const [x,y] of layout.children) face.append(svg('path',{d:`M${hx} ${hy}L${x} ${y}`,class:'spoke'}));
    face.append(hit('Back one level','back',null,back,circle(hx,hy,37),[mark('back',25,hx-12.5,hy-12.5)]));
  } else if (quick) {
    face.append(hit('Next Quick Deck page','next',null,back,circle(233,233,60),[
      label(233,225,centerLabel,18,95,'bold'), ...[0,1,2,3].map(i=>svg('circle',{cx:215+i*12,cy:252,r:3.5,
        fill:page===i?'#00b8d9':'#586374'}))]));
  } else {
    face.append(svg('circle',{cx:233,cy:233,r:rim,fill:'none',class:'spoke'}),
      label(233,223,centerLabel,22,180,'bold'),label(233,252,'Idle Rim',15,142,'soft'));
  }
  for (let i=0;i<count;i++) {
    const index = slotIndex(page,path,i);
    const {code,override,source} = resolveSlot(config,p,index);
    const a = i*360/count;
    const [x,y] = fan ? layout.children[i] : point(quick ? directional ? 116 : 154 : 191,a);
    const shape = fan ? circle(x,y,42) : svg('path',{d:segment(a,360/count,quick?71:Math.min(146,rim),229),class:'surface'});
    const text = slotLabel(code,p), w = fan ? 73 : quick && count>=10 ? 64 : 99;
    const key = code >= 'r' && code <= 'y' ? p?.slots[1]?.[code.charCodeAt(0)-114] :
      /^[1-8]$/.test(code) ? p?.slots[0]?.[+code-1] : null;
    const children = [glyph(key?.i || radialIcon[code] || 'deck',icons,x,y-(canOpen ? 17 : 11),fan ? 20 : 23,'#00b8d9'),
      label(x,y+(canOpen ? 5 : 14),text,fan || count>=10 ? 14 : 16,w,'bold')];
    if (canOpen) children.push(label(x-3,y+23,'5',12,14,'soft'),mark('next',11,x+1,y+17.5));
    const title = (i+1)+' · '+text+' · '+(override?'Override':'Inherited from '+source);
    const group = hit(title,'slot'+index,i===selected,()=>choose(i),shape,children,
      (override?'override':'inherited') + (code==='-' ? ' unbound' : ''));
    face.append(group);
  }
  return face;
}

export function statusFace(hello,demo,caption) {
  const face = makeFace('Dial status');
  const linked = !demo && hello.linked;
  face.append(svg('circle',{cx:233,cy:233,r:229,class:'bezel'}));
  for (let i=0;i<60;i++) {
    const a = point(209,i*6), b = point(i%5 ? 202:194,i*6);
    face.append(svg('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:i%5 ? '#293443':'#526778','stroke-width':i%5?2:4}));
  }
  face.append(mark('ring',50,208,110),label(233,207,caption,30,320,'bold'),
    label(233,249,demo ? 'Simulation' : hello.fw,18,260,'soft'),
    label(233,314,demo ? 'No hardware' : linked ? 'Link connected' : 'Check receiver',16,230,'value'));
  return face;
}
