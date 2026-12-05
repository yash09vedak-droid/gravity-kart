import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAwards, leaguePoints, LEAGUE_POINTS } from '../shared/awards.js';
import { Room } from '../server/room.js';
import { RaceRun } from '../server/race.js';
import { tickTime } from '../shared/protocol.js';

const row = (id, o = {}) => ({ id, time: 60 + id, falls: 0, overtakes: 0, maxAir: 0, airTime: 0, scrapeT: 0, human: true, ...o });

test('awards: each goes to the right racer and tiny numbers are not awarded', () => {
  const rows = [row(0, { maxAir: 2.5, airTime: 2 }), row(1, { overtakes: 4, maxAir: 0.3, time: 60.2 }), row(2, { falls: 1 }), row(3, { human: false, overtakes: 9 })];
  const a = Object.fromEntries(computeAwards(rows).map((x) => [x.key, x]));
  assert.equal(a.air.id, 0); assert.equal(a.hang.id, 0);
  assert.equal(a.overtakes.id, 1, 'bots do not win overtakes');
  assert.equal(a.clean.id, 0, 'no falls, least wall time (ties go to the first)');
  assert.equal(a.photo.id, 0, 'racers 0 and 1 finished 0.2 s apart');
  assert.ok(!computeAwards([row(0), row(1, { time: 70 })]).some((x) => x.key === 'air' || x.key === 'photo'));
  assert.deepEqual(computeAwards([row(0, { time: null })]), [], 'nobody finished');
});

test('league points: 10, 8, 6 ... and nothing past eighth', () => {
  assert.equal(leaguePoints(0), 10); assert.equal(leaguePoints(7), 1); assert.equal(leaguePoints(8), 0);
  assert.equal(LEAGUE_POINTS.length, 8);
});

test('room league adds up over races, keyed by name, and survives a rematch', () => {
  const room = new Room('ABCD'); room.settings.bots = 0;
  const mk = (id, name, host) => ({ id, name, color: id, device: 'pc', ready: !!host, log: [], send(s) { this.log.push(JSON.parse(s)); } });
  const a = mk(1, 'Asha', true), b = mk(2, 'Bo');
  room.add(a); room.add(b); b.ready = true;
  const results = [];
  for (let r = 0; r < 2; r++) {
    assert.equal(room.start(a), null);
    const run = room.race; run.stop();
    run.race.karts.forEach((k) => { k.finished = true; k.finishTime = 60 + (k.id === 0 ? 0 : 1) * (r ? -1 : 1) + k.id * 0.01; }); // race 1: Asha first, race 2: Bo first
    run.send = () => {}; const league = run.score(require_rows(run)); results.push(league);
    room.raceOver(); b.ready = true;
  }
  const t = results.at(-1);
  assert.equal(t.length, 2);
  assert.equal(t.reduce((n, e) => n + e.points, 0), 10 + 8 + 10 + 8);
  assert.ok(t.every((e) => e.races === 2));
});
function require_rows(run) { // rows in finishing order, like RaceRun.finish builds them
  return run.race.karts.slice().sort((x, y) => x.finishTime - y.finishTime).map((k) => ({ id: k.id, time: k.finishTime }));
}

test('RESULTS message carries rows with stats, awards and the league table', () => {
  let t = 1000; const log = [];
  const c = { id: 1, name: 'Asha', color: 0, send: (s) => log.push(JSON.parse(s)) };
  const run = new RaceRun({ players: [c], bots: 2, tune: { slope: 1, grip: 1, drag: 1, brake: 1, skill: 1 }, now: () => t, seed: 3, score: (rows) => [{ name: 'Asha', points: leaguePoints(0), wins: 1, races: 1 }] });
  run.stop();
  run.race.karts.forEach((k) => { k.finished = true; k.finishTime = 50 + k.id * 0.1; k.maxAir = 1.4; });
  run.finish();
  const m = log.find((x) => x.t === 'results');
  assert.equal(m.rows.length, 3); assert.equal(m.rows[0].maxAir, 1.4); assert.equal(m.rows.filter((r) => r.human).length, 1);
  assert.ok(m.awards.some((a) => a.key === 'air')); assert.equal(m.league[0].points, 10);
});
