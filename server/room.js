import { TUNE_DEFAULT } from '../shared/core.js';
import { TRACK_COUNT, ALL_LENGTHS, lengthsOf } from '../shared/tracks.js';
import { MAX_PLAYERS, BRIDGE_MAX, COLORS, DEVICE_RULES, MODES, GAMES, cleanBumpy, cleanBridge, S2C, msg, deviceAllowed, clockNow, cleanChat, CHAT_GAP_MS, CHAT_BURST, CHAT_BURST_MS, CHAT_KEEP } from '../shared/protocol.js';
import { RaceRun } from './race.js';
import { SumoRun } from './sumo.js';
import { BridgeRun } from './bridge.js';
import { leaguePoints } from '../shared/awards.js';

const TUNE_RANGE = { slope: [0.6, 2.2], grip: [0.5, 1.6], drag: [0.3, 2], brake: [0.4, 2], skill: [0.4, 1.1], rub: [0, 1], tyre: [0, 2], skiSteer: [0.5, 1.6] };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const RULE_NAME = { phones: 'phones only', pc: 'PC only' };

// One room: lobby, settings and the running race. A client is { id, name, color, device, ready, send(string) }.
// Methods that can be refused return an error message, or null when they worked.
export class Room {
  constructor(code, { now = clockNow } = {}) {
    this.code = code;
    this.now = now;
    this.race = null; // RaceRun while a race is on
    this.league = new Map(); // night league: lowercase name -> { name, points, wins, races }; lives as long as the room
    this.players = []; // join order: the first one is the host
    this.settings = { game: 'kart', bumpy: cleanBumpy(), bridge: cleanBridge(), bots: 5, deviceRule: 'mixed', mode: 'basic', boosts: 0, oils: 3, narrow: false, lanes: false, ghost: false, length: 1, track: 0, tune: { ...TUNE_DEFAULT } };
  }
  get host() { return this.players[0] || null; }
  get cap() { return this.settings.game === 'bridge' ? BRIDGE_MAX : MAX_PLAYERS; } // Bridge Basket Blast seats 6, the kart games 8
  get botCount() { return Math.max(0, Math.min(this.settings.bots, this.cap - this.players.length)); }

