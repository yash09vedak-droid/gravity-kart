// Music: which part plays on which screen (the sound itself is Web Audio, checked in the browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSection, THEMES, SECTIONS } from '../client/music.js';

test('home and lobby play the home music; each game menu its own', () => {
  assert.equal(pickSection({ state: 'menu', screen: 'home' }), 'home');
  assert.equal(pickSection({ state: 'menu', screen: 'lobby' }), 'home');
  assert.equal(pickSection({ state: 'menu', screen: 'menu' }), 'gk');
  assert.equal(pickSection({ state: 'menu', screen: 'bump' }), 'bk');
});
test('no music while racing or in the arena: only game sounds', () => {
  for (const state of ['race', 'online']) assert.equal(pickSection({ state, screen: 'menu', results: false }), 'off');
  assert.equal(pickSection({ state: 'sumo', screen: 'bump', sumoDone: false }), 'off');
});
test('the music comes back on the results screens and in replays', () => {
  assert.equal(pickSection({ state: 'race', results: true }), 'gk');
  assert.equal(pickSection({ state: 'online', results: true }), 'gk');
  assert.equal(pickSection({ state: 'replay' }), 'gk');
  assert.equal(pickSection({ state: 'sumo', sumoDone: true }), 'bk');
});
test('themes are well formed: four bars of chords, hook inside four bars, sections point at real themes', () => {
  for (const T of Object.values(THEMES)) {
    if (T.form) { // the Chaos Club anthem: four 8-bar parts, hooks inside four bars
      assert.equal(T.form.length, 4); for (const P of T.form) assert.equal(P.chords.length, 4);
      for (const list of [T.call, T.answer, T.hook]) for (const [st, m, len] of list) { assert.ok(st >= 0 && st + len <= 64); assert.ok(m > 50 && m < 90); }
      continue;
    }
    assert.equal(T.chords.length, 4); assert.equal(T.bassRoot.length, 4);
    for (const [st, m, len] of T.hook) { assert.ok(st >= 0 && st + len <= 64); assert.ok(m > 50 && m < 90); }
    for (const [st, len] of T.bass) assert.ok(st >= 0 && st < 16 && len > 0);
  }
  assert.equal(THEMES.dnb.bpm, 172); assert.equal(SECTIONS.home.theme, 'chaos');
  for (const [k, L] of Object.entries(SECTIONS)) if (L) assert.ok(THEMES[L.theme], k);
});
