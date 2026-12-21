// Connection to the game server: time sync, prediction and interpolation. No DOM here, so tests run it in Node.
import { wsUrl } from './which-game.js';
import { trackFor, createRace, makeKart, unpackKart, predictKart, LANE_W, wrapAngle } from '../shared/core.js';
import { C2S, S2C, TICK_HZ, SNAP_EVERY, COUNTDOWN_MS, INPUT_RESEND, msg, parse, clockNow, tickTime, packInput, unpackInput } from '../shared/protocol.js';

const PING_MS = 2000, PING_SAMPLES = 5, FIRST_PING_GAP = 150;

// Server time, from the median offset of the last 5 pings
export class ClockSync {
  constructor(now = clockNow) { this.now = now; this.samples = []; this.offset = 0; this.rtt = 0; }
  add(sent, server, received = this.now()) {
    this.rtt = received - sent;
    this.samples.push(server - (sent + received) / 2);
    if (this.samples.length > PING_SAMPLES) this.samples.shift();
    this.offset = [...this.samples].sort((a, b) => a - b)[this.samples.length >> 1];
  }
  serverNow() { return this.now() + this.offset; }
}

export function connect(onMessage, onClose, { url, now = clockNow } = {}) {
  const target = url || wsUrl();
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target);
    const clock = new ClockSync(now);
    const send = (t, data) => { if (ws.readyState === WebSocket.OPEN) ws.send(msg(t, data)); };
    const ping = () => send(C2S.PING, { ping: now() });
    let open = false, closed = false, pings = [];
    const stopPings = () => { for (const p of pings) { clearTimeout(p); clearInterval(p); } pings = []; };
    const timer = setTimeout(() => ws.close(), 6000);
    ws.onopen = () => {
      open = true; clearTimeout(timer);
      // a quick burst so the clock is good before the first race, then a steady beat
      pings = Array.from({ length: PING_SAMPLES }, (_, i) => setTimeout(ping, i * FIRST_PING_GAP));
      pings.push(setInterval(ping, PING_MS));
      resolve({ send, clock, close: () => { closed = true; stopPings(); ws.close(); } });
    };
    ws.onmessage = (e) => {
      const m = parse(e.data);
      if (!m || closed) return;
      if (m.t === S2C.PONG) clock.add(m.ping, m.server); else onMessage(m);
    };
    ws.onclose = () => { clearTimeout(timer); stopPings(); if (!open) reject(new Error('no server')); else if (!closed) onClose(); };
  });
}

// ---------- interpolation ----------
const KEEP = 10;                       // snapshots kept (half a second)
const DELAY_MIN = 100, DELAY_MAX = 150; // how far behind the newest data karts are drawn, ms
const LAG_WINDOW = 40;                 // arrivals used to judge latency and jitter (2 s)
const SLEW = 0.1;                      // the drawing clock speeds up or slows down by at most 10%
const BLEND = [1, 2, 3, 4];            // s, d, psi, v in a packed kart; the rest comes from the newer snapshot

// The drawing time trails the *arrival* of snapshots, not the server clock: with 100 ms of lag,
// "server time minus 100 ms" would ask for snapshots that have not arrived yet.
export class Interpolator {
  constructor() { this.snaps = []; this.lags = []; this.base = null; this.delay = DELAY_MIN; this.want = { base: 0, delay: DELAY_MIN }; this.last = 0; this.time = -Infinity; this.starved = false; }
  push(time, karts, now) {
    const newest = this.snaps[this.snaps.length - 1];
    if (newest && time <= newest.time) return;
    this.snaps.push({ time, k: karts });
    if (this.snaps.length > KEEP) this.snaps.shift();
    this.lags.push(now - time);
    if (this.lags.length > LAG_WINDOW) this.lags.shift();
    const sorted = [...this.lags].sort((a, b) => a - b);
    const jitter = sorted[Math.floor((sorted.length - 1) * 0.95)] - sorted[0];
    // enough delay to cover one snapshot gap plus the jitter
    this.want = { base: sorted[0], delay: Math.max(DELAY_MIN, Math.min(DELAY_MAX, 1000 * SNAP_EVERY / TICK_HZ + 10 + jitter)) };
  }
  sample(now) {
    const S = this.snaps;
    if (!S.length) return null;
    const step = this.base === null ? Infinity : Math.max(0, now - this.last) * SLEW;
    const toward = (x, goal) => (Math.abs(goal - x) > 500 || step === Infinity ? goal : x + Math.max(-step, Math.min(step, goal - x)));
    this.base = toward(this.base ?? this.want.base, this.want.base);
    this.delay = toward(this.delay, this.want.delay);
    this.last = now;
    this.time = Math.max(this.time, now - this.base - this.delay); // never runs backwards
    const t = this.time;
    this.starved = t > S[S.length - 1].time;
    if (this.starved) return { time: t, k: S[S.length - 1].k };
    let i = S.length - 1;
    while (i > 0 && S[i - 1].time >= t) i--;
    const b = S[i], a = S[i - 1];
    if (!a || t >= b.time) return { time: t, k: b.k };
    const f = Math.max(0, (t - a.time) / (b.time - a.time));
    return { time: t, k: b.k.map((q, n) => { const out = q.slice(); for (const j of BLEND) out[j] = a.k[n][j] + (j === 3 ? wrapAngle(q[j] - a.k[n][j]) : q[j] - a.k[n][j]) * f; return out; }) };
  }
}

