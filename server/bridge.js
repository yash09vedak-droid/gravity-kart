// One online Bridge Basket Blast match. The server is the referee: it steps shared/bridge.js at 120 Hz and sends snapshots at 20 Hz.
// Same shape as RaceRun and SumoRun (begin, input, emote, drop, stop), so a room can hold any of them.
// Everyone runs once; the others shoot. A person who leaves is replaced by a bot for the rest of the match.
import { createBridge, stepBridge } from '../shared/bridge.js';
import { createWrecking, stepWrecking } from '../shared/wrecking.js'; // v1.67.7: Wrecking Run online, same referee
import { ROSTER } from '../shared/rivals.js';
import { COLORS, S2C, TICK_HZ, SNAP_EVERY, START_LEAD_MS, msg, clockNow, unpackBridgeIn, cleanChar } from '../shared/protocol.js';

export const MATCH_LIMIT = 900; // safety stop, seconds (6 rounds of about 55 s fit easily)
const H = 1 / TICK_HZ, CATCH_UP = 240, MAX_PRESSES = 3;
const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;

export class BridgeRun {
  constructor({ players, bots, options = {}, now = clockNow, onDone = () => {}, seed = (Math.random() * 1e9) | 0 }) {
    this.game = 'bridge'; this.now = now; this.onDone = onDone; this.seed = seed;
    bots = Math.max(players.length > 1 ? 0 : 1, bots); // a lone player always gets someone to shoot at them
    this.wreck = options.course === 'wreck'; this.stepFn = this.wreck ? stepWrecking : stepBridge;
    this.B = (this.wreck ? createWrecking : createBridge)({ players: [...players.map(() => ({ isBot: false })), ...Array.from({ length: bots }, () => ({ isBot: true }))], seed, options });
    this.options = { length: this.wreck ? 'short' : this.B.cfg.length, difficulty: this.B.cfg.difficulty, course: this.wreck ? 'wreck' : 'bridge' };
    // humans take the first ids, in join order; bots follow
    this.seats = players.map((client, i) => ({ client, id: i, gone: false, jc: 0, pend: 0, down: false, fwd: 0, run: false, steer: 0, yaw: null, pitch: null, pull: false, taunt: false, ms: 0, mx: 0, aim: 0 }));
    const spare = COLORS.map((_, i) => i).filter((i) => !players.some((p) => p.color === i));
    this.roster = this.B.players.map((p) => {
      const c = players[p.id], rv = ROSTER[(p.id - players.length) % ROSTER.length], color = c ? c.color : spare[(p.id - players.length) % spare.length];
      return { id: p.id, name: c ? c.name : rv.name, color, char: c ? cleanChar(c.char, color % 8) : rv.char, bot: !c, pid: c ? c.id : null };
    });
    this.startAt = now() + START_LEAD_MS; // server time of tick 0 (the intro starts there)
    this.tick = 0; this.done = false; this.timer = null;
  }
  send(t, data) { const text = msg(t, data); for (const s of this.seats) if (!s.gone) s.client.send(text); }
  begin() {
    this.send(S2C.START, { game: 'bridge', roster: this.roster, rounds: this.B.rounds, seed: this.seed, options: this.options, startAt: this.startAt });
    this.timer = setInterval(() => this.advance(), 4);
  }
  advance() {
    const due = Math.floor((this.now() - this.startAt) * TICK_HZ / 1000);
    for (let n = 0; n < CATCH_UP && !this.done && this.tick < due; n++) this.step();
  }
  input(client, m) {
    const s = this.seats.find((x) => x.client === client && !x.gone);
    if (!s) return;
    const i = unpackBridgeIn(m);
    s.fwd = i.fwd; s.run = i.run; s.steer = i.steer; s.pull = i.pull; s.taunt = i.taunt; s.ms = i.ms; s.mx = i.mx; s.aim = i.aim; s.tease = i.tease || 0; s.free = !!i.free;
    if (i.q !== null && i.q !== s.q) { s.q = i.q; s.qn = 0; } // v1.67.8: which input message is in use, and (qn) for how many ticks: the client checks its own prediction against this
    if (i.yaw !== null) s.yaw = i.yaw;
    if (i.pitch !== null) s.pitch = i.pitch;
    if (i.jc !== null) { // jump presses are counted, so a quick tap between two ticks is never lost
      if (i.jc > s.jc) s.pend = Math.min(MAX_PRESSES, s.pend + Math.min(MAX_PRESSES, i.jc - s.jc));
      s.jc = i.jc;
    }
  }
  // one input per seat per tick. A pending press is a jump for one tick, then a tick of "not pressed" so two quick taps count as two.
  inputs() {
    const map = new Map();
    for (const s of this.seats) {
      if (s.gone) continue;
      let jump = false; s.qn = (s.qn || 0) + 1;
      if (s.down) s.down = false; else if (s.pend > 0) { s.pend--; s.down = true; jump = true; }
      const inp = { fwd: s.fwd, run: s.run, steer: s.steer, jump, pull: s.pull, taunt: s.taunt, ms: s.ms, mx: s.mx, aim: s.aim, act: jump, tease: s.tease || 0, free: !!s.free }; // act: Wrecking Run's one button
      if (s.yaw !== null) inp.yaw = s.yaw;
      if (s.pitch !== null) inp.pitch = s.pitch;
      map.set(s.id, inp);
    }
    return map;
  }
  step() {
    const ev = this.stepFn(this.B, H, this.inputs());
    this.tick++;
    const turn = ev.some((e) => e.type === 'round' || e.type === 'done');
    if (turn) for (const s of this.seats) { s.yaw = s.pitch = null; s.pend = 0; s.down = false; } // a new round: new roles, new slingshot spots
    if (turn || this.tick % SNAP_EVERY === 0) this.snapshot(); // a round change always goes out as a snapshot first, so the event finds the new state
    for (const e of ev) this.send(S2C.EV, { ...e, tick: this.tick });
    if (this.B.phase === 'done' || this.tick * H >= MATCH_LIMIT) this.finish();
  }
  snapshot() {
    const ak = this.seats.filter((x) => !x.gone && x.q != null).map((x) => [x.id, x.q, x.qn]); // v1.67.8
    if (this.wreck) return this.send(S2C.SNAP, { ...wreckSnap(this.B, this.tick), ak });
    const B = this.B, r = B.runner;
    this.send(S2C.SNAP, {
      tick: this.tick, ph: B.phase, bt: r3(B.t), rd: B.round,
      r: [r.id, r2(r.s), r2(r.x), r2(r.y), r2(r.vs), r2(r.vx), r2(r.kx), r2(r.vy), r.air ? 1 : 0, r3(r.fall), r3(r.grace), r.dive, r.done ? 1 : 0, r.cp, r3(r.stagger), r.falls, r.hits],
      c: B.cannons.map((c) => [c.id, c.k, r2(c.s), r2(c.x), r3(c.move), r3(c.yaw), r3(c.pitch), r3(c.pull), c.pulling ? 1 : 0, r3(c.reload), c.load, r2(c.y), c.ammo, c.go ? 1 : 0]),
      b: B.balls.map((b) => [b.n, b.by, b.col, r2(b.s), r2(b.x), r2(b.y), r2(b.vs), r2(b.vx), r2(b.vy), r3(b.age)]),
      p: B.players.map((p) => [p.score, p.hits, p.kos]), ak,
    });
  }
  finish() {
    this.stop();
    const B = this.B;
    this.send(S2C.RESULTS, { game: 'bridge', course: this.options.course, champion: B.champion, rows: B.players.map((p) => ({ id: p.id, score: p.score, hits: p.hits, kos: p.kos, run: p.run })) });
    this.onDone();
  }
  emote() {} // no emotes in Bridge Basket Blast yet
  drop(client) {
    const s = this.seats.find((x) => x.client === client && !x.gone);
    if (!s) return;
    s.gone = true; this.B.players[s.id].isBot = true; // a bot takes over (as runner or shooter)
    if (this.seats.every((x) => x.gone)) { this.stop(); this.onDone(); }
  }
  stop() { this.done = true; clearInterval(this.timer); this.timer = null; }
}

