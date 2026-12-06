// Online Bumpy Karts, seen from this device. No DOM here, so tests run it in Node.
// The server runs the real match (server/sumo.js). Here:
// - your own car runs at once from your own inputs (prediction), restarted from each snapshot with the inputs the server
//   has not used yet replayed on top, and any difference smoothed away;
// - the other cars are carried forward from their last snapshot to your car's moment by their velocity, so you see them
//   where they are now, not where they were a round trip ago;
// - your car bumps into those cars locally, so a hit is felt the moment it happens; the server's version wins a moment later.
import { createArena, driveCar, unpackCar, unpackMatch } from '../shared/arena.js';
import { C2S, S2C, TICK_HZ, INPUT_RESEND, packSumoIn, unpackSumoIn } from '../shared/protocol.js';

const H = 1 / TICK_HZ;
const HISTORY_MAX = 180;   // 1.5 s without an answer: stop running ahead and wait
const AHEAD_MAX = 36;      // others are carried forward at most 300 ms past their snapshot
const OWN_TAU = 0.05;      // seconds; a correction to your car is 95% gone after 150 ms
const OTHER_TAU = 0.08;    // softer for the others: their corrections are bigger and not yours
export const SNAP_OVER = 2.5; // metres; a bigger error (a new round, a fall) jumps straight to the server's answer
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const IDLE = { throttle: 0, steer: 0, dash: false };

// Your car bumping into another car that this device only knows roughly: the same impulse as the server's,
// but only your half of it, and the other car is not moved. Returns the closing speed, or 0 if they did not touch.
export function bumpOwn(c, o, S) {
  const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), min = S.CAR_R * 2;
  if (d >= min || d < 1e-6) return 0;
  const nx = dx / d, nz = dz / d, ma = c.dash > 0 ? S.DASH_MASS : 1, mb = o.dash > 0 ? S.DASH_MASS : 1, over = min - d;
  c.x -= nx * over * mb / (ma + mb); c.z -= nz * over * mb / (ma + mb);
  const rel = (o.vx - c.vx) * nx + (o.vz - c.vz) * nz;
  if (rel >= 0) return 0;
  const j = (-(1 + S.BOUNCE) * rel) / (1 / ma + 1 / mb);
  c.vx -= (j / ma) * nx; c.vz -= (j / ma) * nz;
  c.v = Math.max(-S.V_REV, Math.min(S.V_MAX + S.DASH_V, c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h)));
  if (j > 2 && ma <= mb) c.slide = ma === mb ? S.SLIDE * 0.6 : S.SLIDE;
  return -rel;
}

export class OnlineSumo {
  // start: the server's start message. me: our player id. link: what connect() returned.
  constructor(start, me, link) {
    this.game = 'bumpy'; this.link = link; this.startAt = start.startAt; this.roster = start.cars; this.results = null;
    const bots = start.bots | 0;
    this.A = createArena({ humans: start.cars.length - bots, bots, seed: start.seed, options: start.options }); // the same starting circle as the server
    this.S = this.A.cfg;
    this.myId = start.cars.find((r) => r.pid === me).id;
    this.own = { ...this.A.cars[this.myId] };            // your car at your moment (the newest input)
    this.ownOff = { x: 0, z: 0, h: 0 };                    // what is still being smoothed away
    this.othOff = new Map(this.A.cars.filter((c) => c.id !== this.myId).map((c) => [c.id, { x: 0, z: 0, h: 0 }]));
    this.base = null; this.pending = null;                 // the newest snapshot, and one waiting for the next frame
    this.hist = []; this.recent = []; this.seq = 0; this.ack = -1; this.acc = 0; this.dashT = 0;
    this.events = []; this.lastBump = new Map(); this.time = 0;
    this.last = 0; this.worst = 0; this.jumps = 0; // for checking the prediction
  }
  onMessage(m) {
    if (m.t === S2C.SNAP) this.pending = m; // used once per frame, the newest only
    else if (m.t === S2C.EV) {
      if (m.type === 'bump' && (m.a === this.myId || m.b === this.myId)) return; // your own bumps were already felt locally
      this.events.push(m); if (this.events.length > 40) this.events.shift();
    } else if (m.t === S2C.RESULTS) this.results = m;
  }
  takeEvents() { return this.events.splice(0); }