// ---------- prediction of your own kart ----------
const H = 1 / TICK_HZ;
export const GO_TICK = (() => { let n = 0; for (let t = -COUNTDOWN_MS / 1000; t < 0; n++) t += H; return n; })(); // first moving tick, as stepRace counts it
const HISTORY_MAX = 180;     // 1.5 s without an answer: stop running ahead and wait
const SMOOTH_TAU = 0.045;    // seconds; a correction is 96% gone after 150 ms
export const SNAP_OVER = 3;  // metres; a bigger error jumps straight to the server's answer
const DRAWN = ['v', 'steer', 'brake', 'tuck', 'assist', 'tip', 'fallen', 'fallSide', 'ghost', 'slip', 'yaw', 'sliding', 'wallHit', 'balloon', 'daze', 'boosts', 'boostT', 'oil', 'oils', 'h', 'vy', 'out', 'wall', 'rubShow', 'burst', 'tyT', 'tyW', 'att', 'attV', 'fly', 'crash', 'landN', 'landMis', 'landLoss', 'landDist']; // what gets copied onto the drawn kart (v1.70.5: + the air pitch, the flight flag and the ski crash, so tilt, the level meter and the crash show online; v1.70.6: + the landing, for the landing text and the jump-distance pop-up)
const LAND_SAME = 30; // ticks (0.25 s); a landing this close to one already counted is that landing replayed, not a new one

// Runs your kart from your own inputs at once. Each snapshot restarts it from the server's version
// and replays the inputs the server has not used yet.
export class Predictor {
  constructor(kart, tune, track = trackFor(0)) {
    this.tune = tune; this.track = track; this.kart = { ...kart }; this.o = {};
    this.history = []; this.tick = 0; this.ready = false;
    this.off = { s: 0, d: 0, psi: 0 };     // what is still being smoothed away
    this.last = 0; this.worst = 0; this.jumps = 0; // for the debug overlay
    this.landTick = -1e9;                  // v1.70.6: tick of the last landing counted
  }
  step(k, input) {
    if (++this.tick < GO_TICK) return;
    if (this.tick === GO_TICK) k.v = 3.5;
    const n = k.landN;
    predictKart(k, this.track, this.tune, H, input, this.o);
    if (k.landN !== n) { // a landing: count it once, even though each snapshot replays it
      if (Math.abs(this.tick - this.landTick) <= LAND_SAME) k.landN = n;
      else this.landTick = this.tick;
    }
  }
  // A new local input tick
  push(tick, input) {
    this.history.push({ tick, input });
    if (this.history.length > HISTORY_MAX) { this.history.shift(); return; }
    if (this.ready) this.step(this.kart, input);
  }
  // The server's version of your kart after its tick `serverTick`, having used your inputs up to `ack`
  reconcile(packed, serverTick, ack) {
    const old = this.kart, k = unpackKart(packed, { ...old });
    while (this.history.length && this.history[0].tick <= ack) this.history.shift();
    if (ack < 0) this.history.length = 0; // the server has not heard from us yet
    const ahead = this.tick;
    this.tick = serverTick;
    const wall = old.wallHit; // replayed wall hits were already felt once
    for (const e of this.history) this.step(k, e.input);
    k.wallHit = wall; this.kart = k;
    if (!this.ready) { this.ready = true; return; }
    // compare the two at the same moment: the new kart may be a tick or more ahead of or behind the old one
    const shift = (this.tick - ahead) * H * (ahead >= GO_TICK ? old.v : 0);
    const err = Math.hypot(k.s - shift - old.s, k.d - old.d);
    this.last = err; this.worst = Math.max(this.worst, err);
    const off = this.off;
    off.s += old.s - k.s; off.d += old.d - k.d; off.psi += wrapAngle(old.psi - k.psi);
    if (Math.hypot(off.s, off.d) > SNAP_OVER || (k.fallen > 0) !== (old.fallen > 0)) { off.s = off.d = off.psi = 0; this.jumps++; }
  }
  // Write the kart as it should be drawn into `out`
  draw(dt, out) {
    const f = Math.exp(-dt / SMOOTH_TAU), off = this.off, k = this.kart;
    off.s *= f; off.d *= f; off.psi *= f;
    for (const key of DRAWN) out[key] = k[key];
    out.s = k.s + off.s; out.d = k.d + off.d; out.psi = k.psi + off.psi;
  }
  get time() { return (this.tick - GO_TICK) * H; } // race time of the predicted kart
}

