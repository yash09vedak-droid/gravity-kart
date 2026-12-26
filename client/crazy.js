// CrazyGames SDK (v3) for all three games (v1.54). Only CrazyGames builds load the SDK (tools/pack.mjs adds the script tag);
// on our own site, and anywhere the SDK is missing or not on CrazyGames, every call here does nothing (and ads resolve at once).
// Rules we follow (docs.crazygames.com): loading and gameplay events; midgame ads only between rounds; mute and pause during
// an ad; a rewarded ad only when the player asks, and no reward if it fails; obey the muteAudio and disableChat settings;
// instant multiplayer and invite links for the friends rooms.
import { CG } from './which-game.js';
let SDK = null;
const state = { playing: false, loading: false, adBusy: false };
const settingsCbs = new Set(), joinCbs = new Set(), userCbs = new Set();
let user = null, userReady = Promise.resolve();
const gotUser = (u) => { user = u?.username ? u : null; for (const cb of userCbs) cb(); };

export async function initCrazy() {
  const sdk = globalThis.CrazyGames?.SDK; if (!sdk) return false;
  try {
    await Promise.race([sdk.init(), new Promise((_, no) => { setTimeout(() => no(new Error('SDK too slow')), 5000); })]); // a stuck SDK must not keep the game from starting
    if (!['crazygames', 'local'].includes(sdk.environment)) return false; // 'disabled' anywhere else
    SDK = sdk;
    sdk.game.addSettingsChangeListener?.((s) => { for (const cb of settingsCbs) cb(s); });
    sdk.game.addJoinRoomListener?.((p) => { const code = roomOf(p); if (code) for (const cb of joinCbs) cb(code); });
    if (safe(() => sdk.user.isUserAccountAvailable)) { // v1.81.0: their username is the name friends see in a room
      safe(() => sdk.user.addAuthListener(gotUser));
      userReady = Promise.race([Promise.resolve(safe(() => sdk.user.getUser())).then(gotUser).catch(() => {}), new Promise((r) => { setTimeout(r, 2500); })]);
    }
    return true;
  } catch (e) { SDK = null; return false; }
}
const roomOf = (p) => { const c = String(p?.room || '').toUpperCase(); return /^[A-Z]{4}$/.test(c) ? c : ''; };
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };

export const crazy = {
  get on() { return !!SDK; },
  get device() { return safe(() => SDK?.user?.systemInfo?.device?.type) || ''; }, // 'desktop' | 'tablet' | 'mobile', or '' when unknown
  loadingStart() { if (SDK && !state.loading) { state.loading = true; safe(() => SDK.game.loadingStart()); } },
  loadingStop() { if (SDK && state.loading) { state.loading = false; safe(() => SDK.game.loadingStop()); } },
  // call every frame (or on every change) with whether the player is in play right now; the SDK hears only the changes
  playing(on) { on = !!on; if (!SDK || state.playing === on) return; state.playing = on; safe(() => (on ? SDK.game.gameplayStart() : SDK.game.gameplayStop())); },
  happy() { if (SDK) safe(() => SDK.game.happytime()); },
  // pause(true) when the ad starts (mute, stop the game), pause(false) after it. Resolves true when a rewarded ad was watched.
  ad(type, pause = () => {}) {
    return new Promise((done) => {
      if (!SDK || state.adBusy) { done(false); return; }
      state.adBusy = true; let paused = false;
      const end = (ok) => { state.adBusy = false; if (paused) pause(false); done(ok); };
      try { SDK.ad.requestAd(type, { adStarted: () => { paused = true; pause(true); }, adFinished: () => end(true), adError: () => end(false) }); } // adError also comes when no ad is available
      catch (e) { end(false); }
    });
  },
  midgame(pause) { return crazy.ad('midgame', pause); },
  rewarded(pause) { return crazy.ad('rewarded', pause); },
  get muteAudio() { return !!(SDK && SDK.game.settings?.muteAudio); },
  get disableChat() { return CG || !!( // no typed chat at all in the CrazyGames build of Gravity Karts, only the six emotes
    SDK && SDK.game.settings?.disableChat); },
  onSettings(cb) { settingsCbs.add(cb); },
  // the signed-in player (CrazyGames), '' for a guest
  get userName() { return user?.username || ''; },
  get userReady() { return userReady; },
  get canSignIn() { return !!SDK && !user && !!safe(() => SDK.user.isUserAccountAvailable); },
  async signIn() { try { gotUser(await SDK.user.showAuthPrompt()); } catch { /* closed the window */ } },
  onUser(cb) { userCbs.add(cb); },
  // multiplayer
  get instantMultiplayer() { return !!(SDK && SDK.game.isInstantMultiplayer); },
  get inviteRoom() { return SDK ? roomOf(SDK.game.inviteParams) : ''; },
  inviteLink(code) { return SDK ? safe(() => SDK.game.inviteLink({ room: code })) || '' : ''; },
  inRoom(code, joinable = true) { if (SDK && code) safe(() => SDK.game.updateRoom({ roomId: code, isJoinable: joinable, inviteParams: { room: code } })); },
  leftRoom() { if (SDK) safe(() => SDK.game.leftRoom()); },
  onJoinRoom(cb) { joinCbs.add(cb); },
};
