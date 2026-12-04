// Water balloon mode. The server runs this beside stepRace; clients only draw what it sends.
// A balloon flies down the track in track coordinates (s along, d across), so it needs no real physics.
import { DAZE_TIME } from './core.js';

export const BALLOON_SPEED = 26;  // m/s faster than the thrower
export const BALLOON_LIFE = 2.4;  // seconds in the air
export const RELOAD = 7;          // seconds until the next balloon
export const RANGE = 45;          // m ahead that a throw looks for a target
const HIT_S = 1.3, HIT_D = 1.1;   // how close counts as a hit
const HOME = 6;                   // m/s the balloon can steer sideways towards its target
const BOT_RANGE = 26;

const alive = (k) => !k.finished && !(k.fallen > 0) && !(k.ghost > 0);

export function startBalloons(race) {
  race.balloons = []; race.nextBalloon = 0; race.held = new Map();
  for (const k of race.karts) { k.balloon = 1; k.reload = 0; k.daze = 0; }
}

// The kart ahead that a throw from k would go for: nearest, with sideways offset counting extra. -1 for none.
function pickTarget(race, k) {
  let best = -1, bestScore = Infinity;
  for (const q of race.karts) {
    if (q === k || !alive(q)) continue;
    const gap = q.s - k.s, side = Math.abs(q.d - k.d);
    if (gap < 1 || gap > RANGE || side > 4) continue;
    const score = gap + 6 * side;
    if (score < bestScore) { bestScore = score; best = q.id; }
  }
  return best;
}

// One tick. inputs: kart id -> input (with .throw). Returns events to send: { type: 'throw'|'hit', ... }.
export function stepBalloons(race, tr, dt, inputs) {
  const events = [], K = race.karts;
  for (const k of K) {
    if (!k.balloon) { k.reload -= dt; if (k.reload <= 0) { k.balloon = 1; k.reload = 0; } }
    let want = false;
    if (k.isBot) {
      if (k.balloon && race.time > 3 && alive(k)) {
        const t = pickTarget(race, k);
        if (t >= 0 && K[t].s - k.s < BOT_RANGE && Math.abs(K[t].d - k.d) < 2.2 && k.rng() < dt * 0.8) want = true;
      }
    } else {
      const pressed = !!inputs?.get(k.id)?.throw;
      want = pressed && !race.held.get(k.id);
      race.held.set(k.id, pressed);
    }
    if (want && k.balloon && !(k.fallen > 0) && !k.finished) {
      k.balloon = 0; k.reload = RELOAD;
      const target = pickTarget(race, k);
      race.balloons.push({ id: ++race.nextBalloon, owner: k.id, target, s: k.s + 1.2, d: k.d, vs: Math.max(0, k.v) + BALLOON_SPEED, age: 0 });
      events.push({ type: 'throw', id: k.id, target });
    }
  }
  const keep = [];
  for (const b of race.balloons) {
    b.age += dt; b.s += b.vs * dt;
    if (b.target >= 0) { const q = K[b.target]; b.d += Math.max(-HOME * dt, Math.min(HOME * dt, q.d - b.d)); }
    let hit = null;
    for (const q of K) {
      if (q.id === b.owner || !alive(q)) continue;
      if (Math.abs(q.s - b.s) < HIT_S && Math.abs(q.d - b.d) < HIT_D) { hit = q; break; }
    }
    if (hit) { hit.daze = DAZE_TIME; events.push({ type: 'hit', id: hit.id, by: b.owner }); continue; }
    if (b.age < BALLOON_LIFE && b.s < tr.len) keep.push(b);
  }
  race.balloons = keep;
  return events;
}