// ---------- the other karts, carried forward to your own kart's moment ----------
// Your kart runs ahead of the server by about one round trip. Others drawn from old snapshots would look
// that much behind you, so each snapshot restarts them from the server's state and runs them on to your tick.
// Nobody's controls are visible, so each kart keeps the steer, brake and tuck its snapshot showed.
export const EXTRAP_MAX = 60;       // ticks (500 ms) past the newest snapshot; with no news for longer, others wait
const OTHER_TAU = 0.08;      // seconds; softer than your own kart: these corrections are bigger and not yours
const SEEN_JUMP = 0.05;      // metres; a smaller jump is not worth counting

export class Extrapolator {
  // race: where the kart objects are, for the starting grid. brain: optional (kart, entry) called before each step.
  constructor(race, myId, tune, { brain = null, track = trackFor(0) } = {}) {
    this.tune = tune; this.track = track; this.brain = brain; this.myId = myId;
    this.list = new Map(); // kart id -> { kart (at this.tick), off (still being smoothed away), o (scratch) }
    for (const k of race.karts) if (k.id !== myId) this.list.set(k.id, { kart: { ...k }, off: { s: 0, d: 0, psi: 0 }, o: {} });
    this.tick = 0; this.snapTick = 0; this.ready = false;
    this.last = 0; this.worst = 0; this.jumps = 0; this.flips = 0; // for the debug overlay
  }
  run(e, k, from, to) {
    for (let t = from + 1; t <= to; t++) {
      if (t < GO_TICK) continue;
      if (t === GO_TICK) k.v = 3.5;
      this.brain?.(k, e);
      predictKart(k, this.track, this.tune, H, null, e.o);
    }
  }
  // Run every kart on to `target` (your kart's tick), but never far past the newest snapshot
  advance(target) {
    const end = Math.min(target, this.snapTick + EXTRAP_MAX);
    if (!this.ready || end <= this.tick) return;
    for (const e of this.list.values()) this.run(e, e.kart, this.tick, end);
    this.tick = end;
  }
  // A snapshot: `packed` is its list of karts, taken after server tick `serverTick`
  reconcile(packed, serverTick, target) {
    const before = this.tick, end = Math.max(serverTick, Math.min(target, serverTick + EXTRAP_MAX));
    let err = 0;
    for (const a of packed) {
      const e = this.list.get(a[0]);
      if (!e) continue; // your own kart
      const old = e.kart, k = unpackKart(a, { ...old });
      this.run(e, k, serverTick, end);
      e.kart = k;
      if (!this.ready) continue; // nothing was drawn yet
      // the error is measured at the same moment; if your own kart's tick moved, that time is smoothed away like any other error
      const shift = (end - before) * H * (before >= GO_TICK ? old.v : 0);
      err = Math.max(err, Math.hypot(k.s - shift - old.s, k.d - old.d));
      const off = e.off;
      off.s += old.s - k.s; off.d += old.d - k.d; off.psi += wrapAngle(old.psi - k.psi);
      const flip = (k.fallen > 0) !== (old.fallen > 0) || (k.ghost > 0) !== (old.ghost > 0);
      const big = Math.hypot(off.s, off.d) > SNAP_OVER;
      if (big || flip) {
        if (Math.hypot(off.s, off.d) > SEEN_JUMP) { if (flip) this.flips++; else this.jumps++; } // a fall is counted as a fall, not as the distance it caused
        off.s = off.d = off.psi = 0;
      }
    }
    this.last = err; this.worst = Math.max(this.worst, err);
    this.tick = end; this.snapTick = serverTick; this.ready = true;
  }
  // Write every other kart as it should be drawn into `karts`
  draw(dt, karts) {
    const f = Math.exp(-dt / OTHER_TAU);
    for (const [id, e] of this.list) {
      const k = e.kart, off = e.off, out = karts[id];
      off.s *= f; off.d *= f; off.psi *= f;
      for (const key of DRAWN) out[key] = k[key];
      out.s = k.s + off.s; out.d = k.d + off.d; out.psi = k.psi + off.psi;
    }
  }
}

