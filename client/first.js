// v1.80.0: what a new player sees in the first race (Gravity Karts): one start card, then tips for the three controls while rolling.
// The rules are in shared/first.js; game.js owns the race itself.
import { newTips, tipAt } from '../shared/first.js';
import { CG } from './which-game.js';

const KEY = 'gk-first';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const markFirst = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: they get it again next time */ } };
// New: never finished or left a first race here, no race on record and no lesson watched.
export const isNewPlayer = (races) => !read(KEY) && !races && !/\w/.test(read('gk-lessons') || '');

const TEXT = {
  steer: { pc: '<kbd>&larr;</kbd><kbd>&rarr;</kbd><b>Steer</b>', ph: '<b>Steer</b> with the arrows', btn: ['tL', 'tR'] },
  tuck: { pc: 'Hold <kbd>Shift</kbd><b>Tuck down to go faster</b>', ph: 'Hold <b>Tuck</b> to go faster', btn: ['tT'] },
  brake: { pc: 'Hold <kbd>&darr;</kbd><b>Brake before the bend</b>', ph: 'Hold <b>Brake</b> before the bend', btn: ['tB'] },
};
const OK = '<svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" stroke="currentColor" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// o: { isTouch, $, onGo() }. Returns { waiting, frame(kart, time, input, dt), end() }.
export function startFirst(o) {
  const { $, isTouch } = o, body = document.body;
  if (!$('gkfCss')) { const st = document.createElement('style'); st.id = 'gkfCss'; st.textContent = CSS; document.head.append(st); }
  body.classList.add('first', 'firstWait');
  const card = document.createElement('button'); card.id = 'gkfGo'; card.type = 'button';
  card.innerHTML = `<span class="gkf-t">No engine. Just gravity.</span><span class="gkf-b">${isTouch ? 'Tap to race' : CG ? 'Click to race' : 'Press any key to race'}</span>`;
  const tip = document.createElement('div'); tip.id = 'gkfTip'; tip.setAttribute('role', 'status'); tip.hidden = true;
  body.append(card, tip); card.focus({ preventScroll: true }); // on CrazyGames the game sits in their page: keys only arrive after a click, so the card asks for one
  const T = newTips(); let shown = '', lit = [];
  const light = (ids) => { for (const id of lit) $(id)?.classList.remove('gkf-lit'); lit = ids; for (const id of lit) $(id)?.classList.add('gkf-lit'); };
  const api = { waiting: true, frame, end };
  function go() { if (!api.waiting) return; api.waiting = false; removeEventListener('keydown', onKey, true); body.classList.remove('firstWait'); card.remove(); window.focus(); o.onGo(); }
  function onKey(e) { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || ['Escape', 'Tab'].includes(e.key) || /^F\d+$/.test(e.key)) return; if (e.key === 'Enter' && document.activeElement?.closest?.('#tools')) return; e.preventDefault(); go(); }
  addEventListener('keydown', onKey, true); card.addEventListener('click', go);
  function frame(k, time, input, dt) {
    if (api.waiting) return;
    const r = k.finished || k.fallen > 0 ? null : tipAt(T, k.s, time, { steer: Math.abs(input.steer) > 0.3, tuck: input.tuck > 0.3, brake: input.brake > 0.3 }, dt);
    const id = r ? r.id + (r.ok ? '+' : '') : ''; if (id === shown) return; shown = id;
    if (!r) { tip.hidden = true; light([]); return; }
    const t = TEXT[r.id]; tip.hidden = false; tip.classList.toggle('ok', r.ok);
    tip.innerHTML = r.ok ? `${OK}<b>${{ steer: 'Steering', tuck: 'Tucked in', brake: 'Good braking' }[r.id]}</b>` : isTouch ? t.ph : t.pc;
    light(isTouch && !r.ok ? t.btn : []);
  }
  function end() { api.waiting = false; removeEventListener('keydown', onKey, true); light([]); card.remove(); tip.remove(); body.classList.remove('first', 'firstWait'); }
  return api;
}

// A calm screen for the first race: place, speed, momentum, balance and Menu stay; everything a beginner doesn't need yet is hidden.
const CSS = `
body.first #phys,body.first #hot,body.first #emoBar,body.first #emoTgl,body.first #gap,body.first #board,body.first #rchat,body.first #mirror,body.first #mini,body.first #tyres,body.first #rubT,body.first #bView,body.first #bRestart,body.first #bTune,body.first #bPhys{display:none!important}
body.firstWait #cd,body.firstWait #mom,body.firstWait #touch{display:none!important}
#gkfGo{position:fixed;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:14px;padding:0 20px max(9vh,30px);border:0;cursor:pointer;color:#fff;background:linear-gradient(180deg,transparent 45%,rgba(8,14,11,.72));font-family:Rubik,sans-serif;-webkit-tap-highlight-color:transparent}
#gkfGo .gkf-t{font:900 italic clamp(26px,5.4vw,54px)/1.05 Rubik,sans-serif;text-shadow:0 3px 0 rgba(0,0,0,.55)}
#gkfGo .gkf-b{padding:14px 34px;background:var(--y);color:#111;font:800 italic clamp(18px,2.4vw,24px) Rubik,sans-serif;transform:skewX(-12deg)}
#gkfGo:focus{outline:none}
#gkfTip{position:fixed;z-index:5;left:50%;top:max(58px,9vh);transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:10px 20px;border-radius:12px;background:rgba(10,16,13,.86);color:#fff;font:600 clamp(17px,2vw,23px) Rubik,sans-serif;white-space:nowrap;pointer-events:none}
#gkfTip[hidden]{display:none}#gkfTip b{font-weight:800}#gkfTip.ok{color:#7CFC5A}
#gkfTip kbd{min-width:38px;padding:5px 9px;border-radius:8px;background:#fff;color:#111;font:800 19px Rubik,sans-serif;text-align:center;box-shadow:0 3px 0 #9aa}
body.touch #gkfTip{top:max(12px,env(safe-area-inset-top));gap:6px;font-size:18px}
.tb.gkf-lit{border-color:var(--y);color:var(--y);opacity:1!important;animation:gkfPulse 1.2s ease-in-out infinite}
@keyframes gkfPulse{50%{box-shadow:0 0 0 12px rgba(245,196,0,.32)}}
@media (prefers-reduced-motion:reduce){.tb.gkf-lit{animation:none;box-shadow:0 0 0 6px rgba(245,196,0,.4)}}
`;
