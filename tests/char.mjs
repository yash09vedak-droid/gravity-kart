// Riders: a player's chosen character travels through the room to every screen; bots and unset players get a sensible one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { RaceRun } from '../server/race.js';
import { TUNE_DEFAULT as T } from '../shared/core.js';
import { cleanChar } from '../shared/protocol.js';

const mk = (id, color, char) => ({ id, name: `P${id}`, color, char, device: 'pc', send: () => {} });

test('cleanChar accepts head items 0-7 and the characters 10-19 (v1.68.0)', () => {
  assert.equal(cleanChar(12), 12); assert.equal(cleanChar(19), 19); assert.equal(cleanChar(9, 4), 4); assert.equal(cleanChar(20, 4), 4);
  assert.equal(cleanChar(5), 5); assert.equal(cleanChar(8, 3), 3); assert.equal(cleanChar(-1, 2), 2); assert.equal(cleanChar('4', 1), 1); assert.equal(cleanChar(1.5, 0), 0);
});
test('room keeps and shares each player\'s character', () => {
  const sent = []; const a = mk(1, 2, 6), b = mk(2, 3); a.send = (s) => sent.push(JSON.parse(s));
  const room = new Room('ABCD'); room.add(a); room.add(b);
  assert.equal(a.char, 6); assert.equal(b.char, 3, 'unset falls back to the colour');
  room.setProfile(b, 'Bee', 3, 0); assert.equal(b.char, 0);
  const lobby = sent.filter((m) => m.players).pop();
  assert.deepEqual(lobby.players.map((p) => p.char), [6, 0]);
});
test('race roster carries characters for humans and bots', () => {
  const a = mk(1, 0, 5), b = mk(2, 1, 5);
  const run = new RaceRun({ players: [a, b], bots: 3, tune: T, now: () => 1000, seed: 1 });
  const ch = run.roster.map((r) => r.char);
  assert.ok(ch.every((c) => cleanChar(c, -1) === c));
  assert.equal(run.roster.filter((r) => r.pid).map((r) => r.char).join(), '5,5');
});
