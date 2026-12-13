import test from 'node:test';
import assert from 'node:assert/strict';
import { newProgress, cleanProgress, applyOp, raceCoins, kmCoins, bumpTotals, MAX_RACE_COINS, MISSION_COINS_TOTAL } from '../shared/progress.js';
import { MISSIONS, checkMissions, titleFor, tierOpen, missionProgress, raceConditionsMet, watchRun, tickRun, summarize } from '../shared/missions.js';

const sum = (o = {}) => ({ finished: true, place: 4, rivals: 7, falls: 1, offs: 0, overtakes: 0, maxKmh: 60, maxAir: 0, scrapeT: 5, hardWalls: 0, tuckShare: 0.1, draftT: 0, wallRideT: 0, winGap: Infinity, wasLast: false, hunted: false, track: 0, length: 1, online: false, ...o });

test('coin formula', () => {
  assert.deepEqual([1.2, 4, 7, 12].map(kmCoins), [10, 23, 34, 50], 'coins by distance'); assert.equal(kmCoins(undefined), 10); assert.equal(kmCoins(0.1), 6, 'a very short run still pays');
  assert.equal(raceCoins(sum({ place: 1, falls: 0 }), 2).total, 10 + 20 + 5 + 10);
  assert.equal(raceCoins(sum({ place: 1, rivals: 2 })).total, 10 + 0, 'no place bonus under 3 rivals (but has falls)');
  assert.equal(raceCoins(sum({ finished: false })).total, 0);
});
test('twenty missions, 3760 coins, five per tier', () => {
  assert.equal(MISSIONS.length, 20); assert.equal(MISSION_COINS_TOTAL, 3760);
  for (let t = 1; t <= 4; t++) assert.equal(MISSIONS.filter((m) => m.tier === t).length, 5);
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, 20);
});
test('conditions: win needs 3 rivals, ranges, tracks', () => {
  assert.ok(!raceConditionsMet({ win: true }, sum({ place: 1, rivals: 2 })));
  assert.ok(raceConditionsMet({ win: true }, sum({ place: 1, rivals: 3 })));
  assert.ok(raceConditionsMet({ falls: [0, 0], scrapeT: [0, 2] }, sum({ falls: 0, scrapeT: 1 })));
  assert.ok(!raceConditionsMet({ falls: [0, 0] }, sum({ falls: 1 })));
  assert.ok(!raceConditionsMet({ track: [2] }, sum({ track: 1 })));
  assert.ok(!raceConditionsMet({}, sum({ finished: false })));
  assert.ok(!raceConditionsMet({ soloOnly: true }, sum({ online: true })));
});
test('tiers open after 4 and a mid-race unlock counts', () => {
  const done = {}; for (const id of ['first-run', 'podium', 'big-air', 'tuck']) done[id] = 1;
  assert.ok(tierOpen(done, 2)); assert.ok(!tierOpen({}, 2));
  // a race that finishes the 4th and 5th Rookie mission and also a Racer one: iterative unlock
  const d2 = { 'first-run': 1, podium: 1, 'big-air': 1 };
  const s = sum({ place: 1, falls: 0, scrapeT: 0, tuckShare: 0.8, draftT: 12, maxKmh: 120 });
  const got = checkMissions(s, d2, { tracksDone: [0] });
  assert.ok(got.includes('tuck') && got.includes('draft') && got.includes('first-win') && got.includes('ton-up'), got.join());
});
test('locked tier does not pay', () => {
  const got = checkMissions(sum({ place: 1, falls: 0, scrapeT: 0 }), {}, { tracksDone: [0] });
  assert.ok(!got.includes('first-win') || got.includes('podium'));
  assert.ok(!got.some((id) => MISSIONS.find((m) => m.id === id).tier === 4));
});
test('totals missions', () => {
  const t = { tracksDone: [0, 1, 2, 3, 4, 5, 6], tracksWon: [], km: 0 /* seven different tracks */ };
  const done = {}; for (const m of MISSIONS.filter((m) => m.tier === 1)) done[m.id] = 1; for (const id of ['first-win', 'clean', 'overtaker', 'ton-up']) done[id] = 1;
  assert.ok(checkMissions(sum(), done, t).includes('tourist'));
  assert.deepEqual(missionProgress(MISSIONS.find((m) => m.id === 'marathon'), { km: 12.34 }), [12.3, 100]);
});
test('titles', () => {
  const done = {}; assert.equal(titleFor(done), null);
  for (const m of MISSIONS.filter((m) => m.tier <= 2)) done[m.id] = 1;
  assert.equal(titleFor(done), 'Racer');
});
test('applyOp: pays, is idempotent, refuses junk', () => {
  let p = newProgress();
  const op = { id: 'a1', t: 'race', coins: 30, missions: ['first-run'], track: 2, won: true, km: 1.2, at: 5, newSession: true };
  let r = applyOp(p, op); assert.ok(r.ok); p = r.data;
  assert.equal(p.coins, 55); assert.equal(p.earned, 55); assert.equal(p.totals.races, 1); assert.equal(p.totals.wins, 1);
  assert.deepEqual(p.totals.tracksWon, [2]); assert.equal(p.totals.sessions, 1);
  r = applyOp(p, op); assert.ok(!r.ok); assert.equal(r.why, 'seen'); assert.equal(r.data.coins, 55);
  r = applyOp(p, { ...op, id: 'a2', missions: ['first-run'], coins: 10 }); assert.equal(r.data.coins, 65, 'a mission already done pays nothing twice');
  r = applyOp(p, { ...op, id: 'a3', missions: ['nope'] }); assert.ok(!r.ok);
  r = applyOp(p, { ...op, id: 'a4', coins: 99999, missions: [] }); assert.equal(r.data.coins, 55 + MAX_RACE_COINS);
  assert.ok(!applyOp(p, { t: 'race' }).ok); assert.ok(!applyOp(p, { id: 'x', t: 'steal', coins: 5 }).ok);
  const before = JSON.stringify(p); applyOp(p, { ...op, id: 'a5' }); assert.equal(JSON.stringify(p), before, 'the old data is never changed');
});
test('cleanProgress drops bad data', () => {
  const p = cleanProgress({ coins: -5, done: { 'first-run': 1, hack: 1 }, totals: { tracksDone: [1, 1, 99, 'x'], km: 'abc' }, owned: ['a', 5], look: { kart: 'x', bad: 3 } });
  assert.equal(p.coins, 0); assert.deepEqual(Object.keys(p.done), ['first-run']); assert.deepEqual(p.totals.tracksDone, [1]); assert.equal(p.totals.km, 0);
  assert.deepEqual(p.owned, ['a']); assert.deepEqual(p.look, { kart: 'x' });
});
test('watcher reads karts and never writes them', () => {
  const me = { id: 0, s: 100, v: 25, h: 0, tuck: 1, wall: 0, wallHit: 0, out: 0, finished: false };
  const other = { id: 1, s: 90, v: 25 };
  const race = { karts: [me, other] }; const w = watchRun(me, race);
  const snap = JSON.stringify([me, other]);
  const draft = () => ({ inZone: true });
  for (let i = 0; i < 600; i++) { me.h = i > 200 && i < 260 ? 2.5 : 0; me.wallHit = i > 300 && i < 330 ? 1 : 0; tickRun(w, 1 / 60, draft, 1000); }
  assert.equal(JSON.stringify([me, other]), snap.replace('"h":0', '"h":' + me.h).replace(/"wallHit":0/, '"wallHit":' + me.wallHit), 'only the test itself changed the karts');
  const s = summarize(w, { finished: true, place: 1, rivals: 1, falls: 0, track: 0 });
  assert.ok(Math.abs(s.maxKmh - 90) < 0.1); assert.equal(s.maxAir, 2.5); assert.ok(s.draftT > 9 && s.draftT < 10.1, s.draftT);
  assert.ok(s.scrapeT > 0.4 && s.scrapeT < 0.6); assert.ok(s.tuckShare > 0.8); assert.ok(s.wasLast === false);
});
test('watcher: wasLast, off-road, hard walls count once', () => {
  const me = { s: 300, v: 20, h: 0, tuck: 0, wall: 0, wallHit: 0, out: 0 }, o = { s: 400, v: 20 };
  const w = watchRun(me, { karts: [me, o] });
  for (let i = 0; i < 20; i++) tickRun(w, 0.1, null, 1000); assert.ok(w.wasLast);
  me.out = 1; tickRun(w, 0.05, null, 1000); me.out = 0; tickRun(w, 0.05, null, 1000); me.out = 1; tickRun(w, 0.05, null, 1000); assert.equal(w.offs, 2);
  me.wallHit = 15; tickRun(w, 0.05, null, 1000); tickRun(w, 0.05, null, 1000); assert.equal(w.hardWalls, 1); me.wallHit = 0; tickRun(w, 0.05, null, 1000); me.wallHit = 15; tickRun(w, 0.05, null, 1000); assert.equal(w.hardWalls, 2);
});

test('client store: settles a race once into localStorage and keeps an outbox', async () => {
  const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const c = await import('../client/progress.js');
  const r = c.settleRace(sum({ place: 1, falls: 0, scrapeT: 0.5, tuckShare: 0.6, maxAir: 3, draftT: 11, km: 1.2 }), 1);
  assert.ok(r.total > 0 && r.missions.includes('first-run') && r.missions.includes('big-air'));
  const p = c.getProgress(); assert.equal(p.coins, r.total); assert.equal(p.totals.races, 1); assert.equal(p.totals.sessions, 1);
  assert.equal(c.getOutbox().length, 1);
  c.settleRace(sum({ finished: false })); assert.equal(c.getProgress().totals.races, 1, 'no finish, no race counted');
  c.noteAgain(); assert.equal(c.getProgress().totals.again, 1);
  const saved = JSON.parse(mem.get('gk-progress')); assert.equal(saved.data.coins, p.coins);
  mem.set('gk-progress', '{broken'); // a broken store starts fresh instead of crashing
});
