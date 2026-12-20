// v1.60: the four map groups on the Gravity Karts menu cover every map exactly once, and each has at least one map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_GROUPS, groupOf, groupMaps } from '../shared/trackstats.js';
import { TRACKS } from '../shared/tracks.js';

test('every map is in exactly one of the four groups', () => {
  assert.equal(MAP_GROUPS.length, 4);
  const seen = MAP_GROUPS.flatMap((g) => groupMaps(g.id));
  assert.deepEqual([...seen].sort((a, b) => a - b), TRACKS.map((_, i) => i));
  for (const g of MAP_GROUPS) assert.ok(groupMaps(g.id).length >= 1, `${g.name} is empty`);
});
test('the groups hold the expected maps', () => {
  const names = (g) => groupMaps(g).map((id) => TRACKS[id].name);
  assert.deepEqual(names('air'), ['Launch Pad', 'Skyfall', 'Ski Flying']);
  assert.deepEqual(names('quick'), ['Hillside', 'Razor', 'Slalom', 'Straight Drop', 'Misty Pass']);
  assert.deepEqual(names('long'), ['Long Haul', 'Switchback Ridge', 'Sheer Drop', 'Grand Descent', 'Free Fall']);
  assert.deepEqual(names('extreme'), ['Cliff Run', 'Endless Slope', 'Endless Plunge', 'Terminal Velocity']);
  assert.equal(groupOf(0), 'quick');
});
