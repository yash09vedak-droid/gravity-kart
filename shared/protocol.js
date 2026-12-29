// Messages shared by the server and the client. All are JSON objects with a type field `t`.
export const MAX_PLAYERS = 8;
export const NAME_MAX = 20; // v1.81.0: CrazyGames usernames have up to 20 letters (was 12; the name boxes still stop at 12)
export const COLORS = ['#2bb3c0', '#e8384f', '#ffb000', '#4a7bd8', '#8a5cf0', '#3fbf5a', '#f25fae', '#ff6a1a'];
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: too easy to misread
export const DEVICE_RULES = ['mixed', 'phones', 'pc'];
export const MODES = ['basic', 'balloon', 'oil', 'powers']; // balloon: aimed water balloons that knock the hit kart sideways; oil: drop slicks that take away grip
export const GAMES = ['kart', 'bumpy', 'bridge']; // which game a room plays: Gravity Karts races, Bumpy Karts sumo or Bridge Basket Blast
// Bumpy Karts room options (the same five as the solo menu); anything else falls back to the first value
export const BUMPY_OPTS = { size: ['medium', 'small', 'large'], shrink: [true, false], rounds: [2, 1, 3], floor: ['normal', 'icy'], difficulty: ['normal', 'easy', 'hard'] };
export const cleanBumpy = (o = {}, base = {}) => Object.fromEntries(Object.entries(BUMPY_OPTS).map(([k, ok]) => [k, ok.includes(o?.[k]) ? o[k] : ok.includes(base[k]) ? base[k] : ok[0]]));
// Bumpy Karts input: [tick, throttle, steer, dash]
export const packSumoIn = (tick, i) => [tick, Math.round((i.throttle || 0) * 100) / 100, Math.round((i.steer || 0) * 100) / 100, i.dash ? 1 : 0];
export function unpackSumoIn(a) {
  if (!Array.isArray(a) || !Number.isInteger(a[0]) || a[0] < 0 || !Number.isFinite(a[1]) || !Number.isFinite(a[2])) return null;
  return { tick: a[0], input: { throttle: unit(a[1], -1), steer: unit(a[2], -1), dash: a[3] === 1 } };
}
// Bridge Basket Blast room options (the same two as the solo menu) and the most players one match takes
export const BRIDGE_MAX = 6;
export const BRIDGE_OPTS = { length: ['short', 'long'], difficulty: ['normal', 'easy', 'hard'], course: ['bridge', 'wreck'] }; // v1.67.7: course 'wreck' = Wrecking Run online
export const cleanBridge = (o = {}, base = {}) => Object.fromEntries(Object.entries(BRIDGE_OPTS).map(([k, ok]) => [k, ok.includes(o?.[k]) ? o[k] : ok.includes(base[k]) ? base[k] : ok[0]]));
// Bridge input from a client: runner f (-1..1 forward), r (run), s (steer -1..1), j (jump presses so far), t (taunt); shooter y (yaw), p (pitch), u (pull);
// v1.67.7 Wrecking Run attacker: m [ms, mx] (the way to run, length up to 1), a (aim -1..1 while holding a ball), j (grab / let go / jump presses so far)
export function unpackBridgeIn(m) {
  const num = (x, lo, hi, d) => (Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
  const mv = Array.isArray(m.m) ? m.m : null;
  return { fwd: num(m.f, -1, 1, 0), run: m.r === 1, steer: num(m.s, -1, 1, 0), jc: Number.isInteger(m.j) && m.j >= 0 ? m.j : null, yaw: Number.isFinite(m.y) ? m.y : null, pitch: Number.isFinite(m.p) ? m.p : null, pull: m.u === 1,
    q: Number.isInteger(m.q) && m.q >= 0 ? m.q : null, taunt: m.t === 1, ms: mv ? num(mv[0], -1, 1, 0) : 0, mx: mv ? num(mv[1], -1, 1, 0) : 0, aim: num(m.a, -1, 1, 0), ...(mv ? { free: true } : {}), ...(mv && Number.isInteger(m.e) && m.e >= 1 && m.e <= 4 ? { tease: m.e } : {}) }; // v1.83.0: e = a Wrecking Run attacker's tease
}
export const AIM_MAX = 0.6; // radians either side of straight ahead that a balloon can be aimed

export const TICK_HZ = 120;       // server simulation and input sampling
export const SNAP_EVERY = 6;      // ticks between snapshots: 20 Hz
export const COUNTDOWN_MS = 3000; // matches race.time starting at -3 in core.js
export const START_LEAD_MS = 500; // lets the start message arrive before the countdown begins
export const INPUT_RESEND = 3;    // each input message carries this many of the latest ticks

// Monotonic milliseconds since 1970, on both sides
export const clockNow = () => performance.timeOrigin + performance.now();
// Server time at which a given simulation tick happens (startAt is the moment of GO)
export const tickTime = (startAt, tick) => startAt - COUNTDOWN_MS + (tick * 1000) / TICK_HZ;

const unit = (x, lo) => Math.max(lo, Math.min(1, x));
export const packInput = (tick, i) => [tick, Math.round(i.steer * 100) / 100, Math.round(i.brake * 100) / 100, i.tuck ? 1 : 0, i.throw ? 1 : 0, i.boost ? 1 : 0, Math.round((i.aim || 0) * 100) / 100, i.analog ? 1 : 0, i.respawn ? 1 : 0];
// Returns { tick, input } or null for anything malformed
export function unpackInput(a, assist) {
  if (!Array.isArray(a) || !Number.isInteger(a[0]) || a[0] < 0 || !Number.isFinite(a[1]) || !Number.isFinite(a[2])) return null;
  return { tick: a[0], input: { steer: unit(a[1], -1), brake: unit(a[2], 0), tuck: a[3] ? 1 : 0, throw: a[4] ? 1 : 0, boost: a[5] ? 1 : 0, aim: Number.isFinite(a[6]) ? Math.max(-AIM_MAX, Math.min(AIM_MAX, a[6])) : 0, analog: a[7] === 1, respawn: a[8] ? 1 : 0, assist: !!assist } };
}

// Teasing emotes: a fixed set, no free text (rooms are friends only, and nothing can be typed at anyone)
export const EMOTES = ['😜', '😂', '😎', '🐢', '👋', '😴'];
// Room text chat: friends in the same room only. Shown with textContent everywhere, never as HTML.
export const CHAT_MAX = 80, CHAT_GAP_MS = 900, CHAT_BURST = 5, CHAT_BURST_MS = 10000, CHAT_KEEP = 20;
export const cleanChat = (t) => (typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX).trim() : '');
export const EMOTE_GAP = 1.5; // seconds between emotes from one player
export const C2S = { HELLO: 'hello', CREATE: 'create', JOIN: 'join', LEAVE: 'leave', READY: 'ready', SETTINGS: 'settings', START: 'start', KICK: 'kick', INPUT: 'input', PING: 'ping', EMOTE: 'emote', CHAT: 'chat', PAD_HOST: 'padhost', PAD_JOIN: 'padjoin', PAD_RELAY: 'padrelay' };
export const S2C = { WELCOME: 'welcome', LOBBY: 'lobby', NOTICE: 'notice', KICKED: 'kicked', ERR: 'err', PONG: 'pong', START: 'start', SNAP: 'snap', EV: 'ev', RESULTS: 'results', PAD: 'pad', CHAT: 'chat' };

