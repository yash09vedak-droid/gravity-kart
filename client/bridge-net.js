// Online Bridge Basket Blast, client side. No DOM here, so tests run it in Node.
// The server runs the match. This keeps a mirror of its state in `B` (the same shape shared/bridge.js uses, so the drawing code
// does not care), draws it a little behind the newest snapshot with smooth blending, and fires server events at the moment the
// picture reaches them.
import { createBridge, startRound } from '../shared/bridge.js';
import { createWrecking, startRound as startWreckRound } from '../shared/wrecking.js'; // v1.67.7: Wrecking Run online
import { C2S, S2C, TICK_HZ, msg } from '../shared/protocol.js';

const KEEP = 60, BEHIND = 12, MIN_BEHIND = 3, MAX_BEHIND = 30; // snapshots kept; ticks the picture trails the newest snapshot (100 ms), never closer than 25 ms, resync past 250 ms
const SEND_GAP = 33, BEAT = 150;                              // ms between input messages when something changes, and between repeats of an unchanged one
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

const decodeRunner = (a) => ({ id: a[0], s: a[1], x: a[2], y: a[3], vs: a[4], vx: a[5], kx: a[6], vy: a[7], air: !!a[8], fall: a[9], grace: a[10], dive: a[11], done: !!a[12], cp: a[13], stagger: a[14], falls: a[15], hits: a[16] });
const decodeCannon = (a) => ({ id: a[0], k: a[1], s: a[2], x: a[3], move: a[4], yaw: a[5], pitch: a[6], pull: a[7], pulling: !!a[8], reload: a[9], load: a[10], y: a[11] ?? 1, ammo: a[12] ?? 6, go: !!a[13] });
const decodeBall = (a) => ({ n: a[0], by: a[1], col: a[2], s: a[3], x: a[4], y: a[5], vs: a[6], vx: a[7], vy: a[8], age: a[9] });
const AST = ['walk', 'hold', 'grab', 'swim'], WBS = ['free', 'held', 'swing', 'up'];
const decodeAttacker = (a) => ({ id: a[0], s: a[1], x: a[2], y: a[3], vs: a[4], vx: a[5], vy: a[6], air: !!a[7], face: a[8], state: AST[a[9]] || 'walk', t: a[10], k: a[11], aim: a[12], used: a[13], falls: a[14], wet: !!a[15] });
const decodeWball = (b) => ({ k: b[0], state: WBS[b[1]] || 'free', by: b[2], t: b[3], p: b[4], v: b[5], aim: b[6] });
export function decodeSnap(m) {
  if (m.w) { const r = decodeRunner(m.r); r.best = m.r[17]; r.tauntT = m.r[18]; return { w: 1, tick: m.tick, ph: m.ph, t: m.bt, rd: m.rd, r, a: m.a.map(decodeAttacker), wb: m.wb.map(decodeWball), p: m.p }; }
  return { tick: m.tick, ph: m.ph, t: m.bt, rd: m.rd, r: decodeRunner(m.r), c: m.c.map(decodeCannon), b: m.b.map(decodeBall), p: m.p };
}

