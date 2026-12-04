import test from 'node:test';
import assert from 'node:assert/strict';
import { core, v12, tapTest } from './lib/helpers.js';

test('light taps barely cost speed, same as v1.2', (t) => {
  const now = tapTest(core);
  const coast = tapTest(core, false);
  t.diagnostic(`from 72 km/h: ${now.toFixed(2)} with taps, ${coast.toFixed(2)} without (v1.2 with taps: ${tapTest(v12).toFixed(2)})`);
  assert.equal(now, tapTest(v12));
  assert.ok(coast - now < 1);
});
