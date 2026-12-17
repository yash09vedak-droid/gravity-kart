// v1.49: the player's progress (coins, finished missions, totals). Pure logic, no storage, no screen.
// Every change is an "op" applied by applyOp. The same function will run on the server in v1.50 (shared wallet),
// so ops are idempotent (an op id is applied once) and the numbers are checked here, not trusted.
import { MISSION_BY_ID, MISSIONS, WIN_MIN_RIVALS, titleFor } from './missions.js';

export const PROGRESS_V = 1;
export const MAX_RACE_COINS = 150;   // one race can never pay more than this (missions are paid on top, from the table)
export const SEEN_KEEP = 200;        // op ids remembered, to ignore a repeat
import { TRACK_COUNT } from './tracks.js';
import { shopItem, cleanKart, DEFAULT_KART } from './garage.js';
export { TRACK_COUNT };

export const newProgress = () => ({
  v: PROGRESS_V, coins: 0, earned: 0, done: {},
  totals: { races: 0, wins: 0, km: 0, tracksDone: [], tracksWon: [], sessions: 0, again: 0, lastPlayed: 0 },
  owned: [], look: {}, title: null, plate: '', seen: [],
});

const num = (x, lo, hi, d = 0) => (Number.isFinite(+x) ? Math.max(lo, Math.min(hi, +x)) : d);
const idList = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => Number.isInteger(x) && x >= 0 && x < TRACK_COUNT))].sort((p, q) => p - q) : []);

// Anything read from storage or the network goes through here first.
export function cleanProgress(raw) {
  const p = newProgress();
  if (!raw || typeof raw !== 'object') return p;
  p.coins = Math.floor(num(raw.coins, 0, 1e9)); p.earned = Math.floor(num(raw.earned, 0, 1e9));
  if (raw.done && typeof raw.done === 'object') for (const id of Object.keys(raw.done)) if (MISSION_BY_ID[id]) p.done[id] = num(raw.done[id], 0, 1e15, 1);
  const t = raw.totals || {};
  p.totals = { races: Math.floor(num(t.races, 0, 1e7)), wins: Math.floor(num(t.wins, 0, 1e7)), km: Math.round(num(t.km, 0, 1e7) * 100) / 100,
    tracksDone: idList(t.tracksDone), tracksWon: idList(t.tracksWon), sessions: Math.floor(num(t.sessions, 0, 1e7)), again: Math.floor(num(t.again, 0, 1e7)), lastPlayed: num(t.lastPlayed, 0, 1e15) };
  if (Array.isArray(raw.owned)) p.owned = [...new Set(raw.owned.filter((x) => typeof x === 'string' && x.length < 40))].slice(0, 500);
  if (raw.look && typeof raw.look === 'object') for (const [k, v] of Object.entries(raw.look)) if (typeof v === 'string' && v.length < 40 && k.length < 20) p.look[k] = v;
  p.title = titleFor(p.done);
  p.plate = typeof raw.plate === 'string' ? raw.plate.slice(0, 12) : '';
  p.seen = Array.isArray(raw.seen) ? raw.seen.filter((x) => typeof x === 'string').slice(-SEEN_KEEP) : [];
  return p;
}

// ---------- coins for one race ----------
// summary: { finished, place, rivals, falls } and awards: how many awards this player won
export function kmCoins(km) { return Math.round(10 * Math.pow(Math.max(0.5, (km || 1.2) / 1.2), 0.7)); } // v1.50: by distance (10 for a 1.2 km run, 27 for 5 km, 50 for 12 km); this replaced the 3x / 5x length factor
export const lengthCoins = (length) => kmCoins(1.2 * (length || 1)); // old name, still takes the old length factor
export function raceCoins(s, awards = 0) {
  if (!s || !s.finished) return { total: 0, parts: [] };
  const parts = [['Finish', kmCoins(s.km)]];
  if (s.rivals >= WIN_MIN_RIVALS) { const b = { 1: 20, 2: 12, 3: 6 }[s.place]; if (b) parts.push([s.place === 1 ? 'Win' : s.place === 2 ? '2nd place' : '3rd place', b]); }
  if (!s.falls) parts.push(['Clean race', 5]);
  if (awards > 0) parts.push([awards === 1 ? 'Award' : awards + ' awards', 5 * awards]);
  return { total: Math.min(MAX_RACE_COINS, parts.reduce((a, [, n]) => a + n, 0)), parts };
}

