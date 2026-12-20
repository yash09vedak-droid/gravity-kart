// One running race. The server is the referee: it steps core.js at 120 Hz and sends snapshots at 20 Hz.
import { cleanKart, botKart } from '../shared/garage.js';
import { trackFor, createRace, stepRace, standings, packKart } from '../shared/core.js';
import { TRACKS } from '../shared/tracks.js';
import { startBalloons, stepBalloons } from '../shared/balloons.js';
import { startOil, stepOil } from '../shared/oil.js';
import { startPowers, stepPowers, packPowers } from '../shared/powers.js';
import { computeAwards } from '../shared/awards.js';
import { pickRivals } from '../shared/rivals.js';
import { COLORS, EMOTES, EMOTE_GAP, S2C, TICK_HZ, SNAP_EVERY, COUNTDOWN_MS, START_LEAD_MS, msg, clockNow, unpackInput } from '../shared/protocol.js';

export const QUEUE_MAX = 6;         // inputs waiting per player; older ones are dropped to catch up
export const RESULTS_AFTER = 10;    // race seconds after the first human finishes
export const RACE_LIMIT = 240;      // safety stop, race seconds
const H = 1 / TICK_HZ;
const CATCH_UP = 240;               // most ticks run in one wake-up
const LEFT = { steer: 0, brake: 0, tuck: 0, assist: true }; // a player who left coasts (a bot takes over in chunk 5)

