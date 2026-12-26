// Phones (v1.43.0): landscape play, the ☰ sheet, the emote fan and the Customize controls editor.
// Does nothing on a PC (no touch): initPhone returns a stub, so the desktop screen is never changed.
import { canFull, toggleFull } from './fullscreen.js';
import { CG } from './which-game.js';
import { ITEMS, cleanLayout, clampCenter, styleFor, overlapPairs, loadLayout, saveLayout, LIMITS } from './hud-layout.js';

// o: { isTouch, $, getState() -> 'menu'|'race'|'online'|'sumo'|…, onSteer() (toggle buttons/tilt, from a tap), steerMode() -> 'tilt'|'buttons' }
export function initPhone(o) {
  const api = { paused: () => false, tick() {}, applyLayout() {}, editing: () => false };
  if (!o.isTouch) return api;
  const { $ } = o, body = document.body;
  body.classList.add('touch');
  $('phys').classList.add('off'); // the air drag panel starts hidden on phones (Stats in ☰ shows it)

  // ---- Android: full screen and landscape when a Play button is tapped (iPhones allow neither: the rotate screen covers it)
  const goFull = () => {
    const d = document.documentElement; if (document.fullscreenElement || !d.requestFullscreen) return;
    d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  };
  if (!CG) document.addEventListener('click', (e) => { if (e.target.closest?.('#start, #gkfGo, #bPlay, #lStart, #lReady, #rAgain, .kgo')) goFull(); }, true);

  // ---- "Turn your phone sideways" while playing upright; a solo race waits behind it
  let rot = false, editing = false;
  const playing = () => ['race', 'online', 'sumo'].includes(o.getState());
  api.tick = () => { const pl = playing(); body.classList.toggle('playing', pl); const r = pl && innerHeight > innerWidth; if (r !== rot) { rot = r; $('rotate').hidden = !r; } };
  api.paused = () => (rot || editing) && o.getState() === 'race';
  api.editing = () => editing;

  // ---- one ☰ button instead of five; the sheet also switches steering and opens the editor
  const tools = $('tools');
  $('bMore').addEventListener('click', () => { tools.classList.toggle('open'); syncSteer(); });
  tools.addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b && b.id !== 'bMore') tools.classList.remove('open'); });
  // tilt sensitivity right in the sheet: it drives the same slider as Settings (right = twitchier = a smaller angle for a full turn)
  const tr = $('tiltRange'), bt = $('bTilt'), btN = $('bTiltN'), flip = (v) => +tr.min + +tr.max - v;
  const showTilt = () => { bt.value = flip(+tr.value); btN.textContent = Math.round(((+bt.value - +bt.min) / (+bt.max - +bt.min)) * 100) + '%'; };
  bt.addEventListener('input', () => { tr.value = flip(+bt.value); tr.dispatchEvent(new Event('input')); showTilt(); });
  const syncSteer = () => { const t = o.steerMode() === 'tilt'; $('bSteer').textContent = 'Steering: ' + (t ? 'Tilt' : 'Buttons'); $('bTiltRow').classList.toggle('show', t); if (t) showTilt(); };
  $('bSteer').addEventListener('click', async () => { await o.onSteer(); syncSteer(); });
  $('bEdit').addEventListener('click', () => openEditor());
  if (!CG && canFull()) $('bFull').addEventListener('click', () => toggleFull()); else $('bFull').remove(); // iPhones have no web fullscreen

  // ---- emotes: one 😀 that fans out the six
  $('emoTgl').addEventListener('click', () => $('emoBar').classList.toggle('open'));
  $('emoBar').addEventListener('click', () => $('emoBar').classList.remove('open'));

  // ---- layouts
  let game = 'gravity', L = {}, snap = null, sel = null, drag = null;
  const items = () => Object.keys(ITEMS).map((id) => [id, $(id)]).filter(([, el]) => el);
  for (const [id, el] of items()) el.dataset.hud = id;
  function paint() {
    const vw = innerWidth, vh = innerHeight;
    for (const [id, el] of items()) {
      const e = L[id];
      Object.assign(el.style, styleFor(id, e, vw, vh));
      el.classList.toggle('hud-off', !!e?.hide);
      el.classList.toggle('hud-show', !!e?.show);
      if (id === 'board') el.classList.toggle('near', (e?.mode || 'near') === 'near');
    }
  }
  api.applyLayout = (g) => { game = g; L = g === 'gravity' ? loadLayout(g) : {}; paint(); $('bEdit').style.display = g === 'gravity' ? '' : 'none'; };
  addEventListener('resize', () => { paint(); if (editing) mark(); });

  // ---- the editor: drag anything; the toolbar changes size, opacity, shape, show/hide and the standings mode
  function openEditor() {
    if (game !== 'gravity') return;
    editing = true; snap = JSON.parse(JSON.stringify(L)); body.classList.add('editing'); $('hedit').hidden = false; tools.classList.remove('open');
    $('heNote').textContent = o.getState() === 'online' ? 'The online race keeps going while you edit.' : 'The race waits while you edit.';
    paint(); select(null); mark();
  }
  function closeEditor(keep) {
    L = keep ? saveLayout(game, L) : snap; editing = false; drag = null;
    body.classList.remove('editing'); $('hedit').hidden = true; select(null);
    for (const [, el] of items()) el.classList.remove('hud-overlap');
    paint();
  }
  const entry = (id) => (L[id] ||= {});
  const tidy = (id) => { const c = cleanLayout({ [id]: L[id] })[id]; if (c) L[id] = c; else delete L[id]; };
  function select(id) {
    sel = id;
    for (const [i, el] of items()) el.classList.toggle('hud-sel', i === id);
    const it = id && ITEMS[id], e = (id && L[id]) || {};
    $('heName').textContent = it ? it.label : 'Tap a button or panel, then drag it';
    $('hedit').classList.toggle('none', !it); // nothing picked: a slim bar with only Reset all / Cancel / Save
    if (!it) return;
    const s = Math.round((e.s ?? 1) * 100), op = Math.round((e.o ?? 1) * 100);
    $('heS').value = s; $('heSn').textContent = s + '%'; $('heO').value = op; $('heOn').textContent = op + '%';
    $('heShape').style.display = it.kind === 'btn' ? '' : 'none';
    $('heShape').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((e.shape || 'circle') === b.dataset.v)));
    $('heMode').style.display = it.modes ? '' : 'none';
    $('heMode').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((e.mode || 'near') === b.dataset.v)));
    const defOff = !!it.off; // hidden on phones unless switched on
    $('heVis').disabled = !!it.keep;
    $('heVis').textContent = it.keep ? 'Always shown' : (defOff ? (e.show ? 'Hide' : 'Show') : (e.hide ? 'Show' : 'Hide'));
    const el = $(id), r = el.getBoundingClientRect(); $('hedit').classList.toggle('top', r.top + r.height / 2 > innerHeight * 0.55);
  }
  function mark() {
    const boxes = {};
    for (const [id, el] of items()) { const r = el.getBoundingClientRect(); if (r.width && r.height && !el.classList.contains('hud-off')) boxes[id] = { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
    const bad = new Set(overlapPairs(boxes).flat());
    for (const [id, el] of items()) el.classList.toggle('hud-overlap', bad.has(id));
  }
  document.addEventListener('pointerdown', (e) => {
    if (!editing) return;
    const el = e.target.closest?.('[data-hud]'); if (!el || e.target.closest('#hedit')) return;
    e.preventDefault(); e.stopPropagation(); select(el.dataset.hud);
    const r = el.getBoundingClientRect();
    drag = { id: el.dataset.hud, pid: e.pointerId, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2), w: r.width / innerWidth, h: r.height / innerHeight };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    e.preventDefault();
    const [x, y] = clampCenter((e.clientX - drag.dx) / innerWidth, (e.clientY - drag.dy) / innerHeight, drag.w, drag.h);
    Object.assign(entry(drag.id), { x, y }); paint();
  }, true);
  const endDrag = (e) => { if (drag && e.pointerId === drag.pid) { drag = null; mark(); select(sel); } };
  document.addEventListener('pointerup', endDrag, true); document.addEventListener('pointercancel', endDrag, true);
  // while editing, the driving buttons must not drive: the capture handler above stops their pointerdown
  $('heS').addEventListener('input', () => { if (!sel) return; entry(sel).s = +$('heS').value / 100; $('heSn').textContent = $('heS').value + '%'; tidy(sel); paint(); mark(); });
  $('heO').addEventListener('input', () => { if (!sel) return; entry(sel).o = Math.max(LIMITS.o[0], +$('heO').value / 100); $('heOn').textContent = $('heO').value + '%'; tidy(sel); paint(); });
  $('heShape').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !sel) return; entry(sel).shape = b.dataset.v; tidy(sel); paint(); select(sel); });
  $('heMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !sel) return; entry(sel).mode = b.dataset.v; tidy(sel); paint(); select(sel); });
  $('heVis').addEventListener('click', () => {
    if (!sel || ITEMS[sel].keep) return; const e = entry(sel);
    if (ITEMS[sel].off) e.show = !e.show; else e.hide = !e.hide;
    tidy(sel); paint(); select(sel); mark();
  });
  $('heReset').addEventListener('click', () => { if (!sel) return; delete L[sel]; paint(); select(sel); mark(); });
  $('heAll').addEventListener('click', () => { L = {}; paint(); select(null); mark(); });
  $('heCancel').addEventListener('click', () => closeEditor(false));
  $('heSave').addEventListener('click', () => closeEditor(true));
  return api;
}