// ---------- totals ----------
// info: { km, track, won }. Returns new totals (does not change the old ones).
export function bumpTotals(t, info) {
  const n = { ...t, tracksDone: [...t.tracksDone], tracksWon: [...t.tracksWon] };
  n.races++; if (info.won) n.wins++;
  n.km = Math.round((n.km + num(info.km, 0, 60)) * 100) / 100;
  if (Number.isInteger(info.track) && info.track >= 0 && info.track < TRACK_COUNT) {
    if (!n.tracksDone.includes(info.track)) n.tracksDone.push(info.track);
    if (info.won && !n.tracksWon.includes(info.track)) n.tracksWon.push(info.track);
  }
  return n;
}

export const newOpId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- ops ----------
// race:  { id, t:'race', coins, missions:[ids], track, won, km, at, newSession }
// again: { id, t:'again' }
// bonus: { id: 'x2' + raceOpId, t:'bonus', coins }  (v1.54: coins from a rewarded ad on CrazyGames; once per race, because the id repeats)
// Returns { data, ok, why }. data is a new object; the old one is never changed. A repeat of a seen id is ok:false why:'seen' and changes nothing.
export function applyOp(data, op) {
  const p = cleanProgress(data);
  if (!op || typeof op !== 'object' || typeof op.id !== 'string' || !op.id || op.id.length > 40) return { data: p, ok: false, why: 'bad op' };
  if (p.seen.includes(op.id)) return { data: p, ok: false, why: 'seen' };
  const done = () => { p.seen = [...p.seen, op.id].slice(-SEEN_KEEP); p.title = titleFor(p.done); return { data: p, ok: true }; };
  if (op.t === 'again') { p.totals.again++; return done(); }
  if (op.t === 'bonus') { const coins = Math.floor(num(op.coins, 0, MAX_RACE_COINS)); p.coins += coins; p.earned += coins; return done(); }
  if (op.t === 'race') {
    let coins = Math.floor(num(op.coins, 0, MAX_RACE_COINS));
    const at = num(op.at, 0, 1e15, Date.now());
    for (const id of Array.isArray(op.missions) ? op.missions : []) {
      const m = MISSION_BY_ID[id];
      if (!m) return { data: cleanProgress(data), ok: false, why: 'unknown mission' };
      if (p.done[id]) continue;
      p.done[id] = at; coins += m.reward;
    }
    p.coins += coins; p.earned += coins;
    p.totals = bumpTotals(p.totals, { km: op.km, track: op.track, won: !!op.won });
    if (op.newSession) p.totals.sessions++;
    p.totals.lastPlayed = at;
    return done();
  }
  if (op.t === 'buy') { // v1.67: { id, t:'buy', item:'kart:<id>' }. The price comes from the catalogue, never from the op.
    const it = shopItem(op.item);
    if (!it) return { data: cleanProgress(data), ok: false, why: 'unknown item' };
    if (it.price === 0 || p.owned.includes(op.item)) return { data: cleanProgress(data), ok: false, why: 'owned' };
    if (p.coins < it.price) return { data: cleanProgress(data), ok: false, why: 'coins' };
    p.coins -= it.price; p.owned = [...p.owned, op.item];
    if (op.equip) p.look = { ...p.look, [it.slot]: it.id };
    return done();
  }
  if (op.t === 'equip') { // v1.67: { id, t:'equip', item:'kart:<id>' } (free items, or ones you own)
    const it = shopItem(op.item);
    if (!it) return { data: cleanProgress(data), ok: false, why: 'unknown item' };
    if (it.price > 0 && !p.owned.includes(op.item)) return { data: cleanProgress(data), ok: false, why: 'not owned' };
    p.look = { ...p.look, [it.slot]: it.id };
    return done();
  }
  return { data: cleanProgress(data), ok: false, why: 'unknown op' };
}
// v1.67: the kart this player drives (falls back to the free toy kart if the saved one is unknown or not owned)
export function kartOf(p) { const id = cleanKart(p?.look?.kart); return id === DEFAULT_KART || (p.owned || []).includes('kart:' + id) ? id : DEFAULT_KART; }

export const MISSION_COINS_TOTAL = MISSIONS.reduce((a, m) => a + m.reward, 0);