// ---------- one online race, seen from this device ----------
export class OnlineRace {
  // start: the server's start message. me: our player id. link: what connect() returned.
  constructor(start, me, link) {
    this.link = link; this.startAt = start.startAt; this.tune = start.tune; this.results = null; this.awards = []; this.league = null;
    const bots = start.karts.filter((r) => r.bot).length;
    this.race = createRace(null, start.tune, bots, { humans: start.karts.length - bots, seed: 1 }); // same grid as the server
    for (const r of start.karts) Object.assign(this.race.karts[r.id], { name: r.name, color: r.color, char: r.char, kart: r.kart, pid: r.pid }, Number.isFinite(r.s) ? { s: r.s, d: r.d } : {}, r.lane != null ? { laneC: r.lane, laneW: LANE_W } : {}); // the server's grid (and lanes)
    this.myId = start.karts.find((r) => r.pid === me).id;
    this.interp = new Interpolator();
    this.trackId = Number.isInteger(start.track) ? start.track : 0; this.narrow = !!start.narrow; this.lanes = start.lanes | 0; this.race.ghost = !!start.ghost; this.length = start.length || 1; this.tr = trackFor(this.trackId, { narrow: this.narrow, lanes: this.lanes, length: this.length });
    const mine = this.race.karts[this.myId], pk = makeKart(this.myId, mine.s, mine.d, false, 1);
    if (mine.laneC != null) Object.assign(pk, { laneC: mine.laneC, laneW: mine.laneW }); // our own lane walls, as the server has them
    this.own = new Predictor(pk, this.tune, this.tr);
    this.ex = new Extrapolator(this.race, this.myId, this.tune, { track: this.tr });
    this.others = 'ahead'; // 'ahead': other karts carried on to your kart's moment; 'behind': drawn from old snapshots (v1.6)
    this.pendingSnap = null;
    this.mode = ['balloon', 'oil', 'powers'].includes(start.mode) ? start.mode : 'basic';
    this.zaps = []; this.padsTaken = new Set(); this.pw = null; // power-ups mode: zap domes, pads taken, each kart's power and shield
    this.oilMax = start.oils | 0; this.slicks = []; // oil mode: pouches each racer started with; slicks on the road
    this.boostMax = start.boosts | 0; this.bst = 0; // boosts each racer started with; ticks left of a boost press
    this.balloons = []; this.events = []; this.emotes = []; this.thr = 0; // balloons in the air, throw and hit events for the screen, ticks left of a throw press
    this.lead = 0; this.arrivals = [];
    this.finishTimes = new Map();
    this.tick = 0; this.acc = 0; this.recent = []; this.ack = -1;
  }
  onMessage(m) {
    if (m.t === S2C.SNAP) {
      const now = this.link.clock.now();
      this.ack = m.ack; this.interp.push(tickTime(this.startAt, m.tick), m.k, now);
      this.own.reconcile(m.k[this.myId], m.tick, m.ack);
      this.balloons = (m.b || []).map((a) => ({ id: a[0], s: a[1], d: a[2], vs: a[3], owner: a[4], vd: a[5] || 0 }));
      if (m.o) this.slicks = m.o.map((a) => ({ id: a[0], s: a[1], d: a[2], owner: a[3] }));
      if (m.pw) { this.pw = m.pw; this.padsTaken = new Set(m.pt || []); this.zaps = (m.z || []).map((a) => ({ id: a[0], s: a[1], d: a[2], age: a[3] })); }
      this.pendingSnap = m; // the others are repositioned once per frame, from the newest snapshot
      this.arrivals.push(now); while (this.arrivals[0] < now - 1000) this.arrivals.shift();
    }
    else if (m.t === S2C.EV && m.type === 'emote') { this.emotes.push(m); if (this.emotes.length > 12) this.emotes.shift(); }
    else if (m.t === S2C.EV && m.type === 'finish') this.finishTimes.set(m.id, m.time);
    else if (m.t === S2C.EV && (m.type === 'throw' || m.type === 'hit' || m.type === 'drop' || m.type === 'oiled' || ['pick', 'use', 'block', 'shock', 'zapped'].includes(m.type))) { this.events.push(m); if (this.events.length > 20) this.events.shift(); }
    else if (m.t === S2C.RESULTS) { this.results = m.rows; this.awards = m.awards || []; this.league = m.league || null; }
  }
  // One input per 120 Hz tick, sent every second tick together with the one before
  sendEmote(e) { this.link.send(C2S.EMOTE, { e }); }
  sendInputs(dt, input) {
    const h = 1 / TICK_HZ;
    // A press lasts for every tick of this frame plus a few more: a slow device sends many ticks at once, and the server
    // keeps only the newest few, so a short pulse at the start of the burst would be lost.
    const burst = Math.floor((this.acc + dt) * TICK_HZ) + 6;
    if (input.boost) this.bst = Math.max(this.bst, burst);
    if (input.throw) this.thr = Math.max(this.thr, burst);
    if (input.respawn) this.rsp = Math.max(this.rsp || 0, burst);
    for (this.acc += dt; this.acc >= h; this.acc -= h) {
      this.record({ ...input, throw: this.thr > 0 ? 1 : 0, boost: this.bst > 0 ? 1 : 0, respawn: this.rsp > 0 ? 1 : 0 });
      if (this.thr > 0) this.thr--; if (this.bst > 0) this.bst--; if (this.rsp > 0) this.rsp--;
      if (this.tick % 2 === 0) this.link.send(C2S.INPUT, { i: this.recent, a: input.assist ? 1 : 0 });
    }
  }
  // Label one tick of input, keep it for resending, and run our own kart with exactly what the server will get
  record(input) {
    const packed = packInput(++this.tick, input);
    this.recent.push(packed);
    if (this.recent.length > INPUT_RESEND) this.recent.shift();
    this.own.push(this.tick, unpackInput(packed, input.assist).input);
  }
  // Hands off the controls, for when the page is hidden and stops sending
  release() {
    this.recent = [];
    this.record({ steer: 0, brake: 0, tuck: 0, assist: true });
    this.link.send(C2S.INPUT, { i: this.recent, a: 1 });
  }
  // Numbers for the debug overlay (press P)
  stats() {
    const o = this.own;
    const x = this.ex, ahead = this.others === 'ahead' && x.ready;
    return { ping: this.link.clock.rtt, delay: this.interp.delay, rate: this.arrivals.length,
      ahead: o.history.length * 1000 / TICK_HZ,
      // how much older the other karts are than yours
      gap: ahead ? (o.tick - x.tick) * 1000 / TICK_HZ : this.startAt + this.race.time * 1000 - this.interp.time,
      others: this.others, horizon: (x.tick - x.snapTick) * 1000 / TICK_HZ, oLast: x.last, oWorst: x.worst, oJumps: x.jumps, oFlips: x.flips,
      last: o.last, worst: o.worst, jumps: o.jumps };
  }
  // Move every kart to where it should be drawn now
  update(dt, input) {
    if (this.pendingSnap) { this.ex.reconcile(this.pendingSnap.k, this.pendingSnap.tick, this.own.tick); this.pendingSnap = null; }
    if (!this.results) this.sendInputs(dt, input);
    const w = (this.tr.halfW || 4.2) - 0.35;
    for (const b of this.balloons) { b.s += b.vs * dt; b.d += b.vd * dt; if (Math.abs(b.d) > w) { b.d = Math.sign(b.d) * Math.min(w, 2 * w - Math.abs(b.d)); b.vd = -b.vd; } } // between snapshots a balloon keeps flying, and bounces off the barriers
    for (const z of this.zaps) z.age += dt;
    const view = this.interp.sample(this.link.clock.now()); // keeps running in both modes, so the switch is instant
    if (this.others === 'ahead' && this.ex.ready) { this.ex.advance(this.own.tick); this.ex.draw(dt, this.race.karts); }
    else if (view) for (const a of view.k) if (a[0] !== this.myId) unpackKart(a, this.race.karts[a[0]]);
    const mine = this.race.karts[this.myId];
    if (this.own.ready) this.own.draw(dt, mine);
    for (const k of this.race.karts) { const t = this.finishTimes.get(k.id); k.finished = t !== undefined; k.finishTime = t ?? 0; }
    if (this.pw) this.race.karts.forEach((k, i) => { const a = this.pw[i]; if (a) { k.power = a[0]; k.shieldT = a[1]; } });
    // countdown and race clock run at the moment our own kart is in, so GO is when it starts to move
    const server = (this.link.clock.serverNow() - this.startAt) / 1000;
    if (this.own.ready && !this.results) this.lead += (this.own.time - server - this.lead) * Math.min(1, dt * 2);
    this.race.time = server + this.lead;
  }
}
