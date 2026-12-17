import {mark} from './icons.mjs';
import {chord, eventToChord, KEY_GROUPS, prettyKey} from './controls.mjs';
import {length} from './schema.mjs';

export const $ = id => document.getElementById(id);
export const titleCase = s => s.replaceAll('_',' ').replace(/(^| )\w/g,m => m.toUpperCase());
export function el(tag,props,...children) {
  const node = document.createElement(tag);
  for (const [k,v] of Object.entries(props || {})) {
    if (v == null) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2),v);
    else if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role') node.setAttribute(k,String(v));
    else node[k] = v;
  }
  node.append(...children.flat(Infinity).filter(v => v != null && v !== false));
  return node;
}
export const box = (className,...children) => el('div',{className},...children);
export const row = (...children) => box('row',...children);
export const pair = (...children) => box('pair',...children);
export const hint = (...children) => el('p',{className:'hint'},...children);
export const strong = (...children) => el('strong',{},...children);
export const kbd = value => el('kbd',{},value);
export const tag = (s,cls='') => el('span',{className:'tag '+cls},s);
export const warn = (...children) => box('message warn',mark('hard'),box('',...children));
export const h2 = (text,...tools) => pair(el('h2',{},text),...tools);
export const h3 = text => el('h3',{},text);
export const section = (title,...children) => el('section',{className:'block'},title && h3(title),...children);
export const field = (name,node) => el('label',{className:'field'},el('span',{},name),node);
export const toggle = (name,checked,change,props={}) => el('label',{className:'toggle'},
  el('input',{type:'checkbox',checked,onchange:e => change(e.target.checked),...props}),el('span',{},name));