  freeColor(wanted) {
    const taken = new Set(this.players.map((p) => p.color));
    return taken.has(wanted) ? COLORS.findIndex((_, i) => !taken.has(i)) : wanted;
  }
  add(client) {
    if (client.token && this.banned?.has(client.token)) return 'The host removed you from that room.';
    if (this.race) return (this.race.game || 'kart') === 'kart' ? 'That room is mid-race. Try again in a minute.' : 'That room is mid-match. Try again in a minute.';
    if (this.players.length >= this.cap) return this.settings.game === 'bridge' ? 'That room is full (6 players for Bridge Basket Blast).' : 'That room is full (8 racers).';
    if ((this.settings.game === 'bridge') !== (client.page === 'bridge')) return this.settings.game === 'bridge' ? 'That room is playing Bridge Basket Blast. Open the Bridge game page to join it.' : 'That room is for the kart games. On the Bridge game page, make a new room.';
    const rule = this.settings.deviceRule;
    if (!deviceAllowed(rule, client.device)) return `That room is ${RULE_NAME[rule]}.`;
    client.color = this.freeColor(client.color);
    if (!Number.isInteger(client.char)) client.char = client.color % 8;
    client.ready = false;
    this.players.push(client);
    this.broadcast();
    for (const line of this.chatLog || []) client.send(line); // a late joiner sees the last few messages
    return null;
  }
  // v1.49.2: the host removes a player from the room (lobby only). Returns the removed client, or an error message.
  // The player's token is remembered, so they cannot walk straight back in with the code; a new room is always open to them.
  kickTarget(client, id) {
    if (client !== this.host) return 'Only the host can remove players.';
    if (this.race) return 'Wait until the race is over to remove someone.';
    const t = this.players.find((p) => p.id === id);
    if (!t) return 'That player is not in the room.';
    if (t === client) return 'You cannot remove yourself. Press Leave instead.';
    if (t.token) (this.banned ||= new Set()).add(t.token);
    return t;
  }
  remove(client) {
    const i = this.players.indexOf(client);
    if (i < 0) return;
    this.players.splice(i, 1);
    this.race?.drop(client);
    this.broadcast();
  }
  setProfile(client, name, color, char, kart) {
    client.name = name;
    if (Number.isInteger(char)) client.char = char;
    if (kart) client.kart = kart;
    let err = null;
    if (color !== client.color) {
      if (this.players.some((p) => p !== client && p.color === color)) err = 'Someone already has that colour.';
      else client.color = color;
    }
    this.broadcast();
    return err;
  }
  setReady(client, on) { client.ready = !!on; this.broadcast(); return null; }
  setSettings(client, m) {
    if (client !== this.host) return 'Only the host can change settings.';
    if (this.race) return 'Wait for the race to finish.';
    if (GAMES.includes(m.game)) {
      if ((m.game === 'bridge') !== (client.page === 'bridge')) return 'That game is played from its own page.';
      if (m.game === 'bridge' && this.players.length > BRIDGE_MAX) return `Bridge Basket Blast takes up to ${BRIDGE_MAX} players: ${this.players.length} are in this room.`;
      this.settings.game = m.game;
    }
    if (m.bridge && typeof m.bridge === 'object') this.settings.bridge = cleanBridge(m.bridge, this.settings.bridge);
    if (m.bumpy && typeof m.bumpy === 'object') this.settings.bumpy = cleanBumpy(m.bumpy, this.settings.bumpy);
    if (DEVICE_RULES.includes(m.deviceRule)) {
      const out = this.players.find((p) => !deviceAllowed(m.deviceRule, p.device));
      if (out) return `Can't set ${RULE_NAME[m.deviceRule]}: ${out.name} is on a ${out.device === 'pc' ? 'PC' : 'phone'}.`;
      this.settings.deviceRule = m.deviceRule;
    }
    if (Number.isInteger(m.boosts)) this.settings.boosts = clamp(m.boosts, 0, 10);
    if (typeof m.narrow === 'boolean') this.settings.narrow = m.narrow;
    if (typeof m.lanes === 'boolean') this.settings.lanes = m.lanes;
    if (typeof m.ghost === 'boolean') this.settings.ghost = m.ghost;
    if (ALL_LENGTHS.includes(m.length)) this.settings.length = m.length;
    if (Number.isInteger(m.oils)) this.settings.oils = clamp(m.oils, 1, 10);
    if (MODES.includes(m.mode)) this.settings.mode = m.mode;
    if (Number.isInteger(m.track) && m.track >= 0 && m.track < TRACK_COUNT) this.settings.track = m.track;
    if (!lengthsOf(this.settings.track).includes(this.settings.length)) this.settings.length = 1; // a track only has the lengths it was designed in
    if (Number.isInteger(m.bots)) this.settings.bots = clamp(m.bots, 0, MAX_PLAYERS - 1);
    this.setTune(m.tune);
    this.broadcast();
    return null;
  }
  setTune(tune) {
    if (!tune || typeof tune !== 'object') return;
    for (const [k, [a, b]] of Object.entries(TUNE_RANGE)) if (Number.isFinite(tune[k])) this.settings.tune[k] = clamp(tune[k], a, b);
  }
  start(client, m = {}) {
    if (client !== this.host) return 'Only the host can start.';
    if (this.race) return 'A race is already running.';
    const waiting = this.players.filter((p) => p !== this.host && !p.ready);
    if (waiting.length) return `Waiting for: ${waiting.map((p) => p.name).join(', ')}`;
    this.setTune(m.tune); // the host's sliders as they are right now
    this.broadcast();
    if (this.settings.game === 'bridge') {
      this.race = new BridgeRun({ players: [...this.players], bots: this.botCount, options: this.settings.bridge, now: this.now, onDone: () => this.raceOver() });
      this.race.begin();
      return null;
    }
    if (this.settings.game === 'bumpy') {
      this.race = new SumoRun({ players: [...this.players], bots: this.botCount, options: this.settings.bumpy, now: this.now, onDone: () => this.raceOver() });
      this.race.begin();
      return null;
    }
    this.race = new RaceRun({ players: [...this.players], bots: this.botCount, tune: this.settings.tune, mode: this.settings.mode, boosts: this.settings.boosts, oils: this.settings.oils, narrow: this.settings.narrow, lanes: this.settings.lanes, ghost: this.settings.ghost, length: this.settings.length, track: this.settings.track, now: this.now, score: (rows) => this.scoreLeague(rows), onDone: () => this.raceOver() });
    this.race.begin();
    return null;
  }
  emote(client, m) { this.race?.emote(client, m.e); return null; }
  // Text chat to everyone in the room (lobby, race and results alike). A short gap between messages and at most a few per 10 s.
  chat(client, m, now = Date.now()) {
    const text = cleanChat(m.text); if (!text) return null;
    const recent = (client.chatAt || []).filter((t) => now - t < CHAT_BURST_MS);
    if (recent.length && now - recent[recent.length - 1] < CHAT_GAP_MS) return null; // too quick: dropped quietly
    if (recent.length >= CHAT_BURST) return 'Slow down a little: chat is limited to a few messages every 10 seconds.';
    client.chatAt = [...recent, now];
    const line = msg(S2C.CHAT, { id: client.id, name: client.name, color: client.color, text });
    (this.chatLog || (this.chatLog = [])).push(line); if (this.chatLog.length > CHAT_KEEP) this.chatLog.shift();
    this.send(line); return null;
  }
  input(client, m) { this.race?.input(client, m); return null; } // late inputs after the finish are ignored
  // Points by finishing place among all racers (bots take places but are not in the table); only finishers score.
  scoreLeague(rows) {
    const humans = new Map(this.race.seats.map((x) => [x.kart, x.client]));
    rows.forEach((r, place) => {
      const c = humans.get(r.id); if (!c || r.time === null) return;
      const key = String(c.name).toLowerCase();
      const e = this.league.get(key) || { name: c.name, points: 0, wins: 0, races: 0 };
      e.name = c.name; e.points += leaguePoints(place); e.races++; if (place === 0) e.wins++;
      this.league.set(key, e);
    });
    return [...this.league.values()].sort((a, b) => b.points - a.points || b.wins - a.wins).slice(0, 8);
  }
  raceOver() {
    this.race = null;
    for (const p of this.players) p.ready = false;
    this.broadcast();
  }
  stop() { this.race?.stop(); this.race = null; }

  lobby() {
    return msg(S2C.LOBBY, {
      code: this.code, host: this.host?.id ?? null,
      players: this.players.map(({ id, name, color, char, kart, device, ready }) => ({ id, name, color, char, kart, device, ready })),
      settings: { ...this.settings, bots: this.botCount },
    });
  }
  send(text) { for (const p of this.players) p.send(text); }
  broadcast() { this.send(this.lobby()); }
}
