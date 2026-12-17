// Rival bots: who they are, what they say, what they remember, and that a grudge really changes how they drive.
// Also the jump cap that came with them (v1.24).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace, stepKart, makeKart, trackFor, JUMP_H_MAX, TUNE_DEFAULT as T } from '../shared/core.js';
import { POOL, pickRivals, ROSTER, LINES, line, preRaceTalk, watchRace, remember, emptyMemory, cleanMemory, aggroFor, tally, liveGrudge } from '../shared/rivals.js';

const H = 1 / 120;
test('seven named rivals: four girls, three boys, each their own rider and colour (never the player orange)', () => {
  assert.equal(ROSTER.length, 7);
  assert.equal(ROSTER.filter((r) => r.girl).length, 4);
  assert.equal(new Set(ROSTER.map((r) => r.name)).size, 7);
  assert.equal(new Set(ROSTER.map((r) => r.color)).size, 7);
  assert.ok(ROSTER.every((r) => r.color >= 0 && r.color < 7 && r.char >= 0 && r.char < 8));
});

test('name pool: 30 unique names from 8 communities; any draw of 7 is a mix with distinct riders and colours', () => {
  assert.equal(POOL.length, 30);
  assert.equal(new Set(POOL.map((r) => r.name)).size, 30);
  assert.equal(new Set(POOL.map((r) => r.faith)).size, 8);
  assert.ok(POOL.every((r) => ['hot', 'cheeky', 'calm'].includes(r.style) && r.temper > 0 && r.revenge > 0));
  for (let t = 0; t < 300; t++) {
    const d = pickRivals(7);
    assert.equal(d.length, 7);
    assert.equal(new Set(d.map((r) => r.name)).size, 7);
    assert.equal(new Set(d.map((r) => r.faith)).size, 7, 'seven different communities');
    assert.equal(new Set(d.map((r) => r.color)).size, 7);
    assert.equal(new Set(d.map((r) => r.char)).size, 7);
    assert.ok(d.every((r) => r.color >= 0 && r.color < 7 && r.char >= 0 && r.char < 8));
  }
  assert.equal(pickRivals(3).length, 3); assert.equal(pickRivals(0).length, 0);
  const seen = new Set(); for (let t = 0; t < 400; t++) pickRivals(7).forEach((r) => seen.add(r.name));
  assert.equal(seen.size, 30, 'every name turns up');
  assert.ok(pickRivals(2, () => 0)[0].name);
});

test('every line exists for every style, fills in the name, and stays clean', () => {
  const bad = /\b(damn|hell|shit|fuck|bitch|idiot|stupid|loser|ugly|fat)\b/i;
  for (const [kind, set] of Object.entries(LINES)) for (const style of ['hot', 'cheeky', 'calm']) {
    assert.ok(set[style]?.length, `${kind}/${style}`);
    for (const t of set[style]) assert.ok(!bad.test(t), t);
  }
  assert.match(line('pinnedLast', ROSTER[0], 'Yash', () => 0), /Yash/);
});

test('before the race: the bot you pinned speaks first, at most four speak, and nobody repeats a line', () => {
  const M = emptyMemory(); M.races = 2;
  M.bots.Meera = { grudge: 3, pins: 1, rams: 0, pinnedYou: 0, result: 'lost', races: 2 };
  M.bots.Priya = { grudge: 0, pins: 0, rams: 0, pinnedYou: 0, result: 'beat', races: 2 };
  const bots = ROSTER.map((rival, id) => ({ id, rival }));
  const talk = preRaceTalk(M, bots, 'Yash', () => 0.5);
  assert.equal(talk[0].k.rival.name, 'Meera'); assert.equal(talk[0].kind, 'pinnedLast');
  assert.ok(talk.length <= 4);
  assert.equal(new Set(talk.map((t) => t.text)).size, talk.length);
});