export function details(label,content,open = false,subtitle = '') {
  return el('details',{open,'data-group':label},el('summary',{},el('span',{},label),subtitle && el('small',{},subtitle),
    mark('bury',15)),box('detail',content));
}
export function button(text,fn,style='',props={}) {
  return el('button',{type:'button',className:style,onclick:fn,...props},text);
}
export function iconButton(label,name,fn,props = {}) {
  return button(mark(name),fn,'iconButton',{'aria-label':label,title:label,...props});
}
export function select(name,values,value,change,props={}) {
  const entries = Array.isArray(values) ? values.map(v => [v,titleCase(String(v))]) : Object.entries(values);
  const options = entries.map(([v,label]) => el('option',{value:v,selected:String(v) === String(value)},label));
  return el('select',{'aria-label':name,onchange:e => change(e.target.value),...props},options);
}
export function segments(label,values,selected,change) {
  return el('div',{className:'segments',role:'group','aria-label':label},Object.entries(values).map(([k,v]) =>
    button(v,()=>change(k),'',{'aria-pressed':String(selected) === k})));
}
export function input(label,value,change,props={}) {
  const control = el('input',{'aria-label':label,type:'text',value,spellcheck:false,autocomplete:'off',...props});
  control.addEventListener('input',() => control.setCustomValidity(''));
  control.addEventListener('change',() => {
    try {
      if (control.type === 'number' && !control.checkValidity()) throw Error('Enter a number within the range.');
      change(control.type === 'number' ? control.valueAsNumber : control.value);
    } catch (e) {
      control.value = value;
      notice(e.message,'error');
    }
  });
  return control;
}
export function shortText(label,value,limit,change,props={}) {
  const control = input(label,value,s => {
    if (length(s) > limit) throw Error(`${label} must fit in ${limit} UTF-8 bytes.`);
    change(s);
  },{maxLength:limit,...props});
  return control;
}
export function number(label,value,min,max,change,step = 1) {
  return input(label,value,change,{type:'number',min,max,step,required:true});
}
export function download(name,data,type='application/json') {
  const blob = data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data,null,2)+'\n'],{type});
  const native = window.webkit?.messageHandlers?.dial;
  if (native) {
    const file = new FileReader();
    file.onload = () => native.postMessage({kind:'download',name,data:file.result.split(',')[1]});
    file.onerror = () => notice('Could not prepare the export.','error');
    file.readAsDataURL(blob);
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = el('a',{href:url,download:name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function notice(text,kind='',undo) {
  const zone = $('messages');
  if (undo) zone.querySelector('.undo')?.remove();
  const item = box('notice '+kind+(undo ? ' undo' : ''),kind === 'ok' ? mark('good') : kind === 'error' ? mark('hard') : null,
    el('span',{},text),undo && button('Undo',() => { item.remove(); undo(); },'quiet'),
    iconButton('Dismiss','close',() => item.remove()));
  if (kind === 'error') item.setAttribute('role','alert');
  zone.append(item);
  while (zone.childElementCount > 3) zone.firstChild.remove();
  setTimeout(()=>item.remove(),undo ? 20000 : kind === 'error' ? 14000 : 5000);
}
export function armed(label,confirm,fn,cls='danger') {
  let timer;
  const btn = button(label,() => {
    if (timer) {
      disarm();
      fn();
      return;
    }
    btn.classList.add('armed');
    btn.replaceChildren(confirm);
    timer = setTimeout(disarm,6000);
  },cls);
  function disarm() {
    clearTimeout(timer);
    timer = null;
    btn.classList.remove('armed');
    btn.replaceChildren(label);
  }
  btn.addEventListener('blur',disarm);
  btn.addEventListener('keydown',e => { if (e.key === 'Escape') disarm(); });
  return btn;
}
let dialogId = 0;
export function dialog(title, build, cls = '') {
  const id = 'dialog-' + ++dialogId;
  const d = el('dialog',{'aria-labelledby':id,className:cls});
  const close = () => d.close();
  d.append(pair(el('h2',{id},title),iconButton('Close','close',close)),build(close,d));
  document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});
  d.showModal();
  return d;
}
export function picker(title,groups,value,choose,options={}) {
  return dialog(title,close => {
    const results = box('results');
    const search = el('input',{type:'search',placeholder:'Search actions',autocomplete:'off','aria-label':'Search actions',autofocus:true});
    const entries = Object.entries(groups);
    function render() {
      const query = search.value.trim().toLowerCase();
      results.replaceChildren();
      for (const [group,items] of entries) {
        const choices = items.filter(item => [item.label,item.hint,group].join(' ').toLowerCase().includes(query));
        if (!choices.length) continue;
        results.append(h3(group),box('choices',choices.map(item => button(
          [item.label,item.hint ? el('small',{},item.hint) : null],
          () => { choose(item.value);close(); },'',{'aria-pressed':item.value === value}))));
      }
      if (!results.childElementCount) results.append(hint('No matches. Try a shorter search.'));
    }
    search.addEventListener('input',render);
    const content = box('picker',options.before,search,results);
    content.addEventListener('keydown',e => {
      const buttons = [...results.querySelectorAll('button')];
      const i = buttons.indexOf(e.target);
      if (e.target === search && e.key === 'Enter') { e.preventDefault();buttons[0]?.click(); }
      if (['ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const next = i + (e.key === 'ArrowUp' ? -1 : 1);
        (buttons[next] || search).focus();
      }
    });
    render();
    return content;
  });
}
function keyPicker(value, change, windows) {
  const mods = ['primary','ctrl','shift','alt','gui'].filter(m => m !== 'primary' || !windows);
  const use = new Set(mods.filter(m => value.split('+').includes(m)));
  const modifiers = row(mods.map(m => toggle(prettyKey(m),use.has(m),on => on ? use.add(m) : use.delete(m))));
  const groups = Object.fromEntries(Object.entries(KEY_GROUPS).map(([name,keys]) =>
    [name,keys.map(k => ({label:prettyKey(k),value:k}))]));
  picker('Choose a shortcut',groups,value,key => change([...mods.filter(m => use.has(m)),key].join('+')),{before:modifiers});
}
function record(label,change) {
  dialog('Record ' + label, (close,d) => {
    const message = hint('Press one shortcut. Escape cancels. Use Pick for keys reserved by your browser or system.');
    const cancel = button('Cancel recording',close,'',{autofocus:true});
    const end = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape') { close(); return; }
      const result = eventToChord(event);
      if (!result) { message.textContent = 'Press a supported key with any modifiers held.'; return; }
      close();
      change(result);
    };
    d.addEventListener('keydown',end,true);
    window.addEventListener('blur',close,{once:true});
    d.addEventListener('close',()=>window.removeEventListener('blur',close));
    return box('',row(mark('rec'),strong('Listening for a key')),message,cancel);
  });
}
export function chordField(label,value,change,{windows=false,optional=false} = {}) {
  const commit = s => {
    const result = chord(s,windows);
    if (result == null || !optional && !result) throw Error('Use a shortcut like Ctrl+Tab, or choose Pick.');
    control.value = result;
    change(result);
  };
  const control = input(label,value || '',commit,{className:'keyInput',placeholder:optional ? 'Off' : 'Shortcut',maxLength:60});
  return box('chordField',el('span',{className:'caption'},label),
    row(control,button([mark('rec',15),'Rec'],()=>record(label,commit),'small',{'aria-label':'Record '+label}),
      button('Pick',()=>keyPicker(control.value,commit,windows),'small',{'aria-label':'Pick '+label}),
      optional && iconButton('Clear '+label,'close',()=>commit(''),{disabled:!value})));
}