// v1.67.7: a Wrecking Run snapshot: the runner, the attackers and the wrecking balls, as plain arrays (client/bridge-net.js decodes them)
export function wreckSnap(B, tick) {
  const r = B.runner, ST = ['walk', 'hold', 'grab', 'swim'], BS = ['free', 'held', 'swing', 'up'];
  return { tick, w: 1, ph: B.phase, bt: r3(B.t), rd: B.round,
    r: [r.id, r2(r.s), r2(r.x), r2(r.y), r2(r.vs), r2(r.vx), r2(r.kx), r2(r.vy), r.air ? 1 : 0, r3(r.fall), r3(r.grace), r.dive, r.done ? 1 : 0, r.cp, r3(r.stagger), r.falls, r.hits, r2(r.best), r3(r.tauntT)],
    a: B.attackers.map((a) => [a.id, r2(a.s), r2(a.x), r2(a.y), r2(a.vs), r2(a.vx), r2(a.vy), a.air ? 1 : 0, r3(a.face), ST.indexOf(a.state), r3(a.t), a.k, r3(a.aim), a.used, a.falls, a.wet ? 1 : 0]),
    wb: B.wballs.map((b) => [b.k, BS.indexOf(b.state), b.by, r3(b.t), b.p.map(r3), b.v.map(r2), r3(b.aim)]),
    p: B.players.map((p) => [p.score, p.hits, p.kos]) };
}
