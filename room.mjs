// Reference layouts only. This entry point never opens a transport, writes a Draft or stores events.
import {$,button,box,el,field,hint,h2,h3,row,section,select,strong,tag,toggle,warn} from './ui.mjs';
import {radsPreview} from './rads.mjs';
import {enterRads,focusNote,micNote,preset,ringKeys} from './reading.mjs';
import {radsFace} from './dial.mjs';
import {prettyKey} from './controls.mjs';
import {inputCheck} from './input-check.mjs';

const v = {ui:{tab:'diag',pacs:false,radsKey:'dictate'},direction:-1,results:new Set(),render};
const checked = new Set();
const examples = {factory:'Factory Rads',essential:'PowerScribe essentials',combined:'PowerScribe + iSite 4.7'};
let layout = 'factory';
const selector = select('Reference layout',examples,layout,id=>{
  layout=id;
  changeReference();
});
$('reference').append(field('Compare with',selector),button('Print card',()=>window.print(),'small'));
function updateCard(cfg) {
  const face = pacs=>{
    const graphic = radsFace(cfg.rads,pacs,'').cloneNode(true);
    graphic.removeAttribute('id');
    graphic.querySelectorAll('.hit').forEach(g=>{
      for (const attr of ['tabindex','role','data-key','aria-pressed']) g.removeAttribute(attr);
    });
    const [left,right] = ringKeys(cfg.rads,pacs,v.direction).map(prettyKey);
    return el('figure',{},graphic,el('figcaption',{},strong(pacs?'PACS':'Dictate'),
      left==='Off'&&right==='Off' ? 'Ring off' : 'Ring left · '+left+'     /     right · '+right));
  };
  const item=(lead,copy)=>el('p',{},strong(lead+' '),copy);
  $('roomCard').replaceChildren(
    box('cardHeading',strong('MY DIAL    /    RADS'),strong(examples[layout]+'   ·   Reference only')),
    h2(enterRads),
    el('p',{},'Use a site-approved receiver and a training case without patient information. '+focusNote),
    box('cardFaces',face(false),face(true)),
    item('Tap to toggle.','With PowerScribe focused and its mic off, tap the center for F4. Confirm the mic starts. Tap again and confirm it stops.'),
    item('Hold to talk.','From READY with the mic off, hold the center past '+cfg.rads.ptt_ms+' ms, then release. Confirm the second F4 actually stops the mic.'),
    item('Move by field.','Use the left and right Field buttons or turn the Ring one step. Verify both directions in a training template.'),
    item('Check focus before PACS.','The bottom button changes faces. The center still sends F4. Verify viewer bindings on a training study before use.'),
    box('cardCaution',item('Check the mic.','The dial estimates mic state. Verify it in PowerScribe after focus or link changes and before turning off with PWR.'),
      item('Avoid Deck for dictation.','Full on layer 2 of the factory Reading Room profile sends F11 on Windows. It can reject a report in PowerScribe.')),
    el('p',{className:'cardSource'},'Reference layout only. Check local bindings against Microsoft’s “Keyboard shortcuts in PowerScribe One” and your site’s PACS configuration.'));
}
function changeReference() {
  v.results.clear();
  checked.clear();
  Object.assign(v.ui,{radsKey:'dictate',testHold:false,pacs:false});
  render();
}
function render() {
  const cfg = {rads:preset(layout),knob_dir:v.direction};
  updateCard(cfg);
  const check = inputCheck(v,cfg);
  const list = [
    'This site permits the paired receiver, including its serial interface.',
    'The mic starts and stops correctly in a PowerScribe training report.',
    'Shift+Tab and Tab move to the expected fields in that report.',
    'I verified every PACS key and both Ring directions I intend to use on a training study.'
  ];
  const count = tag('');
  function progress() { count.textContent=checked.size+' / '+list.length+' reviewed'; }
  progress();
  const focus = document.activeElement;
  const key = focus?.dataset.key || focus?.getAttribute('aria-label');
  $('preview').replaceChildren(...radsPreview(v,cfg.rads,false),
    ...(v.ui.pacs && cfg.rads.pacs_ring==='scroll'?[row(field('Expected clockwise scroll',
      select('Expected clockwise scroll',{'-1':'Down','1':'Up'},v.direction,value=>{
        v.direction=Number(value);
        v.results.clear();
        checked.clear();
        render();
      })))]:[]));
  $('inspector').replaceChildren(
    check,
    ...(layout==='factory' && !v.ui.pacs ? [hint('The first six checks cover Dictate, fields and the Ring. Skip the editing keys unless you plan to use them.')] : []),
    hint('Pick a control on the picture, then use the physical dial. This page cannot read the dial or tell which keyboard sent a key.'),
    hint('With the updated firmware, touch a blank screen once to wake it. Use PWR after shutdown. Check the mic before turning off.'),
    ...(v.ui.pacs && layout==='essential'?[warn('Essentials leaves the outer PACS keys off. The center still sends F4.')]:[]),
    ...(layout==='combined'?[warn('iSite 4.7 is a site example. F7 can run spell check in PowerScribe. Verify focus before each test.')]:[]),
    ...(v.ui.pacs?[warn('The PACS face also sends F4 from the center. It cannot bring PowerScribe to the front.')]:[]),
    section(null,row(h3('Verify in training'),count),
      hint(focusNote),hint(micNote),
      warn('Use Rads for dictation. The separate factory Reading Room Deck has a Windows F11 shortcut that can reject a report.'),
      ...list.map((s,i)=>toggle(s,checked.has(i),on=>{
        if(on) checked.add(i);else checked.delete(i);
        progress();
      })),hint('If focus, link or mic state is uncertain, stop and use the workstation controls.'),
      button('Clear checks',()=>{
        checked.clear();
        render();
      },'quiet')));
  if (key) document.querySelector('[data-key="'+CSS.escape(key)+'"],[aria-label="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});
}
render();
