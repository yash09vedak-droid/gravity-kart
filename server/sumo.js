// One online Bumpy Karts match. The server is the referee: it steps shared/arena.js at 120 Hz and sends snapshots at 20 Hz.
// Same shape as RaceRun (begin, input, emote, drop, stop), so the room can hold either.
import { createArena, stepArena, packCar, packMatch } from '../shared/arena.js';
import { COLORS, S2C, TICK_HZ, SNAP_EVERY, START_LEAD_MS, msg, clockNow, unpackSumoIn } from '../shared/protocol.js';

export const QUEUE_MAX = 6;   // inputs waiting per player; older ones are dropped to catch up
export const MATCH_LIMIT = 420; // safety stop, seconds (3 rounds of 90 s with breaks fit easily)
const H = 1 / TICK_HZ, CATCH_UP = 240, IDLE = { throttle: 0, steer: 0, dash: false }; // a player who left just sits there

export class SumoRun {
  constructor({ players, bots, options = {}, now = clockNow, onDone = () => {}, seed = (Math.random() * 1e9) | 0 }) {
    this.game = 'bumpy'; this.now = now; this.onDone = onDone; this.seed = seed;
    bots = Math.max(players.length > 1 ? 0 : 1, bots); // a lone player always gets someone to shove
    this.A = createArena({ humans: players.length, bots, seed, options });
    this.options = { size: this.A.cfg.size, shrink: this.A.cfg.shrink, rounds: this.A.cfg.WIN_ROUNDS, floor: this.A.cfg.floor, difficulty: this.A.cfg.difficulty };
    // the arena puts bots first; humans take the last car ids, in join order
    this.seats = players.map((client, i) => ({ client, car: bots + i, queue: [], seen: -1, ack: -1, gone: false, input: IDLE }));
    const spare = COLORS.map((_, i) => i).filter((i) => !players.some((p) => p.color === i));
    this.roster = this.A.cars.map((c) => {
      const p = c.isBot ? null : players[c.id - bots];
      return { id: c.id, name: p ? p.name : `Bot ${c.id + 1}`, color: p ? p.color : spare[c.id % spare.length], char: p ? (Number.isInteger(p.char) ? p.char : p.color % 8) : spare[c.id % spare.length] % 8, bot: c.isBot, pid: p ? p.id : null };
    });
    this.startAt = now() + START_LEAD_MS; // server time of tick 0 (the arena's own 3 s countdown starts there)
    this.tick = 0; this.inputs = new Map(); this.done = false; this.timer = null;
  }
  send(t, data) { const text = msg(t, data); for (const s of this.seats) if (!s.gone) s.client.send(text); }
  begin() {
    this.send(S2C.START, { game: 'bumpy', cars: this.roster, startAt: this.startAt, seed: this.seed, bots: this.roster.filter((r) => r.bot).length, options: this.options });
    this.timer = setInterval(() => this.advance(), 4);
  }
  advance() {
    const due = Math.floor((this.now() - this.startAt) * TICK_HZ / 1000);
    for (let n = 0; n < CATCH_UP && !this.done && this.tick < due; n++) this.step();
  }
  input(client, m) {
    const seat = this.seats.find((s) => s.client === client && !s.gone);
    if (!seat || !Array.isArray(m.i)) return;
    for (const raw of m.i.slice(-QUEUE_MAX)) {
      const e = unpackSumoIn(raw);
      if (!e || e.tick <= seat.seen) continue; // a resent copy we already have
      seat.seen = e.tick; seat.queue.push(e);
    }
    if (seat.queue.length > QUEUE_MAX) seat.queue.splice(0, seat.queue.length - QUEUE_MAX);
  }
  step() {
    for (const s of this.seats) {
      const next = s.queue.shift(); // one input per tick; with none waiting, the last one repeats (but a dash only once)
      if (next) { s.input = next.input; s.ack = next.tick; } else if (s.input.dash) s.input = { ...s.input, dash: false };
      this.inputs.set(s.car, s.gone ? IDLE : s.input);
    }
    this.tick++;
    for (const e of stepArena(this.A, H, this.inputs)) if (e.type !== 'dash') this.send(S2C.EV, e); // dashes show in the snapshot
    const over = this.A.phase === 'done' || this.tick * H >= MATCH_LIMIT;
    if (over || this.tick % SNAP_EVERY === 0) this.snapshot();
    if (over) this.finish();
  }
  snapshot() {
    const c = this.A.cars.map(packCar), a = packMatch(this.A);
    for (const s of this.seats) if (!s.gone) s.client.send(msg(S2C.SNAP, { tick: this.tick, ack: s.ack, c, a }));
  }
  finish() {
    this.stop();
    const humans = new Set(this.seats.map((s) => s.car));
    const rows = this.A.cars.map((c) => ({ id: c.id, wins: c.wins, pushes: c.pushes, human: humans.has(c.id) })).sort((a, b) => b.wins - a.wins || b.pushes - a.pushes);
    this.send(S2C.RESULTS, { game: 'bumpy', rows, champion: this.A.champion });
    this.onDone();
  }
  emote() {} // no emotes in Bumpy Karts yet
  drop(client) {
    const seat = this.seats.find((s) => s.client === client && !s.gone);
    if (!seat) return;
    seat.gone = true; seat.queue.length = 0;
    if (this.seats.every((s) => s.gone)) { this.stop(); this.onDone(); }
  }
  stop() { this.done = true; clearInterval(this.timer); this.timer = null; }
}
