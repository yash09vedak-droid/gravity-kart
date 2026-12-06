import test from 'node:test';
import assert from 'node:assert/strict';
import { RaceRun } from '../server/race.js';
import { EMOTES, EMOTE_GAP, TICK_HZ } from '../shared/protocol.js';
import { TUNE_DEFAULT } from '../shared/core.js';

function run2() {
  const logs = [[], []];
  const clients = logs.map((log, i) => ({ id: i + 1, name: `P${i + 1}`, color: i, send: (s) => log.push(JSON.parse(s)) }));
  const r = new RaceRun({ players: clients, bots: 1, tune: TUNE_DEFAULT, now: () => 1000, seed: 1 }); r.stop();
  return { r, clients, logs, got: (i) => logs[i].filter((m) => m.t === 'ev' && m.type === 'emote') };
}

test('an emote reaches every player with the sender\'s kart id', () => {
  const { r, clients, got } = run2();
  r.emote(clients[1], 2);
  for (const i of [0, 1]) { assert.equal(got(i).length, 1); assert.deepEqual([got(i)[0].id, got(i)[0].e], [r.seats[1].kart, 2]); }
});

test('one emote per EMOTE_GAP seconds per player; others are not blocked', () => {
  const { r, clients, got } = run2();
  r.emote(clients[0], 0); r.emote(clients[0], 1); assert.equal(got(0).length, 1, 'second one too soon');
  r.emote(clients[1], 3); assert.equal(got(0).length, 2, 'the other player is not affected');
  r.race.tick += EMOTE_GAP * TICK_HZ + 1; r.emote(clients[0], 1); assert.equal(got(0).length, 3);
});

test('only the preset list is accepted; nothing typed gets through', () => {
  const { r, clients, got } = run2();
  for (const bad of [-1, EMOTES.length, 1.5, '1', null, undefined, {}, '<b>hi</b>']) r.emote(clients[0], bad);
  assert.equal(got(0).length, 0);
  r.emote({ id: 99, name: 'stranger', send() {} }, 0); assert.equal(got(0).length, 0, 'not in this race');
});