test('memory: pins raise a grudge (more for a hothead), getting you back cools it, old grudges fade', () => {
  const M = emptyMemory(), ana = { rival: ROSTER[0] }, meera = { rival: ROSTER[2] }, bots = [ana, meera];
  remember(M, bots, { Ananya: { pins: 2, rams: 0, pinnedYou: 0 }, Meera: { pins: 2, rams: 0, pinnedYou: 0 } }, new Map([[ana, 'lost'], [meera, 'lost']]));
  assert.ok(M.bots.Ananya.grudge > M.bots.Meera.grudge, 'hothead holds more');
  assert.ok(aggroFor(ROSTER[0], M.bots.Ananya.grudge) > 0.8, 'and hunts you next race');
  const g = M.bots.Ananya.grudge;
  remember(M, bots, { Ananya: { pins: 0, rams: 0, pinnedYou: 1 } }, new Map([[ana, 'beat']]));
  assert.ok(M.bots.Ananya.grudge < g * 0.5, 'payback and a win cool it down');
  assert.equal(M.bots.Ananya.races, 2);
  assert.deepEqual(cleanMemory({ v: 99 }), emptyMemory(), 'unknown save format starts fresh');
  assert.equal(cleanMemory(JSON.parse(JSON.stringify(M))).bots.Ananya.races, 2, 'survives a save and load');
  const t = tally({}, { type: 'pinnedBy', k: ana }); assert.ok(liveGrudge(ROSTER[0], 0, t) >= 3, 'pinning a bot angers it in this race too');
});

test('the watcher sees you pin a bot against the wall', () => {
  const tr = trackFor(4), race = createRace(tr, T, 1, { humans: 1, seed: 3 }); // Slalom: gentle opening
  const [bot, p] = race.karts; bot.rival = ROSTER[0];
  race.time = 0; race.started = true;
  Object.assign(bot, { s: 60, d: tr.halfW - 0.65, v: 12, psi: 0, noMistake: true }); Object.assign(p, { s: 60, d: tr.halfW - 1.85, v: 12, psi: 0 });
  bot.foe = null; bot.isBot = true;
  const W = watchRace(), inputs = new Map(), seen = [];
  for (let n = 0; n < 360; n++) { inputs.set(p.id, { steer: 0.9, brake: 0, tuck: 0, assist: false }); stepRace(race, tr, T, H, inputs); seen.push(...W.step(race, p, tr.halfW, H).map((e) => e.type)); }
  assert.ok(seen.includes('pinnedBy'), `events: ${[...new Set(seen)].join(', ') || 'none'}`);
});

test('a grudge changes how a bot drives: bots with full revenge pin you; calm ones leave you alone', () => {
  const run = (aggro) => {
    let pins = 0;
    for (const seed of [1, 2, 3]) {
      const tr = trackFor(0), race = createRace(tr, T, 3, { humans: 1, seed, shuffle: true }), p = race.karts[3];
      race.karts.slice(0, 3).forEach((k, i) => Object.assign(k, { rival: ROSTER[i], foe: p, aggro }));
      const W = watchRace(), inp = new Map();
      for (let t = 0; t < 150 * 120 && !p.finished; t++) { inp.set(p.id, { steer: 0, brake: 0, tuck: 1, assist: true }); stepRace(race, tr, T, H, inp); pins += W.step(race, p, tr.halfW, H).filter((e) => e.type === 'pinnedYou').length; }
    }
    return pins;
  };
  assert.equal(run(0), 0); assert.ok(run(1) >= 2, 'revenge bots pin you');
});

test('jumps: real flights, higher the faster you go, and still modest at 119 km/h', () => {
  const tr = trackFor(3); assert.ok(tr.jumps.length <= 3);
  for (const j of tr.jumps) {
    const fly = (v) => { const k = makeKart(0, j - 30, 0, false, 1), O = {}; k.v = v; k.tuck = 1; let maxH = 0;
      for (let n = 0; n < 4 * 120 && k.s < j + 70; n++) { stepKart(k, tr, T, H, O); k.v = Math.max(k.v, v); maxH = Math.max(maxH, k.h); } return maxH; };
    const h24 = fly(24), h33 = fly(33);
    assert.ok(h33 > h24 * 2, `${h24.toFixed(2)} m at 86 km/h, ${h33.toFixed(2)} m at 119 km/h`);
    assert.ok(h33 > 0.8 && h33 < 3.2, `${h33.toFixed(2)} m at 119 km/h`); // v1.67.4: Straight Drop has the launch kick now (Yash wants the air); still lands on the downslope
  }
});
