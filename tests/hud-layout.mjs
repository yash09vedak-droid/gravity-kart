import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, cleanEntry, cleanLayout, clampCenter, styleFor, overlapPairs, loadLayout, saveLayout } from '../client/hud-layout.js';
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
test('entries are cleaned: limits, keep-items cannot be hidden, shapes only on buttons, unknown keys dropped', () => {
  assert.deepEqual(cleanEntry('tB', { x: 2, y: -1, s: 9, o: 0, hide: true, shape: 'square', junk: 1 }), { x: 1, y: 0, s: 1.6, o: 0.2, shape: 'square' });
  assert.deepEqual(cleanEntry('hspd', { shape: 'circle', hide: true }), { hide: true });
  assert.deepEqual(cleanEntry('board', { mode: 'near' }), { mode: 'near' });
  assert.equal(cleanEntry('board', { mode: 'weird' }), null);
  assert.equal(cleanEntry('nope', { s: 1 }), null);
  assert.deepEqual(cleanLayout({ tL: { s: 1.2 }, bad: { s: 1 } }), { tL: { s: 1.2 } });
  assert.deepEqual(cleanEntry('mini', { show: true }), { show: true }); assert.equal(cleanEntry('tB', { show: true }), null); // only items hidden by default can be switched on
});
test('a centre is clamped so the whole item stays on screen', () => {
  assert.deepEqual(clampCenter(0, 0, 0.2, 0.3, 0), [0.1, 0.15]);
  assert.deepEqual(clampCenter(1, 1, 0.2, 0.3, 0), [0.9, 0.85]);
  assert.deepEqual(clampCenter(0.5, 0.5, 0.2, 0.3), [0.5, 0.5]);
});
test('styles: a moved item is placed by its centre; no entry resets to the stylesheet', () => {
  const s = styleFor('tB', { x: 0.9, y: 0.8, s: 1.2, o: 0.5, shape: 'rounded' }, 800, 360);
  assert.equal(s.left, '720px'); assert.equal(s.top, '288px'); assert.equal(s.right, 'auto'); assert.equal(s.transform, 'none'); assert.equal(s.translate, '-50% -50%');
  assert.equal(s.scale, '1.2'); assert.equal(s.opacity, '0.5'); assert.equal(s.borderRadius, '24%');
  assert.ok(Object.values(styleFor('tB', null, 800, 360)).every((v) => v === ''));
});
test('overlaps are found, touching edges are not', () => {
  const boxes = { a: { l: 0, t: 0, r: 100, b: 100 }, b: { l: 50, t: 50, r: 150, b: 150 }, c: { l: 101, t: 0, r: 200, b: 40 } };
  assert.deepEqual(overlapPairs(boxes), [['a', 'b']]); // c sits beside a and above b
});
test('layouts are saved and loaded per game, cleaned, and an empty layout removes the key', () => {
  const st = mem();
  saveLayout('gravity', { tL: { x: 0.1, y: 0.9, s: 1.3 }, nope: {} }, st);
  assert.deepEqual(loadLayout('gravity', st), { tL: { x: 0.1, y: 0.9, s: 1.3 } });
  assert.deepEqual(loadLayout('bumpy', st), {});
  saveLayout('gravity', {}, st); assert.equal(st.m.size, 0);
  st.setItem('gk-hud-gravity', '{bad json'); assert.deepEqual(loadLayout('gravity', st), {});
});
test('every item has a label and a kind', () => { for (const [id, it] of Object.entries(ITEMS)) { assert.ok(it.label, id); assert.ok(['btn', 'panel'].includes(it.kind), id); } });
