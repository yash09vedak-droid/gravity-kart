import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/app.js';
import { packPad, unpackPad, cleanPadCode, PAD_CODE_LEN } from '../shared/protocol.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function withServer(fn) { const srv = await startServer({ port: 0 }); try { await fn(srv); } finally { await srv.close(); } }
async function conn(srv) { // no hello: pairing does not need one
  const ws = new WebSocket(`ws://localhost:${srv.port}/ws`), log = [];
  ws.on('message', (d) => log.push(JSON.parse(d)));
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  return { ws, log, send: async (t, data = {}) => { ws.send(JSON.stringify({ ...data, t })); await wait(40); }, evs: (ev) => log.filter((m) => m.t === 'pad' && m.ev === ev), errs: () => log.filter((m) => m.t === 'err').map((m) => m.msg) };
}

test('pad state packs and unpacks, and bad data is refused', () => {
  const p = unpackPad(packPad(7, { steer: -0.456, brake: 1, tuck: 1, throw: 0, boost: 1 }));
  assert.deepEqual(p, { seq: 7, steer: -0.46, brake: 1, tuck: 1, throw: 0, boost: 1 });
  assert.equal(unpackPad([1, 500, -50, 0, 0, 0]).steer, 1, 'clamped');
  assert.equal(unpackPad([1, 500, -50, 0, 0, 0]).brake, 0, 'clamped');
  for (const bad of [null, 'x', [1, 2], [1, 2, 3, 4, 5, NaN], {}, [1, 2, 3, 4, 5, 'a']]) assert.equal(unpackPad(bad), null);
  assert.equal(cleanPadCode('12a-3456789'), '12345'); assert.equal(cleanPadCode(null), '');
});

test('a PC gets a code, a phone joins with it, and messages pass both ways', async () => {
  await withServer(async (srv) => {
    const pc = await conn(srv), ph = await conn(srv);
    await pc.send('padhost');
    const code = pc.evs('code')[0].code; assert.match(code, new RegExp(`^\\d{${PAD_CODE_LEN}}$`));
    await pc.send('padhost'); assert.equal(pc.evs('code').at(-1).code, code, 'asking twice gives the same code');
    await ph.send('padjoin', { code: ` ${code.slice(0, 2)}-${code.slice(2)} ` });
    assert.equal(ph.evs('joined').length, 1); assert.equal(pc.evs('paired').length, 1);
    await ph.send('padrelay', { d: { i: [1, 50, 0, 0, 0, 0] } }); await pc.send('padrelay', { d: { q: 123 } });
    assert.deepEqual(pc.evs('m').at(-1).d, { i: [1, 50, 0, 0, 0, 0] });
    assert.deepEqual(ph.evs('m').at(-1).d, { q: 123 });
    await pc.close?.(); pc.ws.close(); await wait(80);
    assert.equal(ph.evs('gone').length, 1, 'the phone is told the game page left');
    assert.equal(srv.rooms.size, 0);
    ph.ws.close();
  });
});

test('one phone per code; a second phone is turned away, and a dropped phone can come back', async () => {
  await withServer(async (srv) => {
    const pc = await conn(srv), a = await conn(srv), b = await conn(srv);
    await pc.send('padhost'); const code = pc.evs('code')[0].code;
    await a.send('padjoin', { code }); await b.send('padjoin', { code });
    assert.match(b.errs()[0], /already has a phone/);
    await b.send('padrelay', { d: { i: [9, 100, 100, 1, 0, 0] } });
    assert.equal(pc.evs('m').length, 0, 'the second phone cannot steer');
    a.ws.close(); await wait(80); assert.equal(pc.evs('unpaired').length, 1);
    await b.send('padjoin', { code }); assert.equal(b.evs('joined').length, 1, 'free again');
    for (const c of [pc, b]) c.ws.close();
  });
});

test('wrong codes: told so, and cut off after too many tries', async () => {
  await withServer(async (srv) => {
    const guess = await conn(srv);
    await guess.send('padjoin', { code: '00000' }); assert.match(guess.errs()[0], /No controller code 00000/);
    for (let i = 0; i < 10; i++) { if (guess.ws.readyState !== WebSocket.OPEN) break; guess.ws.send(JSON.stringify({ t: 'padjoin', code: String(11111 + i) })); await wait(10); }
    await wait(80); assert.notEqual(guess.ws.readyState, WebSocket.OPEN, 'connection cut');
  });
});

test('relay needs a pairing, and is rate limited', async () => {
  await withServer(async (srv) => {
    const lone = await conn(srv); await lone.send('padrelay', { d: { i: [1, 0, 0, 0, 0, 0] } }); assert.match(lone.errs()[0], /Not paired/);
    const pc = await conn(srv), ph = await conn(srv);
    await pc.send('padhost'); await ph.send('padjoin', { code: pc.evs('code')[0].code });
    for (let i = 0; i < 400; i++) ph.ws.send(JSON.stringify({ t: 'padrelay', d: { i: [i, 0, 0, 0, 0, 0] } }));
    await wait(200); const got = pc.evs('m').length;
    assert.ok(got <= 250 && got >= 100, `passed ${got} of 400 in one second`);
    pc.ws.close(); ph.ws.close(); lone.ws.close();
  });
});
