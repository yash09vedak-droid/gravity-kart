// Which game this page is (v1.53: the three games are published separately).
// A CrazyGames build bakes it in (VITE_GAME); on our own server the address decides: /bumpy = Bumpy Karts, anything else on
// the main page = Gravity Karts. Dunk Dash (formerly Bridge Basket Blast) has its own page (bridge.html) and does not use this.
const ENV = import.meta.env || {}; // (tests run some client files in Node, where there is no Vite and no page)
export const GAME = ENV.VITE_GAME || (typeof location !== 'undefined' && /^\/bumpy/.test(location.pathname) ? 'bumpy' : 'gravity');
export const GAME_NAME = { gravity: 'Gravity Karts', bumpy: 'Bumpy Karts' }[GAME] || 'Gravity Karts';
// v1.79.0: true only in the CrazyGames build of Gravity Karts (tools/pack.mjs). It switches off what their rules forbid, and what they
// can't use yet (friend rooms). A build-time constant, so the switched-off code is left out of that build; false everywhere else.
export const CG = typeof __CG__ !== 'undefined' && __CG__;
// Ads in the CrazyGames builds: off for Basic Launch (ads are disabled there, so an ad button would do nothing). Full Launch: CG_ADS=1.
export const ADS = typeof __ADS__ === 'undefined' || __ADS__;
// The game server. Our own pages talk to the server they came from; a CrazyGames build (files hosted on their site) is
// built with VITE_SERVER = the server's https address.
export const SERVER = (ENV.VITE_SERVER || '').replace(/\/$/, '');
export const wsUrl = () => (SERVER ? SERVER.replace(/^http/, 'ws') : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`) + '/ws';
export const siteUrl = () => SERVER || location.origin;
