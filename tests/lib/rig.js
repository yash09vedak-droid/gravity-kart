// Test harness for other-karts drawing (chunk 4b): a real RaceRun joined to a predicting client by a fixed delay counted
// in ticks, recording where the server really had every kart at every tick.
import { RaceRun } from '../../server/race.js';
import { Predictor, Extrapolator, Interpolator, GO_TICK } from '../../client/net.js';
import { trackFor, createRace, botControl, TUNE_DEFAULT as T } from '../../shared/core.js';
import { packInput, unpackInput, tickTime } from '../../shared/protocol.js';

export const H = 1 / 120, tr = trackFor(0); // the race track, with its jumps, as the server uses it
export const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
export const cm = (m) => `${(m * 100).toFixed(0)} cm`;
export const wire = (i) => unpackInput(packInput(1, i), i.assist).input;
export const STRAIGHT = () => ({ steer: 0, brake: 0, tuck: 0, assist: true });

// A person who drives like a decent bot, from the kart it is given
export function pilot(kartOf, skill = 0.9, offset = 0.3) {
  const o = {}, o2 = {};
  return () => {
    const g = { ...kartOf(), skill, noMistake: true, offset, hot: 0, panic: 0 };
    botControl(g, tr, T, o, o2, 0);
    return { steer: Math.max(-0.7, Math.min(0.7, g.steer)), brake: g.brake, tuck: g.tuck, assist: true };
  };
}
// Bot steering, one step at a time, for the "C3" variant: bots are the only karts whose controls we can guess
export const botBrain = () => { const o2 = {}; return (k, e) => { if (k.isBot) botControl(k, tr, T, e.o, o2, 0); }; };

// One race: humans (the first is "you") plus bots. down/up: one-way delay in ticks (8.3 ms each).
// plan[j](n): input of human j at tick n (undefined: drive like a bot). poke(run, n): change the server's karts.
// stall(n): true while snapshots are held back.
export function rig({ down = 18, up = down, humans = 2, bots = 0, seconds = 12, plan = [], poke = () => {}, stall = () => false, brain = null } = {}) {
  let t = 1000, snapTick = -1;
  const clients = Array.from({ length: humans }, (_, i) => ({ id: i + 1, name: `P${i}`, color: i, send: () => {} }));
  const wireDown = [], wireUp = [];
  clients[0].send = (s) => { const m = JSON.parse(s); if (m.t === 'snap') wireDown.push({ at: run.race.tick + down, m }); };
  const run = new RaceRun({ players: clients, bots, tune: T, now: () => t, seed: 1 });
  const me = bots, N = seconds * 120;
  const own = new Predictor({ ...run.race.karts[me] }, T);
  const crace = createRace(tr, T, bots, { humans, seed: 1 }); // the client's own copy, as OnlineRace builds it
  for (const r of run.roster) Object.assign(crace.karts[r.id], { s: r.s, d: r.d }); // with the server's grid
  const ex = new Extrapolator(crace, me, T, { brain: brain && brain() });
  const it = new Interpolator();
  const drawn = { ...own.kart };
  const drive = clients.map((_, j) => plan[j] || (j === 0 ? pilot(() => own.kart, 0.9, 0.3) : pilot(() => run.race.karts[bots + j], 0.9, 0.3 - 0.3 * j)));
  const truth = [null], log = [], snaps = [];
  let sent = 0, lastFlags = new Map();
  for (let n = 1; n <= N; n++) {
    // like the game: snapshots arrive between frames, then the frame pushes its inputs, advances the others and draws
    let got = false, newest = null;
    while (wireDown[0] && wireDown[0].at <= n && !stall(n)) {
      const { m } = wireDown.shift();
      own.reconcile(m.k[me], m.tick, m.ack); it.push(tickTime(run.startAt, m.tick), m.k, t); newest = m;
      snapTick = m.tick; got = true; snaps.push(m); for (const a of m.k) lastFlags.set(a[0], a[12]);
    }
    if (newest) ex.reconcile(newest.k, newest.tick, own.tick); // once per frame, from the newest, as OnlineRace does
    const mine = wire(drive[0](n));
    own.push(++sent, mine); wireUp.push({ at: n + up, raw: packInput(sent, mine), a: mine.assist ? 1 : 0 });
    while (wireUp[0]?.at <= n) { const w = wireUp.shift(); run.input(clients[0], { i: [w.raw], a: w.a }); }
    for (let j = 1; j < humans; j++) { const inp = drive[j](n); run.input(clients[j], { i: [packInput(n, inp)], a: inp.assist ? 1 : 0 }); }
    poke(run, n);
    t = tickTime(run.startAt, n) + 0.5; run.advance();
    truth.push(run.race.karts.map((k) => ({ s: k.s, d: k.d, psi: k.psi, v: k.v, tip: k.tip, fallen: k.fallen, ghost: k.ghost, finished: k.finished })));
    ex.advance(own.tick); own.draw(H, drawn); ex.draw(H, crace.karts);
    const view = it.sample(t);
    log.push({ n, got, snap: snapTick, own: own.tick, ex: ex.tick, mine: { s: drawn.s, d: drawn.d, v: drawn.v },
      oth: crace.karts.map((k) => ({ id: k.id, s: k.s, d: k.d, v: k.v, fallen: k.fallen, ghost: k.ghost })),
      work: [...ex.list.entries()].map(([id, e]) => ({ id, finished: e.kart.finished, flag: (lastFlags.get(id) & 2) === 2, off: Math.hypot(e.off.s, e.off.d) })),
      base: view ? view.k.map((a) => ({ id: a[0], s: a[1], d: a[2], v: a[4] })) : null, jumps: ex.jumps, flips: ex.flips });
  }
  return { run, own, ex, log, truth, snaps, me, N, drawn, crace };
}

// Distance between where others are drawn and where the server has them at your moment
export function errors(r, { from = GO_TICK + 240, to = r.N, mode = 'ex', only = () => true } = {}) {
  const out = [];
  for (const e of r.log) {
    if (e.n < from || e.n > to || e.own > r.N || e.own < 1) continue;
    const truth = r.truth[e.own], rows = mode === 'ex' ? e.oth : e.base;
    if (!rows) continue;
    for (const k of rows) if (k.id !== r.me && only(k.id)) out.push(Math.hypot(k.s - truth[k.id].s, k.d - truth[k.id].d));
  }
  return out;
}
export const sideways = (log, id, a, b) => { const d = log.filter((e) => e.n >= a && e.n <= b).map((e) => e.oth.find((k) => k.id === id).d); let w = 0; for (let i = 2; i < d.length; i += 2) w = Math.max(w, Math.abs(d[i] - d[i - 2])); return w; }; // per 1/60 s