export const msg = (t, data = {}) => JSON.stringify({ ...data, t });
export function parse(raw) {
  try { const m = JSON.parse(raw); return m && typeof m.t === 'string' ? m : null; } catch { return null; }
}
export const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX).trim() : '') || 'Racer';
export const cleanCode = (c) => (typeof c === 'string' ? c.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) : '');
export const deviceAllowed = (rule, device) => rule === 'mixed' || (rule === 'phones') === (device === 'phone');

// Phone as a controller: a PC page asks for a 5-digit code, the phone page joins with it, and the server only
// pairs them and passes messages along (the inputs themselves go straight phone -> PC when WebRTC connects).
export const CHAR_COUNT = 8; // the classic mascot's head items 0-7 (names live in client/models.js)
// v1.68.0: playable characters (Yash's sheet): look values CHAR_BASE + i. 8 and 9 stay unused (8 is the old racing helmet).
export const CHARACTERS = [['bolt', 'Bolt'], ['beats', 'Beats'], ['checkers', 'Checkers'], ['bow', 'Bow'], ['froggy', 'Froggy'], ['ace', 'Ace'], ['pixel', 'Pixel'], ['blaze', 'Blaze'], ['stella', 'Stella'], ['frost', 'Frost']];
export const CHAR_BASE = 10;
export const isCharacter = (c) => Number.isInteger(c) && c >= CHAR_BASE && c < CHAR_BASE + CHARACTERS.length;
export const cleanChar = (c, fallback = 0) => (Number.isInteger(c) && ((c >= 0 && c < CHAR_COUNT) || isCharacter(c)) ? c : fallback);
export const PAD_CODE_LEN = 5;
export const PAD_STALE_MS = 400;   // no input for this long: the PC lets go of every pad button
export const PAD_BEAT_MS = 100;    // the phone repeats an unchanged state at this rate
export const cleanPadCode = (c) => (typeof c === 'string' ? c.replace(/\D/g, '').slice(0, PAD_CODE_LEN) : '');
// Pad state <-> a short array: [seq, steer*100, brake*100, tuck, throw, boost]
export const packPad = (seq, p) => [seq, Math.round(p.steer * 100), Math.round(p.brake * 100), p.tuck ? 1 : 0, p.throw ? 1 : 0, p.boost ? 1 : 0];
export function unpackPad(a) {
  if (!Array.isArray(a) || a.length < 6 || !a.every(Number.isFinite)) return null;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  return { seq: a[0], steer: clamp(a[1] / 100, -1, 1), brake: clamp(a[2] / 100, 0, 1), tuck: a[3] ? 1 : 0, throw: a[4] ? 1 : 0, boost: a[5] ? 1 : 0 };
}
