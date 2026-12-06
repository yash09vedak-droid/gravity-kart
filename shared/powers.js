// Power-ups mode (inspired by combat racers like Blur, with our own water-park powers). The server runs this beside stepRace;
// clients only draw what it sends. Rows of pickup pads sit across the road; drive over one to hold its power (one at a time),
// press the throw button (E / 💦) to use it. Bots collect and use powers too.
import { BOOST_TIME, DAZE_TIME, HALF_W, finishS, makeRng } from './core.js';
import { AIM_MAX } from './protocol.js';
import { BALLOON_SPEED, flyBalloons } from './balloons.js';
import { OIL_LIFE, OIL_TIME } from './oil.js';

export const POWERS = [
  { id: 'seeker', color: '#e8413c', icon: '🎯', name: 'Seeker', tip: 'a homing balloon for the racer ahead' },
  { id: 'triple', color: '#2f8fe0', icon: '💦', name: 'Triple splash', tip: 'three balloons, aim with the mouse' },
  { id: 'shock', color: '#f08a24', icon: '💥', name: 'Shockwave', tip: 'knocks back everyone close to you' },
  { id: 'zap', color: '#7b4fe0', icon: '⚡', name: 'Zap', tip: 'three zap domes ahead of the leader' },
  { id: 'slick', color: '#33363b', icon: '🛢', name: 'Slick', tip: 'drops oil behind you' },
  { id: 'tailwind', color: '#22b8a8', icon: '💨', name: 'Tailwind', tip: 'a burst of speed' },
  { id: 'shield', color: '#3fa34d', icon: '🛡', name: 'Shield', tip: 'blocks the next hit' },
];
export const PAD_ROWS = 5, PAD_FIRST = 90, PAD_LAST = 120, PAD_RESPAWN = 5; // five rows of pads spread over the whole track (any length); a taken pad comes back after 5 s
const PAD_S = 1.6, PAD_D = 1.3;                  // how close counts as driving over a pad
export const SHIELD_TIME = 12, SHOCK_R = 9, SHOCK_SIDE = 5; // shield lasts 12 s; shockwave reaches 9 m along and 5 m across
export const ZAP_ARM = 0.8, ZAP_LIFE = 5, ZAP_R = 1.6;     // a zap dome arms after 0.8 s, lasts 5 s, hits within 1.6 m
const SLICK_S = 1.8, SLICK_D = 1.4, TAIL_TIME = BOOST_TIME * 1.5;
const alive = (k) => !k.finished && !(k.fallen > 0) && !(k.ghost > 0);

// The pads: the same on the server and every client (seeded by the track), so only which are taken goes over the network.
export function makePads(tr) {
  const fin = finishS(tr), w = tr.halfW || HALF_W, rng = makeRng(Math.round(tr.len)), lanes = w < 3 ? [-0.45, 0.45] : [-0.6, 0, 0.6], pads = [];
  const span = Math.max(0, fin - PAD_LAST - PAD_FIRST);
  for (let r = 0; r < PAD_ROWS; r++) {
    const s = PAD_FIRST + (span * r) / (PAD_ROWS - 1), kinds = POWERS.map((_, i) => i); // a different mix each row: pick your lane for the power you want
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; } // Fisher-Yates: the same on every browser and the server (sort with a random comparator is not)
    lanes.forEach((f, i) => pads.push({ id: pads.length, s, d: f * w, kind: kinds[i], t: 0 }));
  }
  return pads;
}
export function startPowers(race, tr) {
  race.balloons = []; race.nextBalloon = 0; race.slicks = []; race.nextSlick = 0; race.zaps = []; race.nextZap = 0; race.held = new Map();
  race.pads = makePads(tr);
  for (const k of race.karts) { k.power = -1; k.shieldT = 0; k.balloon = 0; k.daze = 0; k.oil = 0; k.powerAt = 0; }
}
const ahead = (race, k, range) => { let best = null; for (const q of race.karts) { if (q === k || !alive(q)) continue; const g = q.s - k.s; if (g > 1 && g < range && (!best || g < best.s - k.s)) best = q; } return best; };
const leader = (race) => race.karts.filter(alive).reduce((a, q) => (!a || q.s > a.s ? q : a), null);
// a hit that a shield can block; returns false (and uses the shield up) when blocked
function strike(k, events, by) { if (k.shieldT > 0) { k.shieldT = 0; events.push({ type: 'block', id: k.id, by }); return false; } return true; }

function use(race, tr, k, aim, events) {
  const P = POWERS[k.power].id; k.power = -1; events.push({ type: 'use', id: k.id, kind: POWERS.findIndex((x) => x.id === P) });
  const v = Math.max(0, k.v), throwAt = (dir, target = null) => race.balloons.push({ id: ++race.nextBalloon, owner: k.id, s: k.s + 1.2, d: k.d,
    vs: v * Math.cos(k.psi) + BALLOON_SPEED * Math.cos(dir), vd: v * Math.sin(k.psi) + BALLOON_SPEED * Math.sin(dir), age: 0, target });
  if (P === 'seeker') { const t = ahead(race, k, 150); throwAt(k.psi, t ? t.id : null); }
  else if (P === 'triple') for (const a of [-0.12, 0, 0.12]) throwAt(k.psi + aim + a);
  else if (P === 'shock') {
    const hit = [];
    for (const q of race.karts) {
      if (q === k || !alive(q) || Math.abs(q.s - k.s) > SHOCK_R || Math.abs(q.d - k.d) > SHOCK_SIDE) continue;
      if (!strike(q, events, k.id)) continue;
      const side = q.d >= k.d ? 1 : -1; q.psi += side * 0.35; q.d += side * 0.4; q.v *= 0.9; q.daze = Math.max(q.daze, 1.2); hit.push(q.id);
    }
    events.push({ type: 'shock', id: k.id, hits: hit });
  } else if (P === 'zap') {
    const L = leader(race), base = L && L !== k ? L : k, w = (tr.halfW || HALF_W) - 1;
    for (const ds of [35, 60, 85]) race.zaps.push({ id: ++race.nextZap, owner: k.id, s: base.s + ds, d: Math.max(-w, Math.min(w, base.d + (k.rng() * 2 - 1) * 2.2)), age: 0 });
  } else if (P === 'slick') race.slicks.push({ id: ++race.nextSlick, owner: k.id, s: k.s - 2.2, d: k.d, age: 0 });
  else if (P === 'tailwind') k.boostT = TAIL_TIME;
  else if (P === 'shield') k.shieldT = SHIELD_TIME;
}