  // Where another car is k ticks after the newest snapshot (carried on by its velocity)
  otherAt(a, k) {
    const out = a[12] === 1, t = Math.min(k, AHEAD_MAX) * H;
    return { id: a[0], x: a[1] + a[4] * t, z: a[2] + a[5] * t, h: a[3], vx: a[4], vz: a[5], dash: Math.max(0, a[8] - t), out, fall: a[11] + (out ? t : 0) };
  }
  // Is the match live k ticks after the newest snapshot? (null: between rounds, nobody drives)
  liveAt(k) {
    const m = this.base.a;
    if (m.ph === 'play') return true;
    if (m.ph === 'count') return m.t + k * H >= -1e-9;
    return null;
  }
  // Your car, one tick, k ticks after the newest snapshot. feel: report a bump (only for new ticks, not replays)
  stepOwn(c, input, k, feel) {
    if (!this.base || c.out) return;
    const live = this.liveAt(k);
    if (live === null) return;
    driveCar(c, this.S, H, live ? input : IDLE, live);
    for (const a of this.base.c) {
      if (a[0] === this.myId || a[12] === 1) continue;
      const power = bumpOwn(c, this.otherAt(a, k), this.S);
      if (power > 0 && feel && (this.time - (this.lastBump.get(a[0]) ?? -1)) > 0.25) {
        this.lastBump.set(a[0], this.time);
        this.events.push({ type: 'bump', a: this.myId, b: a[0], power, local: true });
      }
    }
  }
  // A snapshot: restart your car from the server's and replay what it has not used yet
  reconcile(m) {
    const before = this.base ? this.drawnOthers() : null;
    this.base = m; this.ack = m.ack;
    while (this.hist.length && this.hist[0].seq <= m.ack) this.hist.shift();
    if (m.ack < 0) this.hist.length = 0;
    const old = this.own, k = unpackCar(m.c[this.myId], { ...old });
    this.hist.forEach((e, i) => this.stepOwn(k, e.input, i + 1, false));
    this.own = k;
    const o = this.ownOff, err = Math.hypot(old.x - k.x, old.z - k.z);
    this.last = err; this.worst = Math.max(this.worst, err);
    o.x += old.x - k.x; o.z += old.z - k.z; o.h = wrap(o.h + old.h - k.h);
    if (Math.hypot(o.x, o.z) > SNAP_OVER || old.out !== k.out) { o.x = o.z = o.h = 0; if (err > 0.05) this.jumps++; }
    if (!before) return;
    const after = this.drawnOthers();
    for (const [id, p] of before) {
      const q = after.get(id), off = this.othOff.get(id); if (!q || !off) continue;
      off.x += p.x - q.x; off.z += p.z - q.z; off.h = wrap(off.h + p.h - q.h);
      if (Math.hypot(off.x, off.z) > SNAP_OVER || p.out !== q.out) off.x = off.z = off.h = 0;
    }
  }
  drawnOthers() { const k = this.hist.length, out = new Map(); for (const a of this.base.c) if (a[0] !== this.myId) out.set(a[0], this.otherAt(a, k)); return out; }

  // One input per 120 Hz tick, sent every second tick together with the two before
  sendInputs(dt, input) {
    // a dash press is kept for a few ticks: a slow device sends many ticks at once and the server keeps only the newest few
    if (input.dash) this.dashT = Math.max(this.dashT, Math.floor((this.acc + dt) * TICK_HZ) + 6);
    for (this.acc += dt; this.acc >= H; this.acc -= H) {
      const packed = packSumoIn(++this.seq, { ...input, dash: this.dashT > 0 }); if (this.dashT > 0) this.dashT--;
      const inp = unpackSumoIn(packed).input; // exactly what the server will get
      this.recent.push(packed); if (this.recent.length > INPUT_RESEND) this.recent.shift();
      this.hist.push({ seq: this.seq, input: inp });
      if (this.hist.length > HISTORY_MAX) this.hist.shift(); // no answer for too long: stop running ahead
      else this.stepOwn(this.own, inp, this.hist.length, true);
      if (this.seq % 2 === 0) this.link.send(C2S.INPUT, { i: this.recent });
    }
  }
  // Hands off the controls, for when the page is hidden and stops sending
  release() { this.recent = [packSumoIn(++this.seq, IDLE)]; this.link.send(C2S.INPUT, { i: this.recent }); }

  // Move every car to where it should be drawn now
  update(dt, input) {
    this.time += dt;
    if (this.pending) { this.reconcile(this.pending); this.pending = null; }
    if (!this.base) return;
    if (!this.results) this.sendInputs(dt, input);
    const A = this.A, k = this.hist.length, S = this.S;
    unpackMatch(this.base.a, A);
    const live = this.liveAt(k);
    if (live !== null) { A.t += Math.min(k, AHEAD_MAX) * H; if (A.phase === 'count' && A.t >= 0) A.phase = 'play'; }
    if (A.phase === 'play' && A.t > S.SHRINK_AT) A.R = Math.max(S.R_MIN, A.R - S.SHRINK_RATE * Math.min(k, AHEAD_MAX) * H); // the ring at your moment
    const f = Math.exp(-dt / OTHER_TAU);
    for (const a of this.base.c) {
      const c = A.cars[a[0]];
      if (a[0] === this.myId) continue;
      unpackCar(a, c);
      const p = this.otherAt(a, k), off = this.othOff.get(a[0]);
      off.x *= f; off.z *= f; off.h *= f;
      c.x = p.x + off.x; c.z = p.z + off.z; c.h = wrap(p.h + off.h); c.fall = p.fall;
    }
    const mine = A.cars[this.myId], o = this.ownOff, g = Math.exp(-dt / OWN_TAU);
    o.x *= g; o.z *= g; o.h *= g;
    Object.assign(mine, this.own, { id: this.myId, isBot: false, rng: mine.rng });
    if (mine.out) { const t = Math.min(k, AHEAD_MAX) * H; mine.x += mine.vx * t; mine.z += mine.vz * t; mine.fall += t; } // falling: no prediction, carried on like the others
    mine.x += o.x; mine.z += o.z; mine.h = wrap(mine.h + o.h);
  }
  stats() { return { ping: this.link.clock?.rtt ?? 0, ahead: this.hist.length * 1000 / TICK_HZ, last: this.last, worst: this.worst, jumps: this.jumps }; }
}