export class RaceRun {
  constructor({ players, bots, tune, now = clockNow, onDone = () => {}, seed, mode = 'basic', boosts = 0, track = 0, oils = 3, narrow = false, shuffle = true, lanes = false, ghost = false, length = 1, score = null }) {
    this.score = score; // (rows) => league table rows; the room keeps the night's points
    this.now = now; this.onDone = onDone; this.tune = { ...tune };
    if (TRACKS[track]?.launch || TRACKS[track]?.snow) { lanes = false; narrow = false; } // launch and snow maps keep their own road
    this.lanes = lanes ? players.length + bots : 0; // lanes mode: one lane per racer, no contact, so no balloons or oil either
    this.mode = !this.lanes && (mode === 'balloon' || mode === 'oil' || mode === 'powers') ? mode : 'basic';
    this.track = trackFor(track, { narrow: !!narrow, lanes: this.lanes, length }); this.length = this.track.length || 1; this.trackId = this.track.id; this.narrow = !!narrow;
    this.race = createRace(this.track, this.tune, bots, { humans: players.length, seed, shuffle, lanes: !!this.lanes, ghost: !!ghost }); this.ghost = !!ghost; // random grid; Straight Drop starts 4 abreast
    if (this.mode === 'balloon') startBalloons(this.race);
    this.oils = Math.max(1, Math.min(10, oils | 0));
    if (this.mode === 'oil') startOil(this.race, this.oils);
    if (this.mode === 'powers') startPowers(this.race, this.track);
    this.boosts = Math.max(0, Math.min(10, boosts | 0));
    for (const k of this.race.karts) if (!k.isBot) k.boosts = this.boosts; // bots never boost
    // humans take the last kart ids, in join order
    this.seats = players.map((client, i) => ({ client, kart: bots + i, queue: [], seen: -1, ack: -1, gone: false,
      input: { steer: 0, brake: 0, tuck: 0, assist: false } }));
    const spare = COLORS.map((_, i) => i).filter((i) => !players.some((p) => p.color === i));
    const botNames = pickRivals(bots).map((r) => r.name); // online bots get real names too; the roster goes to every client, so all see the same ones
    this.roster = this.race.karts.map((k) => {
      const p = k.isBot ? null : players[k.id - bots];
      const nm = p ? p.name : (botNames[k.id] || `Bot ${k.id + 1}`);
      return { id: k.id, name: nm, kart: p ? cleanKart(p.kart) : botKart(nm), color: p ? p.color : spare[k.id], char: p ? (Number.isInteger(p.char) ? p.char : p.color % 8) : spare[k.id] % 8, bot: k.isBot, pid: p ? p.id : null, s: k.s, d: k.d, lane: k.laneC ?? null }; // grid slot (random order); lane centre in lanes mode
    });
    this.startAt = now() + START_LEAD_MS + COUNTDOWN_MS; // the moment of GO, in server time
    this.inputs = new Map(); this.reported = 0; this.firstHuman = null; this.done = false; this.timer = null;
  }
  send(t, data) { const text = msg(t, data); for (const s of this.seats) if (!s.gone) s.client.send(text); }
  begin() {
    this.send(S2C.START, { karts: this.roster, tune: this.tune, startAt: this.startAt, mode: this.mode, boosts: this.boosts, oils: this.mode === 'oil' ? this.oils : 0, track: this.trackId, narrow: this.narrow, lanes: this.lanes, ghost: this.ghost, length: this.length });
    this.timer = setInterval(() => this.advance(), 4);
  }
  // Run every tick that is due by now
  advance() {
    const due = Math.floor((this.now() - (this.startAt - COUNTDOWN_MS)) * TICK_HZ / 1000);
    for (let n = 0; n < CATCH_UP && !this.done && this.race.tick < due; n++) this.step();
  }
  input(client, m) {
    const seat = this.seats.find((s) => s.client === client && !s.gone);
    if (!seat || !Array.isArray(m.i)) return;
    for (const raw of m.i.slice(-QUEUE_MAX)) {
      const e = unpackInput(raw, m.a);
      if (!e || e.tick <= seat.seen) continue; // a resent copy we already have
      seat.seen = e.tick; seat.queue.push(e);
    }
    if (seat.queue.length > QUEUE_MAX) seat.queue.splice(0, seat.queue.length - QUEUE_MAX);
  }
  step() {
    for (const s of this.seats) {
      const next = s.queue.shift(); // one input per tick; with none waiting, the last one repeats
      if (next) { s.input = next.input; s.ack = next.tick; }
      this.inputs.set(s.kart, s.gone ? LEFT : s.input);
    }
    const { race } = this;
    stepRace(race, this.track, this.tune, H, this.inputs);
    if (this.mode === 'balloon' && race.started) for (const e of stepBalloons(race, this.track, H, this.inputs)) this.send(S2C.EV, e);
    if (this.mode === 'oil' && race.started) for (const e of stepOil(race, this.track, H, this.inputs)) this.send(S2C.EV, e);
    if (this.mode === 'powers' && race.started) for (const e of stepPowers(race, this.track, H, this.inputs)) this.send(S2C.EV, e);
    while (this.reported < race.order.length) {
      const k = race.order[this.reported++];
      if (!k.isBot && this.firstHuman === null) this.firstHuman = race.time;
      this.send(S2C.EV, { type: 'finish', id: k.id, time: k.finishTime });
    }
    const here = this.seats.filter((s) => !s.gone);
    const tl = this.track.length || 1, limit = Math.max(RACE_LIMIT, this.track.len / 12); // long tracks (5x, 10x) get longer
    const over = here.every((s) => race.karts[s.kart].finished) || race.time >= limit
      || (this.firstHuman !== null && race.time - this.firstHuman >= RESULTS_AFTER * tl);
    if (over || race.tick % SNAP_EVERY === 0) this.snapshot();
    if (over) this.finish();
  }
  // A preset emote from a player in this race, shown to everybody (including them); at most one per EMOTE_GAP seconds
  emote(client, e) {
    const seat = this.seats.find((x) => x.client === client && !x.gone);
    if (!seat || !Number.isInteger(e) || e < 0 || e >= EMOTES.length) return;
    if (seat.emoteAt !== undefined && this.race.tick - seat.emoteAt < EMOTE_GAP * TICK_HZ) return;
    seat.emoteAt = this.race.tick;
    this.send(S2C.EV, { type: 'emote', id: seat.kart, e });
  }
  snapshot() {
    const k = this.race.karts.map(packKart);
    const b = this.mode === 'balloon' || this.mode === 'powers' ? this.race.balloons.map((x) => [x.id, Math.round(x.s * 100) / 100, Math.round(x.d * 100) / 100, Math.round(x.vs * 100) / 100, x.owner, Math.round(x.vd * 100) / 100]) : undefined;
    const o = this.mode === 'oil' || this.mode === 'powers' ? this.race.slicks.map((x) => [x.id, Math.round(x.s * 100) / 100, Math.round(x.d * 100) / 100, x.owner]) : undefined;
    const pw = this.mode === 'powers' ? packPowers(this.race) : {};
    for (const s of this.seats) if (!s.gone) s.client.send(msg(S2C.SNAP, { tick: this.race.tick, ack: s.ack, k, b, o, ...pw }));
  }
  finish() {
    this.stop();
    const r1 = (x) => Math.round(x * 100) / 100;
    const humanIds = new Set(this.seats.map((x) => x.kart));
    const rows = standings(this.race).map((k) => ({ id: k.id, time: k.finished ? k.finishTime : null, falls: k.falls, overtakes: k.overtakes,
      maxAir: r1(k.maxAir), maxJump: r1(k.maxJump), airTime: r1(k.airTime), scrapeT: r1(k.scrapeT), human: humanIds.has(k.id) }));
    const awards = computeAwards(rows).map((a) => ({ ...a, v: r1(a.v) }));
    this.send(S2C.RESULTS, { rows, awards, league: this.score ? this.score(rows) : undefined });
    this.onDone();
  }
  drop(client) {
    const seat = this.seats.find((s) => s.client === client && !s.gone);
    if (!seat) return;
    seat.gone = true; seat.queue.length = 0;
    if (this.seats.every((s) => s.gone)) { this.stop(); this.onDone(); }
  }
  stop() { this.done = true; clearInterval(this.timer); this.timer = null; }
}
