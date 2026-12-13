// v1.54: the CrazyGames SDK wrapper (client/crazy.js) with a stand-in SDK, and the rewarded-coins op.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOp, cleanProgress } from '../shared/progress.js';

function fakeSdk(env = 'crazygames') {
  const calls = [], listeners = { settings: [], join: [] };
  const sdk = {
    environment: env, async init() { calls.push('init'); },
    game: {
      settings: { muteAudio: false, disableChat: false }, isInstantMultiplayer: false, inviteParams: { room: 'abcd' },
      loadingStart: () => calls.push('loadingStart'), loadingStop: () => calls.push('loadingStop'),
      gameplayStart: () => calls.push('gameplayStart'), gameplayStop: () => calls.push('gameplayStop'), happytime: () => calls.push('happytime'),
      inviteLink: (p) => `https://www.crazygames.com/game/x?room=${p.room}`, updateRoom: (p) => calls.push(['updateRoom', p]), leftRoom: () => calls.push('leftRoom'),
      addSettingsChangeListener: (f) => listeners.settings.push(f), addJoinRoomListener: (f) => listeners.join.push(f),
    },
    ad: { next: 'ok', requestAd(type, cb) { calls.push(['ad', type]); if (this.next === 'ok') { cb.adStarted(); cb.adFinished(); } else cb.adError('unfilled'); } },
  };
  return { sdk, calls, listeners };
}

test('without the SDK every call does nothing and ads resolve false at once', async () => {
  delete globalThis.CrazyGames;
  const { initCrazy, crazy } = await import('../client/crazy.js?none');
  assert.equal(await initCrazy(), false); assert.equal(crazy.on, false);
  crazy.playing(true); crazy.happy(); crazy.inRoom('ABCD'); crazy.leftRoom();
  assert.equal(await crazy.midgame(), false); assert.equal(await crazy.rewarded(), false);
  assert.equal(crazy.inviteRoom, ''); assert.equal(crazy.inviteLink('ABCD'), ''); assert.equal(crazy.muteAudio, false);
});

test('off CrazyGames (environment disabled) the SDK is ignored', async () => {
  const f = fakeSdk('disabled'); globalThis.CrazyGames = { SDK: f.sdk };
  const { initCrazy, crazy } = await import('../client/crazy.js?disabled');
  assert.equal(await initCrazy(), false); crazy.playing(true); assert.deepEqual(f.calls, ['init']);
});

test('on CrazyGames: loading and gameplay events (changes only), happy time, rooms, invite links, settings', async () => {
  const f = fakeSdk(); globalThis.CrazyGames = { SDK: f.sdk };
  const { initCrazy, crazy } = await import('../client/crazy.js?on');
  assert.equal(await initCrazy(), true); assert.equal(crazy.on, true);
  crazy.loadingStart(); crazy.loadingStop(); crazy.loadingStop();
  crazy.playing(false); crazy.playing(true); crazy.playing(true); crazy.playing(false); crazy.happy();
  assert.deepEqual(f.calls.filter((c) => typeof c === 'string'), ['init', 'loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'happytime']);
  assert.equal(crazy.inviteRoom, 'ABCD');
  assert.match(crazy.inviteLink('WXYZ'), /room=WXYZ/);
  crazy.inRoom('WXYZ'); assert.deepEqual(f.calls.at(-1), ['updateRoom', { roomId: 'WXYZ', isJoinable: true, inviteParams: { room: 'WXYZ' } }]);
  let joined = null; crazy.onJoinRoom((c) => (joined = c)); f.listeners.join[0]({ room: 'qwer' }); assert.equal(joined, 'QWER');
  let heard = 0; crazy.onSettings(() => heard++); f.sdk.game.settings.muteAudio = true; f.sdk.game.settings.disableChat = true; f.listeners.settings[0](f.sdk.game.settings);
  assert.equal(heard, 1); assert.equal(crazy.muteAudio, true); assert.equal(crazy.disableChat, true);
});

test('ads: sound off while the ad plays; a rewarded ad pays only when it finished', async () => {
  const f = fakeSdk(); globalThis.CrazyGames = { SDK: f.sdk };
  const { initCrazy, crazy } = await import('../client/crazy.js?ads');
  await initCrazy();
  const log = []; const pause = (on) => log.push(on);
  assert.equal(await crazy.midgame(pause), true); assert.deepEqual(log, [true, false]);
  f.sdk.ad.next = 'error'; log.length = 0;
  assert.equal(await crazy.rewarded(pause), false); assert.deepEqual(log, [], 'no ad started, nothing to undo');
  assert.deepEqual(f.calls.filter((c) => Array.isArray(c) && c[0] === 'ad').map((c) => c[1]), ['midgame', 'rewarded']);
});

test('rewarded coins: added once per race, capped, and counted as earned', () => {
  let p = cleanProgress(null);
  let r = applyOp(p, { id: 'x2abc', t: 'bonus', coins: 23 }); assert.ok(r.ok); p = r.data;
  assert.equal(p.coins, 23); assert.equal(p.earned, 23);
  r = applyOp(p, { id: 'x2abc', t: 'bonus', coins: 23 }); assert.equal(r.ok, false); assert.equal(r.why, 'seen');
  r = applyOp(p, { id: 'x2big', t: 'bonus', coins: 99999 }); assert.ok(r.ok); assert.ok(r.data.coins - p.coins <= 150);
});
