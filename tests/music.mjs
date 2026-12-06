// Music: which section plays when (the sound itself is Web Audio, checked in the browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSection, THEME } from '../client/music.js';

const race = (o) => pickSection({ state: 'race', raceTime: 5, toFinish: 900, finished: false, ...o });

test('menus, lobby and home play the menu section', () => {
  for (const state of ['menu', 'home', 'bump', 'lobby']) assert.equal(pickSection({ state }), 'menu');
});
test('pre-race talk stays chilled; the last 3 s are the countdown riser', () => {
  assert.equal(race({ raceTime: -10 }), 'menu');
  assert.equal(race({ raceTime: -3.01 }), 'menu');
  assert.equal(race({ raceTime: -3 }), 'count');
  assert.equal(race({ raceTime: -0.01 }), 'count');
  assert.equal(race({ raceTime: 0 }), 'race');
});
test('the final 200 m switch to the final section, solo and online', () => {
  assert.equal(race({ toFinish: 200 }), 'race');
  assert.equal(race({ toFinish: 199.9 }), 'final');
  assert.equal(race({ state: 'online', toFinish: 50 }), 'final');
});
test('crossing the line plays the finish; replays the outro; Bumpy Karts the arena groove', () => {
  assert.equal(race({ finished: true, toFinish: -5 }), 'finish');
  assert.equal(pickSection({ state: 'replay' }), 'outro');
  assert.equal(pickSection({ state: 'sumo' }), 'arena');
});
test('the theme is well formed: 172 BPM, four bars of chords, hook inside four bars', () => {
  assert.equal(THEME.bpm, 172);
  assert.equal(THEME.chords.length, 4); assert.equal(THEME.bassRoot.length, 4);
  for (const [st, m, len] of THEME.hook) { assert.ok(st >= 0 && st + len <= 64); assert.ok(m > 50 && m < 90); }
});
