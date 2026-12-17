// v1.49: the player's progress on this device (coins, missions, totals), kept in localStorage under gk-progress.
// Every change is an op (shared/progress.js). Ops also wait in an outbox so v1.50 can send them to the shared wallet.
import { cleanProgress, applyOp, newOpId, raceCoins, bumpTotals, kartOf } from '../shared/progress.js';
import { checkMissions, MISSION_BY_ID } from '../shared/missions.js';

const KEY = 'gk-progress', OUT_KEEP = 300;
let data, outbox = [];
function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); data = cleanProgress(j && j.data); outbox = Array.isArray(j && j.outbox) ? j.outbox.filter((o) => o && typeof o.id === 'string').slice(-OUT_KEEP) : []; }
  catch { data = cleanProgress(null); outbox = []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify({ data, outbox })); } catch { /* private mode or full: the session still works */ } }
load();

export const getProgress = () => data;
export const getOutbox = () => outbox;
export const clearOutbox = (ids) => { const gone = new Set(ids); outbox = outbox.filter((o) => !gone.has(o.id)); save(); };
export const replaceProgress = (d) => { data = cleanProgress(d); save(); }; // v1.50: the shared copy replaces this one

function push(op) {
  const r = applyOp(data, op);
  if (!r.ok) return false;
  data = r.data; outbox.push(op); if (outbox.length > OUT_KEEP) outbox.shift(); save(); return true;
}

let sessionCounted = false;
// summary: from summarize() in shared/missions.js; awards: awards this player won. Returns what to show on the results screen.
// Pays once: the caller guards with a per-race flag.
export function settleRace(summary, awards = 0) {
  const c = raceCoins(summary, awards);
  if (!summary.finished) return { coins: 0, parts: [], missions: [], total: 0 };
  const won = summary.place === 1 && summary.rivals >= 3;
  const totals = bumpTotals(data.totals, { km: summary.km, track: summary.track, won }); // totals as they will be after this race
  const got = checkMissions(summary, data.done, totals);
  const op = { id: newOpId(), t: 'race', coins: c.total, missions: got, track: summary.track, won, km: summary.km, at: Date.now(), newSession: !sessionCounted };
  if (!push(op)) return { coins: 0, parts: [], missions: [], total: 0 };
  sessionCounted = true;
  const bonus = got.reduce((a, id) => a + MISSION_BY_ID[id].reward, 0);
  return { coins: c.total, parts: c.parts, missions: got, bonus, total: c.total + bonus, raceId: op.id };
}
// v1.54: the race's coins again, after a rewarded ad (CrazyGames). Pays once per race.
export function doubleCoins(raceId, coins) { return !!raceId && coins > 0 && push({ id: 'x2' + raceId, t: 'bonus', coins }); }
export function noteAgain() { push({ id: newOpId(), t: 'again' }); }
// v1.67: the Garage. Returns { ok, why } (why: 'coins', 'owned', 'not owned', 'unknown item').
function tryOp(op) { const r = applyOp(data, op); if (!r.ok) return r; data = r.data; outbox.push(op); if (outbox.length > OUT_KEEP) outbox.shift(); save(); return { ok: true }; }
export const buyItem = (item, equip = true) => tryOp({ id: newOpId(), t: 'buy', item, equip });
export const equipItem = (item) => tryOp({ id: newOpId(), t: 'equip', item });
export const myKart = () => kartOf(data);
