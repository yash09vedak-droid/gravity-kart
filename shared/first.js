// v1.80.0: the first race of a new player (Gravity Karts, Hillside). Pure logic, no screen: which tip to show and when, how hard the
// bots are, and the level a player continues at. Numbers come from simulated beginners (slow, jerky steering, no tucking):
// against bot level 1 with steering assist they finish 2nd to 3rd; against level 7 (the usual default) always last.
export const FIRST = { track: 0, bots: 5, level: 1 };

// Where on Hillside each control is useful, in metres: the start is straight, the first hard bend begins at about 320 m.
// tuck and brake get a second chance further down for players who missed the first.
export const TIPS = [
  { id: 'steer', from: -Infinity, to: 90 },
  { id: 'tuck', from: 95, to: 215 },
  { id: 'brake', from: 285, to: 390 },
  { id: 'tuck', from: 612, to: 668 },
  { id: 'brake', from: 676, to: 735 },
];
export const NEED = { steer: 0.6, tuck: 0.8, brake: 0.3 }; // seconds of use before a tip counts as done
const PRAISE = 0.9; // a done tip stays this long, ticked off

export const newTips = () => ({ held: { steer: 0, tuck: 0, brake: 0 }, done: {}, praise: null });
// One frame. s: metres down the track, time: race time (below 0 = countdown), used: { steer, tuck, brake } true while pressed.
// Returns { id, ok } or null.
export function tipAt(T, s, time, used, dt) {
  if (T.praise) { T.praise.t -= dt; if (T.praise.t > 0) return { id: T.praise.id, ok: true }; T.praise = null; }
  if (time > 0) for (const id of Object.keys(NEED)) { // using a control early counts too: no tip for something you already do
    if (T.done[id] || !used[id]) continue;
    T.held[id] += dt;
    if (T.held[id] >= NEED[id]) { T.done[id] = true; if (T.now === id) { T.praise = { id, t: PRAISE }; T.now = null; return { id, ok: true }; } }
  }
  const w = TIPS.find((t) => !T.done[t.id] && s >= t.from && s < t.to);
  T.now = w ? w.id : null; return w ? { id: w.id, ok: false } : null;
}

// Bot level after the first race. place: 1 = won; 0 = left before the end.
export const nextLevel = (place) => (place === 1 ? 4 : place === 2 || place === 3 ? 3 : 2);

// The next kart to earn: the cheapest one not owned yet. Returns { id, name, price, left, share } or null when all are owned.
export function nextKart(karts, owned, coins) {
  const has = new Set(owned), k = karts.filter((x) => x.price > 0 && !has.has(x.id) && !has.has('kart:' + x.id)).sort((a, b) => a.price - b.price)[0];
  if (!k) return null; const c = Math.max(0, coins | 0);
  return { id: k.id, name: k.name, price: k.price, left: Math.max(0, k.price - c), share: Math.min(1, c / k.price) };
}

// Solo races: a kart that ended up sideways or against a wall can lose all its speed, and on this slope steering alone does not free it.
// After 2.5 s of hardly moving or facing away from downhill it is set straight in the middle of the road with a small push.
const STUCK_V = 4, STUCK_TURN = 1.3, STUCK_T = 2.5;
export function rescue(k, time, dt) {
  const stuck = time > 5 && !k.finished && !k.crash && !(k.fallen > 0) && !k.fly && (Math.abs(k.v) < STUCK_V || Math.cos(k.psi) < Math.cos(STUCK_TURN));
  k.stuckT = stuck ? (k.stuckT || 0) + dt : 0; if (k.stuckT < STUCK_T) return false;
  k.stuckT = 0; Object.assign(k, { d: k.laneC ?? 0, psi: 0, yaw: 0, steer: 0, brake: 0, tuck: 0, tip: 0, v: 7, ghost: 1.5 }); return true;
}
