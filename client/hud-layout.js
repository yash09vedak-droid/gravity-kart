// Phone HUD layouts (v1.43.0): where each button and panel sits, its size, transparency and shape, as the player set them
// in "Customize controls". Pure maths and storage, no screen code, so it can be tested in node. Phones only: the PC never
// loads a layout. A position is the item's centre as a share of the screen (0..1), so one layout fits small and big phones.

// Every item the editor can change. kind: 'btn' (a round touch button: can change shape) or 'panel' (a HUD box).
// keep: can't be hidden (steering, brake and the menu must stay reachable). modes: optional display modes.
export const ITEMS = {
  tL: { label: 'Steer left', kind: 'btn', keep: true },
  tR: { label: 'Steer right', kind: 'btn', keep: true },
  tB: { label: 'Brake', kind: 'btn', keep: true },
  tT: { label: 'Tuck', kind: 'btn' },
  tBk: { label: 'Look back', kind: 'btn' },
  tLv: { label: 'Set straight (tilt)', kind: 'btn' },
  tH: { label: 'Water balloon', kind: 'btn' },
  tBo: { label: 'Boost', kind: 'btn' },
  emoTgl: { label: 'Emotes', kind: 'btn' },
  tools: { label: 'Menu ☰', kind: 'panel', keep: true },
  hpos: { label: 'Position and time', kind: 'panel' },
  hot: { label: 'Overtakes', kind: 'panel', off: true }, // off: hidden on phones unless switched on
  hspd: { label: 'Speed', kind: 'panel' },
  board: { label: 'Standings', kind: 'panel', modes: ['near', 'full'] },
  phys: { label: 'Air drag and slipstream', kind: 'panel' },
  mini: { label: 'Map', kind: 'panel', off: true },
  mirror: { label: 'Rear-view mirror', kind: 'panel', off: true }, // off: hidden on phones unless switched on (it draws the track a second time)
  mom: { label: 'Momentum bar', kind: 'panel' },
};
export const SHAPES = { circle: '50%', rounded: '24%', square: '8px' };
export const LIMITS = { s: [0.5, 1.6], o: [0.2, 1] };

const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);

// A clean entry: { x, y } only when moved, s (size) 0.5..1.6, o (opacity) 0.2..1, shape, hide, mode. Unknown keys dropped.
export function cleanEntry(id, e = {}) {
  const it = ITEMS[id]; if (!it || !e || typeof e !== 'object') return null;
  const out = {};
  if (e.x != null && e.y != null) { out.x = num(e.x, 0, 1, 0.5); out.y = num(e.y, 0, 1, 0.5); }
  if (e.s != null) out.s = num(e.s, ...LIMITS.s, 1);
  if (e.o != null) out.o = num(e.o, ...LIMITS.o, 1);
  if (it.kind === 'btn' && SHAPES[e.shape]) out.shape = e.shape;
  if (e.hide && !it.keep) out.hide = true;
  if (e.show && it.off) out.show = true;
  if (it.modes && it.modes.includes(e.mode)) out.mode = e.mode;
  return Object.keys(out).length ? out : null;
}
export function cleanLayout(L = {}) {
  const out = {};
  for (const id of Object.keys(ITEMS)) { const e = cleanEntry(id, L?.[id]); if (e) out[id] = e; }
  return out;
}

// Keep an item's centre where the whole item stays on screen, clear of the edges by `pad` (a share of the screen).
// w, h: the item's size as a share of the screen width and height (already scaled).
export function clampCenter(x, y, w, h, pad = 0.01) {
  const hx = Math.min(0.5, w / 2 + pad), hy = Math.min(0.5, h / 2 + pad);
  return [Math.max(hx, Math.min(1 - hx, x)), Math.max(hy, Math.min(1 - hy, y))];
}

// The inline style for one item (null entry: back to the stylesheet). vw, vh: the screen size in CSS pixels.
// A moved item is placed by its centre: left/top + translate(-50%,-50%), with its stylesheet transform switched off.
export function styleFor(id, e, vw, vh) {
  const st = { left: '', top: '', right: '', bottom: '', transform: '', translate: '', scale: '', opacity: '', borderRadius: '' };
  if (!e) return st;
  if (e.x != null) { Object.assign(st, { left: Math.round(e.x * vw) + 'px', top: Math.round(e.y * vh) + 'px', right: 'auto', bottom: 'auto', transform: 'none', translate: '-50% -50%' }); }
  if (e.s != null && e.s !== 1) st.scale = String(e.s);
  if (e.o != null && e.o !== 1) st.opacity = String(e.o);
  if (e.shape) st.borderRadius = SHAPES[e.shape];
  return st;
}

// Pairs of items whose boxes overlap (boxes: { id: { l, t, r, b } } in pixels). Used to glow red in the editor.
export function overlapPairs(boxes, slack = 2) {
  const ids = Object.keys(boxes), out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = boxes[ids[i]], b = boxes[ids[j]];
    if (a.l < b.r - slack && b.l < a.r - slack && a.t < b.b - slack && b.t < a.b - slack) out.push([ids[i], ids[j]]);
  }
  return out;
}

// Storage: one layout per game, on this device.
const KEY = (game) => `gk-hud-${game}`;
export function loadLayout(game, store = globalThis.localStorage) {
  try { return cleanLayout(JSON.parse(store?.getItem(KEY(game)) || '{}')); } catch { return {}; }
}
export function saveLayout(game, L, store = globalThis.localStorage) {
  const c = cleanLayout(L);
  try { if (Object.keys(c).length) store?.setItem(KEY(game), JSON.stringify(c)); else store?.removeItem(KEY(game)); } catch {}
  return c;
}
