import test from 'node:test';
import assert from 'node:assert/strict';
import { core, v12, holdTest } from './lib/helpers.js';

test('forced steering scrubs speed, full lock tips the rider, same as v1.2', (t) => {
  core.LEGACY.driftCap = false; // v1.49.4 softens the scrub on purpose; this test proves the rest is still v1.2
  t.after(() => { core.LEGACY.driftCap = true; });
  for (const steer of [1.3, 1.5, 1.8]) {
    const r = holdTest(core, steer);
    t.diagnostic(`hold ${steer}: ${r.fellAt ? `falls at ${r.fellAt.toFixed(2)} s` : `${r.kmh.toFixed(1)} km/h after 2 s`}`);
    assert.deepEqual(r, holdTest(v12, steer));
    assert.equal(r.fellAt !== null, steer === 1.8);
  }
});
