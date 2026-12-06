// Water balloon mode. The server runs this beside stepRace; clients only draw what it sends.
// A balloon flies in a straight line in track coordinates (s along, d across) in the direction it was aimed. It bounces off the side
// barriers, stays on the road and flies on until it hits someone or reaches the finish line. No homing (except a power-ups Seeker).
import { DAZE_TIME, HALF_W, finishS } from './core.js';
import { AIM_MAX } from './protocol.js';

export const BALLOON_SPEED = 26;  // m/s faster than the thrower
export const RELOAD = 7;          // seconds until the next balloon
export const RANGE = 45;          // m ahead that a bot looks for a target
export const KICK = 0.32;         // radians the hit kart is knocked off its line
const HIT_S = 1.3, HIT_D = 1.1;   // how close counts as a hit
const BOT_RANGE = 26, BOT_ERR = 3.5; // bots aim at where the target will be, give or take this many metres

const alive = (k) => !k.finished && !(k.fallen > 0) && !(k.ghost > 0);
export const BALLOON_R = 0.35, MAX_BALLOONS = 24; // radius (it bounces when its edge meets the barrier); oldest go first past the cap
export const SEEK_TURN = 9;                         // a Seeker turns at up to 4 x this many m/s of sideways speed per second as it homes in
// Where a balloon flying freely from d ends up between two walls at ±w: it folds back at each wall like light between mirrors.
// Clients use this to draw a balloon between snapshots without it passing through a barrier.
export function foldD(d, w) { const L = 2 * w, x = (((d + w) % (2 * L)) + 2 * L) % (2 * L); return (x <= L ? x : 2 * L - x) - w; }
// Move every balloon one tick: fly, home (Seekers), bounce off the barriers, hit. Returns hit events.
export function flyBalloons(race, tr, dt) {
  const events = [], K = race.karts, w = (tr.halfW || HALF_W) - BALLOON_R, fin = finishS(tr), keep = [];
  for (const b of race.balloons) {
    b.age += dt;
    const tg = b.target != null ? K[b.target] : null;
    if (tg && alive(tg)) { // Seeker: steer toward the target and keep up with it
      const want = Math.max(-14, Math.min(14, (tg.d - b.d) * 3)); b.vd += Math.max(-SEEK_TURN * 4 * dt, Math.min(SEEK_TURN * 4 * dt, want - b.vd));
      b.vs = Math.max(b.vs, tg.v + 8);
    }
    b.s += b.vs * dt; b.d += b.vd * dt;
    if (Math.abs(b.d) > w) { b.d = Math.sign(b.d) * (2 * w - Math.abs(b.d)); b.vd = -b.vd; if (Math.abs(b.d) > w) b.d = Math.sign(b.d) * w; } // off the barrier
    let hit = null;
    for (const q of K) {
      if (q.id === b.owner || !alive(q) || q.h > 0.8) continue; // a kart flying high goes over it
      if (Math.abs(q.s - b.s) < HIT_S && Math.abs(q.d - b.d) < HIT_D) { hit = q; break; }
    }
    if (hit) {
      if (hit.shieldT > 0) { hit.shieldT = 0; events.push({ type: 'block', id: hit.id, by: b.owner }); continue; } // power-ups shield
      hit.daze = DAZE_TIME;
      const side = Math.sign(b.vd) || (hit.d >= b.d ? 1 : -1); // knocked the way the balloon was going
      hit.psi += side * KICK; hit.v *= 0.93;
      events.push({ type: 'hit', id: hit.id, by: b.owner, side });
      continue;
    }
    if (b.s < fin && b.age < 400) keep.push(b); // on to the finish line
  }
  race.balloons = keep.length > MAX_BALLOONS ? keep.slice(keep.length - MAX_BALLOONS) : keep;
  return events;
}

export function startBalloons(race) {
  race.balloons = []; race.nextBalloon = 0; race.held = new Map();
  for (const k of race.karts) { k.balloon = 1; k.reload = 0; k.daze = 0; }
}

// The kart ahead a bot would go for: nearest, with sideways offset counting extra. -1 for none.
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

// Aim (radians from the kart's heading) that leads a target: where it will be when the balloon arrives, plus a miss of up to BOT_ERR
function botAim(k, q) {
  const gap = q.s - k.s, t = gap / BALLOON_SPEED;
  const dAt = q.d + q.v * Math.sin(q.psi) * t + (k.rng() * 2 - 1) * BOT_ERR;
  return Math.max(-AIM_MAX, Math.min(AIM_MAX, Math.atan2(dAt - k.d, gap) - k.psi));
}

// One tick. inputs: kart id -> input (with .throw and .aim). Returns events to send: { type: 'throw'|'hit', ... }.
export function stepBalloons(race, tr, dt, inputs) {
  const events = [], K = race.karts;
  for (const k of K) {
    if (!k.balloon) { k.reload -= dt; if (k.reload <= 0) { k.balloon = 1; k.reload = 0; } }
    let want = false, aim = 0;
    if (k.isBot) {
      if (k.balloon && race.time > 3 && alive(k)) {
        const t = pickTarget(race, k);
        if (t >= 0 && K[t].s - k.s < BOT_RANGE && Math.abs(K[t].d - k.d) < 2.5 && k.rng() < dt * 0.8) { want = true; aim = botAim(k, K[t]); }
      }
    } else {
      const inp = inputs?.get(k.id), pressed = !!inp?.throw;
      want = pressed && !race.held.get(k.id); aim = Math.max(-AIM_MAX, Math.min(AIM_MAX, inp?.aim || 0));
      race.held.set(k.id, pressed);
    }
    if (want && k.balloon && !(k.fallen > 0) && !k.finished) {
      k.balloon = 0; k.reload = RELOAD;
      const dir = k.psi + aim, v = Math.max(0, k.v); // thrown at BALLOON_SPEED relative to the kart, on top of the kart's own motion
      race.balloons.push({ id: ++race.nextBalloon, owner: k.id, s: k.s + 1.2, d: k.d, vs: v * Math.cos(k.psi) + BALLOON_SPEED * Math.cos(dir), vd: v * Math.sin(k.psi) + BALLOON_SPEED * Math.sin(dir), age: 0 });
      events.push({ type: 'throw', id: k.id });
    }
  }
  events.push(...flyBalloons(race, tr, dt));
  return events;
}