export class OnlineBridge {
  // start: the server's START message; me: this player's connection id; net: { send }
  constructor(start, me, net) {
    this.net = net; this.start = start; this.roster = start.roster;
    this.seat = start.roster.find((r) => r.pid === me)?.id ?? -1; // my id inside the match
    this.wreck = start.options?.course === 'wreck';
    this.B = (this.wreck ? createWrecking : createBridge)({ players: start.roster.map((r) => ({ isBot: r.bot })), seed: start.seed, options: start.options }); // the same first state the server made
    this.snaps = []; this.events = []; this.playhead = null; this.results = null; this.closed = false; this.idle = 0;
    this.sent = { at: -1e9, key: '' }; this.jc = 0; this.jumpWas = false;
  }
  onMessage(m) {
    if (m.t === S2C.SNAP) { const s = decodeSnap(m), last = this.snaps[this.snaps.length - 1]; if (last && s.tick <= last.tick) return; this.idle = 0; this.snaps.push(s); if (this.snaps.length > KEEP) this.snaps.shift(); }
    else if (m.t === S2C.EV) this.events.push(m);
    else if (m.t === S2C.RESULTS && m.game === 'bridge') { this.results = m; for (const r of m.rows) { const p = this.B.players[r.id]; if (p) Object.assign(p, { score: r.score, hits: r.hits, kos: r.kos, run: r.run }); } this.B.champion = m.champion; }
  }
  // Advance the drawing clock by dt seconds, update B, and hand the events that are now due to onEvents.
  step(dt, onEvents) {
    const S = this.snaps; if (!S.length) return;
    const latest = S[S.length - 1].tick;
    this.idle += Math.min(0.1, dt);
    const ceil = this.results || this.idle > 0.3 ? latest : latest - MIN_BEHIND; // when the stream has stopped (match over) the picture may reach the newest snapshot, so the last events fire
    if (this.playhead === null) this.playhead = Math.max(S[0].tick, latest - BEHIND);
    else {
      this.playhead += Math.min(0.1, dt) * TICK_HZ;
      if (this.playhead > ceil) this.playhead = ceil;                                            // wait for data rather than guess
      if (this.playhead < latest - MAX_BEHIND) this.playhead = latest - BEHIND;                  // far behind (a stall): jump up
    }
    let i = S.length - 1; while (i > 0 && S[i - 1].tick >= this.playhead) i--;
    const a = S[Math.max(0, i - 1)], b = S[i], k = b.tick === a.tick ? 1 : Math.max(0, Math.min(1, (this.playhead - a.tick) / (b.tick - a.tick)));
    this.show(a, b, k);
    const due = [], rest = [];
    // v1.49.3: a 'round' event waits until the picture has really switched to that round. It used to fire up to half a tick early, while B still showed the
    // old round, so the screen built the old round's runner and slingshots: a shooter had no spot (no aim, frozen camera) and the old role's hint showed.
    for (const e of this.events) (e.tick <= this.playhead + 0.5 && !(e.type === 'round' && this.B.round < e.round) ? due : rest).push(e);
    this.events = rest;
    if (due.length && onEvents) onEvents(due);
  }
  show(a, b, k) {
    const B = this.B;
    if (a.rd !== b.rd) { if (k < 1) { b = a; k = 0; } else { a = b; k = 1; } } // across a round change there is nothing to blend: stay on the old round, then switch
    while (B.round < b.rd) (this.wreck ? startWreckRound : startRound)(B); // the same seeded round setup the server ran (runner, slingshot spots)
    B.phase = k >= 1 ? b.ph : a.ph;
    B.t = lerp(a.t, b.t, k);
    // runner: blend what moves smoothly, take the rest from the earlier snapshot; a jump (respawn) is not blended
    const ra = a.r, rb = b.r, r = B.runner, near = Math.abs(rb.s - ra.s) < 2.5 && Math.abs(rb.x - ra.x) < 2.5 && Math.abs(rb.y - ra.y) < 3;
    Object.assign(r, k >= 1 ? rb : ra);
    if (near && k < 1) for (const f of ['s', 'x', 'y', 'vs', 'vx', 'kx', 'vy', 'fall', 'grace']) r[f] = lerp(ra[f], rb[f], k);
    r.wet = r.y < 0;
    if (this.wreck) { this.showWreck(a, b, k); const p = k >= 1 ? b.p : a.p; if (!this.results) B.players.forEach((pl, n) => { if (p[n]) { pl.score = p[n][0]; pl.hits = p[n][1]; pl.kos = p[n][2]; } }); return; }
    // slingshots by id
    const byId = new Map(b.c.map((c) => [c.id, c]));
    for (const c of B.cannons) {
      const ca = a.c.find((x) => x.id === c.id), cb = byId.get(c.id); if (!ca || !cb) continue;
      Object.assign(c, k >= 1 ? cb : ca, { from: null });
      if (k < 1 && Math.abs(cb.s - ca.s) < 12) { c.s = lerp(ca.s, cb.s, k); c.x = lerp(ca.x, cb.x, k); c.y = lerp(ca.y, cb.y, k); c.yaw = lerpAngle(ca.yaw, cb.yaw, k); c.pitch = lerp(ca.pitch, cb.pitch, k); c.pull = lerp(ca.pull, cb.pull, k); }
    }
    // balloons: those in the earlier snapshot fly on (towards their place in the later one, or on their own path if they burst in between)
    const nb = new Map(b.b.map((x) => [x.n, x])), dtS = ((b.tick - a.tick) / TICK_HZ) * k;
    B.balls = k >= 1 ? b.b.map((y) => ({ ...y })) : a.b.map((x) => { const y = nb.get(x.n); return y ? { ...x, s: lerp(x.s, y.s, k), x: lerp(x.x, y.x, k), y: lerp(x.y, y.y, k), age: lerp(x.age, y.age, k) } : { ...x, s: x.s + x.vs * dtS, x: x.x + x.vx * dtS, y: Math.max(0, x.y + x.vy * dtS - 0.5 * B.cfg.BALL_GRAV * dtS * dtS), age: x.age + dtS }; });
    const p = k >= 1 ? b.p : a.p; if (!this.results) B.players.forEach((pl, n) => { if (p[n]) { pl.score = p[n][0]; pl.hits = p[n][1]; pl.kos = p[n][2]; } });
  }
  // v1.67.7 Wrecking Run: attackers and wrecking balls, blended between two snapshots (a swim respawn or a new hold is not blended)
  showWreck(a, b, k) {
    const B = this.B, byId = new Map(b.a.map((x) => [x.id, x]));
    for (const at of B.attackers) {
      const xa = a.a.find((x) => x.id === at.id), xb = byId.get(at.id); if (!xa || !xb) continue;
      Object.assign(at, k >= 1 ? xb : xa);
      if (k < 1 && Math.hypot(xb.s - xa.s, xb.x - xa.x) < 3 && Math.abs(xb.y - xa.y) < 3) { for (const f of ['s', 'x', 'y', 'vs', 'vx', 'vy']) at[f] = lerp(xa[f], xb[f], k); at.face = lerpAngle(xa.face, xb.face, k); at.aim = lerp(xa.aim, xb.aim, k); }
    }
    for (const w of B.wballs) {
      const wa = a.wb[w.k], wb = b.wb[w.k]; if (!wa || !wb) continue;
      Object.assign(w, k >= 1 ? wb : wa); w.p = (k >= 1 ? wb : wa).p.slice(); w.v = (k >= 1 ? wb : wa).v.slice();
      if (k < 1 && wa.state === wb.state) { w.p = wa.p.map((v, i) => lerp(v, wb.p[i], k)); w.aim = lerp(wa.aim, wb.aim, k); w.t = lerp(wa.t, wb.t, k); }
    }
  }
  // What to send for my input this frame. inp is { fwd, run, steer, jump } for the runner or { yaw, pitch, pull, jump (= jump into the tube) } for a shooter (from the screen code).
  sendInput(inp, now = performance.now()) {
    if (this.closed || !inp) return;
    const press = inp.ms !== undefined ? !!inp.act : !!inp.jump; // a Wrecking Run attacker's one button counts like a jump
    if (press && !this.jumpWas) this.jc++;
    this.jumpWas = press;
    const q = (x) => Math.round((x || 0) * 100) / 100;
    const data = inp.ms !== undefined ? { m: [q(inp.ms), q(inp.mx)], a: q(inp.aim), j: this.jc }
      : inp.yaw !== undefined ? { y: Math.round(inp.yaw * 1000) / 1000, p: Math.round(inp.pitch * 1000) / 1000, u: inp.pull ? 1 : 0, j: this.jc } : { f: q(inp.fwd), r: inp.run ? 1 : 0, s: q(inp.steer), j: this.jc, t: inp.taunt ? 1 : 0 };
    const key = JSON.stringify(data), changed = key !== this.sent.key, jumped = data.j !== (this.sent.j ?? 0);
    if (!(jumped || (changed && now - this.sent.at >= SEND_GAP) || now - this.sent.at >= BEAT)) return;
    this.sent = { at: now, key, j: data.j };
    this.net.send(C2S.INPUT, data);
  }
  close() { this.closed = true; }
}
export { msg };
