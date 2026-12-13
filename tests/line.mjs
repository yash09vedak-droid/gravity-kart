import test from 'node:test';
import assert from 'node:assert/strict';
import { core, v12, lineTest } from './lib/helpers.js';

test('inside line is fastest, same times as v1.2', (t) => {
  core.LEGACY.coarseSpacing = true; // v1.2 had the old, unevenly spaced track; this test proves the rest is unchanged
  t.after(() => { core.LEGACY.coarseSpacing = false; });
  const [inside, middle, outside] = [1, 0, -1].map((line) => {
    const r = lineTest(core, line);
    assert.deepEqual(r, lineTest(v12, line));
    return r.time;
  });
  t.diagnostic(`inside ${inside.toFixed(2)} s, middle ${middle.toFixed(2)} s, outside ${outside.toFixed(2)} s`);
  assert.ok(inside < middle && middle < outside);
});
