// Which game this page is (v1.53: the three games are published separately).
// A CrazyGames build bakes it in (VITE_GAME); on our own server the address decides: /bumpy = Bumpy Karts, anything else on
// the main page = Gravity Karts. Dunk Dash (formerly Bridge Basket Blast) has its own page (bridge.html) and does not use this.
const ENV = import.meta.env || {}; // (tests run some client files in Node, where there is no Vite and no page)
export const GAME = ENV.VITE_GAME || (typeof location !== 'undefined' && /^\/bumpy/.test(location.pathname) ? 'bumpy' : 'gravity');
export const GAME_NAME = { gravity: 'Gravity Karts', bumpy: 'Bumpy Karts' }[GAME] || 'Gravity Karts';
// The game server. Our own pages talk to the server they came from; a CrazyGames build (files hosted on their site) is
// built with VITE_SERVER = the server's https address.
export const SERVER = (ENV.VITE_SERVER || '').replace(/\/$/, '');
export const wsUrl = () => (SERVER ? SERVER.replace(/^http/, 'ws') : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`) + '/ws';
export const siteUrl = () => SERVER || location.origin;