// When a bot uses what it holds: a short think, then when it is worth it
function botWants(race, tr, k) {
  if (race.time - k.powerAt < 0.8 || k.rng() > 0.25) return null;
  const P = POWERS[k.power].id, t = ahead(race, k, 150);
  if (P === 'seeker') return t ? 0 : null;
  if (P === 'triple') { const n = ahead(race, k, 28); return n && Math.abs(n.d - k.d) < 3 ? Math.max(-AIM_MAX, Math.min(AIM_MAX, Math.atan2(n.d - k.d, n.s - k.s) - k.psi)) : null; }
  if (P === 'shock') return race.karts.some((q) => q !== k && alive(q) && Math.abs(q.s - k.s) < 6 && Math.abs(q.d - k.d) < 3.5) ? 0 : null;
  if (P === 'slick') return race.karts.some((q) => q !== k && alive(q) && k.s - q.s > 3 && k.s - q.s < 16 && Math.abs(q.d - k.d) < 2.5) ? 0 : null;
  if (P === 'zap') return leader(race) !== k ? 0 : null;
  return 0; // tailwind and shield: straight away
}

// One tick. inputs: kart id -> input (with .throw and .aim). Returns events for the clients.
export function stepPowers(race, tr, dt, inputs) {
  const events = [], K = race.karts;
  for (const pd of race.pads) if (pd.t > 0) pd.t = Math.max(0, pd.t - dt);
  for (const k of K) {
    if (k.shieldT > 0) k.shieldT = Math.max(0, k.shieldT - dt);
    if (!alive(k)) continue;
    if (k.power < 0 && !(k.h > 0.6)) for (const pd of race.pads) { // pick up
      if (pd.t > 0 || Math.abs(k.s - pd.s) > PAD_S || Math.abs(k.d - pd.d) > PAD_D) continue;
      k.power = pd.kind; k.powerAt = race.time; pd.t = PAD_RESPAWN; events.push({ type: 'pick', id: k.id, kind: pd.kind, pad: pd.id }); break;
    }
    let aim = null;
    if (k.isBot) { if (k.power >= 0 && race.time > 2) aim = botWants(race, tr, k); }
    else { const inp = inputs?.get(k.id), pressed = !!inp?.throw; if (pressed && !race.held.get(k.id)) aim = Math.max(-AIM_MAX, Math.min(AIM_MAX, inp?.aim || 0)); race.held.set(k.id, pressed); }
    if (aim !== null && k.power >= 0 && race.time > 0) use(race, tr, k, aim, events);
  }
  events.push(...flyBalloons(race, tr, dt));
  // zap domes: arm, then slow and daze whoever drives into one (a kart flying over is safe)
  for (const z of race.zaps) z.age += dt;
  race.zaps = race.zaps.filter((z) => z.age < ZAP_LIFE);
  for (const z of race.zaps) {
    if (z.age < ZAP_ARM || z.used) continue;
    const q = K.find((x) => alive(x) && !(x.h > 0.6) && Math.abs(x.s - z.s) < ZAP_R && Math.abs(x.d - z.d) < ZAP_R);
    if (!q) continue; z.used = true;
    if (strike(q, events, z.owner)) { q.v *= 0.72; q.daze = Math.max(q.daze, DAZE_TIME * 0.6); events.push({ type: 'zapped', id: q.id, by: z.owner }); }
  }
  race.zaps = race.zaps.filter((z) => !z.used);
  // slicks: as in oil mode
  for (const sl of race.slicks) sl.age += dt;
  race.slicks = race.slicks.filter((sl) => sl.age < OIL_LIFE && !sl.used);
  for (const k of K) {
    if (!alive(k) || k.h > 0.05) continue;
    for (const sl of race.slicks) {
      if ((sl.owner === k.id && sl.age < 1.5) || Math.abs(k.s - sl.s) > SLICK_S || Math.abs(k.d - sl.d) > SLICK_D) continue;
      if (!(k.oil > 0.1)) { if (!strike(k, events, sl.owner)) { sl.used = true; break; } k.psi += (k.d >= sl.d ? 1 : -1) * 0.06; events.push({ type: 'oiled', id: k.id, by: sl.owner }); }
      k.oil = OIL_TIME; break;
    }
  }
  return events;
}
// What the server sends each snapshot for this mode (besides balloons and slicks)
export const packPowers = (race) => ({
  pw: race.karts.map((k) => [k.power, Math.round((k.shieldT || 0) * 10) / 10]),
  pt: race.pads.filter((p) => p.t > 0).map((p) => p.id),
  z: race.zaps.map((z) => [z.id, Math.round(z.s * 100) / 100, Math.round(z.d * 100) / 100, Math.round(z.age * 10) / 10]),
});
