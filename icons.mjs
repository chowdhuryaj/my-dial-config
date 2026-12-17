// Original 24-unit stroke icons for controls and the firmware's named glyphs.
const paths = {
  trackpad:'M4 4h16v16H4z M8 16h8 M12 8v4 M10 10h4',
  profiles:'m12 3 10 5-10 5L2 8z M2 12l10 5 10-5M2 16l10 5 10-5',
  rads:'M9 6a3 3 0 1 1 6 0v5a3 3 0 1 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v3M9 21h6',
  device:'M3 6h8m4 0h6M11 4h4v4h-4zM3 12h3m4 0h11M6 10h4v4H6zM3 18h11m4 0h3M14 16h4v4h-4z',
  diag:'M2 12h5l3-8 4 16 3-8h5', learn:'M12 6C8 3 4 4 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  back:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',easy:'m5 15 7-7 7 7',bury:'m5 9 7 7 7-7',
  cw:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',ccw:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  open:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v2H7L3 20zM21 11l-3 9H3',
  command:'M3 5h18v14H3zM7 9h.15m3 0h.15m3 0h.15m3 0h.15M7 12h.15m3 0h.15m3 0h.15m3 0h.15M8 15h8',
  tab_prev:'M5 5v14m14-14L9 12l10 7z',tab_next:'M19 5v14M5 5l10 7-10 7z',
  tab_new:'M5 12h14M12 5v14', close:'m6 6 12 12M6 18 18 6',
  rocket:'M12 2c-3 3-5 8-4 14h8c1-6-1-11-4-14zM8 10l-4 5v4l4-3m8-6 4 5v4l-4-3M12 9v1m0 9v3',
  clipboard:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h4',
  camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  text:'M4 6h16M4 12h16M4 18h11', edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  reload:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2',
  eye:'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  copy:'M9 9h12v12H9zM15 5V3H3v12h2', undo:'M3 4v7h7M3 11a9 9 0 0 1 17 5',
  redo:'M21 4v7h-7m7 0a9 9 0 0 0-17 5', fullscreen:'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6',
  hard:'M12 2 1 21h22zM12 9v4m0 4v.1',good:'m4 12 5 5L20 6',
  flip:'M7 4 3 8l4 4M3 8h17m-3 4 4 4-4 4m4-4H4', pause:'M8 4v16m8-16v16',
  flag:'M5 22V4q4-2 8 0t7 0v10q-3 2-7 0t-8 0',
  replay:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  star:'m12 2 3 7 7 .5-5.5 5 1.5 7-6-4-6 4 1.5-7-5.5-5L9 9z',
  calendar:'M3 5h18v16H3zM7 3v5m10-5v5M3 11h18', play:'M6 4v16l14-8z',
  usb:'M12 21V3l-2 3m2-3 2 3M12 16l-6-4V9m6 4 6-4V7M17 6h2v2h-2zM6 8v1M10 20h4',
  save:'M12 3v12l-5-5m5 5 5-5M4 15v5h16v-5', upload:'M12 15V3l-5 5m5-5 5 5M4 15v5h16v-5',
  deck:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  minus:'M5 12h14',info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.1',
  ring:'M8 3a10 10 0 1 0 8 0m-4 0v5', delete:'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
  rec:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
  pip:'M9 12h.1m3 0h.1m3 0h.1'
};
const aliases = {mic:'rads',note:'edit',prev:'back',again:'reload',paste:'clipboard',zoom_in:'tab_new',zoom_out:'minus'};
export const radialIcon = {
  D:'deck', A:'profiles', T:'tab_next', Z:'tab_new', K:'command', V:'replay', E:'edit', F:'eye',
  B:'back', C:'copy', P:'paste', X:'close', U:'undo',R:'redo',Y:'fullscreen',N:'tab_new',S:'save',
  L:'back', M:'replay', Q:'play', H:'next', I:'tab_new', W:'profiles', O:'minus', G:'device', J:'next',
  '<':'back','>':'next', a:'deck',b:'deck',c:'deck',d:'deck',e:'easy',f:'bury',g:'good',h:'close',
  i:'close',j:'reload',k:'save',l:'bolt',m:'diag',n:'flip',o:'good',p:'minus',q:'tab_new','-':'minus'
};
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) if (v != null) node.setAttribute(k,v);
  node.append(...children.filter(Boolean));
  return node;
}
export function mark(name,size = 18,x,y) {
  const key = Object.hasOwn(aliases,name) ? aliases[name] : name;
  const d = Object.hasOwn(paths,key) ? paths[key] : paths.deck;
  return svg('svg',{x,y,width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
    'stroke-width':1.85,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true',class:'icon'},svg('path',{d}));
}
