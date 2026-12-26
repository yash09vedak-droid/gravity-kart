// v1.81.0: friends' rooms on CrazyGames: names, invites, the build check, and the texts the client relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { guestName } from '../shared/guest.js';
import { cleanName } from '../shared/protocol.js';
import { checkBuild } from '../tools/cg/rules.mjs';
import { Room } from '../server/room.js';

test('guest names are safe, short and pass through the server unchanged', () => {
  for (let i = 0; i < 500; i++) { const n = guestName(); assert.match(n, /^[A-Z][a-z]+[A-Z][a-z]+\d\d$/); assert.ok(n.length <= 17, n); assert.equal(cleanName(n), n); }
});
test('a full CrazyGames username (20 letters) is kept', () => assert.equal(cleanName('SingingCheese.TLNU12'), 'SingingCheese.TLNU12'));
test('a room that is racing says so in the words the client waits on', () => {
  const r = new Room('ABCD'); r.race = { game: 'kart' }; assert.match(r.add({ id: 1, device: 'pc' }), /mid-(race|match)/);
});
test('the build check allows the game server, not pages on our website', async () => {
  const S = 'https://gravity-kart.onrender.com', mk = async (js) => { const d = await mkdtemp(path.join(os.tmpdir(), 'cg-')); await writeFile(path.join(d, 'index.html'), '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'); await writeFile(path.join(d, 'a.js'), js); return d; };
  assert.deepEqual(await checkBuild(await mk(`x="${S}"`), { server: S }), []);
  assert.equal((await checkBuild(await mk(`x="${S}"`))).length, 1);
  assert.ok((await checkBuild(await mk(`x="${S}/bumpy"`), { server: S })).length >= 1);
});
test('the signed-in username comes from the SDK, also when they log in later; a guest has none', async () => {
  let auth; globalThis.CrazyGames = { SDK: { environment: 'crazygames', async init() {}, game: {}, user: { isUserAccountAvailable: true, getUser: async () => null, addAuthListener: (f) => { auth = f; } } } };
  const { initCrazy, crazy } = await import('../client/crazy.js?user'); assert.equal(await initCrazy(), true); await crazy.userReady;
  assert.equal(crazy.userName, ''); assert.equal(crazy.canSignIn, true);
  let n = 0; crazy.onUser(() => n++); auth({ username: 'Speedy_99' }); assert.equal(crazy.userName, 'Speedy_99'); assert.equal(n, 1); assert.equal(crazy.canSignIn, false);
  delete globalThis.CrazyGames;
});
