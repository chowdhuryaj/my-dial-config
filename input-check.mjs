import {button,el,row,pair,hint,h2,h3,kbd,section,select,tag,warn} from './ui.mjs';
import {eventToChord,prettyKey} from './controls.mjs';
import {checkEvent,checkSteps} from './reading.mjs';

export function inputCheck(v,cfg) {
  const w = v.ws, u = v.ui;
  const steps = checkSteps(cfg,u.pacs);
  const index = Math.max(0,steps.findIndex(s=>s.id===u.radsKey && !!s.hold===!!u.testHold));
  u.radsKey = steps[index]?.id || '';
  u.testHold = !!steps[index]?.hold;
  let count = 0, armed = false, timer, started;
  function choose(id) {
    stop();
    const step = steps[Number(id)];
    u.radsKey = step.id;
    u.testHold = !!step.hold;
    v.render();
  }
  const key = i => [u.pacs?'pacs':'dictate',steps[i]?.id,steps[i]?.hold,steps[i]?.key].join('/');
  const choice = select('Input to check',Object.fromEntries(steps.map((s,i)=>[i,s.label])),index,choose);
  const expected = kbd(''), tally=tag(''), status=el('p',{className:'hint',role:'status'});
  const target = button('Start input check',()=>{
    if (armed) { stop(); return; }
    count = 0;
    v.results.delete(key(index));
    armed = true;
    target.classList.add('listening');
    target.focus({preventScroll:true});
    window.addEventListener('blur',lostFocus,{once:true});
    document.addEventListener('visibilitychange',onVisibility);
    update();
    status.textContent=(steps[index].key.startsWith('Wheel')?'Keep the pointer over the listening area. ':'Listening here only. ')+
      'Escape or click away to stop.';
    timer = setTimeout(()=>stop('Timed out. Start again when ready.'),20000);
  },'primary testTarget');
  const lostFocus = ()=>stop('Focus changed. Check the microphone in PowerScribe before continuing.');
  function onVisibility() { if (document.hidden) lostFocus(); }
  function update() {
    const s = steps[index];
    if (!s) return;
    expected.textContent=prettyKey(s.key)+' × '+s.count;
    tally.textContent = `${steps.filter((_,i)=>v.results.has(key(i))).length} / ${steps.length} matched`;
    target.textContent = armed?`Listening · ${count} of ${s.count} · Stop`:'Start input check';
  }
  function stop(text='Input check stopped.') {
    if (!armed) return;
    armed=false;
    window.removeEventListener('blur',lostFocus);
    document.removeEventListener('visibilitychange',onVisibility);
    clearTimeout(timer);
    status.textContent=text;
    target.classList.remove('listening');
    update();
  }
  function accept(code) {
    if (!count) started = performance.now();
    const result = checkEvent(steps[index],code,count,performance.now()-started);
    count = result.count;
    if (!result.match) {
      v.results.delete(key(index));
      stop(result.early?'The second key arrived too soon. Try a longer hold from Ready.':
        'Unexpected input. Check the assigned shortcut and start again.');
    } else if (result.passed) {
      v.results.add(key(index));
      stop('Matched '+steps[index].label+'. Check the next control when ready.');
    } else update();
  }
  target.addEventListener('keydown',e=>{
    if (!armed) return;
    e.preventDefault();e.stopPropagation();
    if (e.key === 'Escape') { stop();return; }
    if (e.repeat || /^(Shift|Control|Alt|Meta)(Left|Right)$/.test(e.code)) return;
    accept(eventToChord(e));
  });
  target.addEventListener('wheel',e=>{
    if (!armed) return;
    e.preventDefault();
    if (e.deltaY) accept(e.deltaY < 0 ? 'Wheel up':'Wheel down');
  },{passive:false});
  target.addEventListener('blur',lostFocus);
  if (steps.length) update();
  return section(null,w?pair(h3('Input check'),tally):h2('Check the receiver',tally),
    hint(w ? 'Select a button or Ring direction, then use the physical dial. No text or audio is recorded. Verify the actual app and mic separately.' :
      'Use an approved receiver with the PowerScribe mic off. From Trackpad, press Power once and tap Rads at 6 o’clock.'),
    w?.demo ? warn('Demo practice only. You can use your keyboard. This does not verify a dial.') : null,
    w?.dirty ? warn('The test uses the last read, before your pending edits.') : null,
    w && w.hello.mode!=='rads'?row(button('Switch dial to Rads',()=>v.switchMode('rads'),'',{disabled:!(cfg.modes&32)||w.lost}),
      hint('Start from the same face on your dial.')):null,
    !steps.length ? hint('No testable bindings on this face.') : [
      pair(choice,expected),hint(steps[index].desc || 'Press and release once on the physical dial.'),
      target,status,row(button('Next control',()=>choose((index+1)%steps.length)),
        button('Reset results',()=>{stop();v.results.clear();update();status.textContent='';},'quiet'))
    ]);
}
