// Play with Friends for Bridge Basket Blast: make or join a room by its 4-letter code, see who is in, ready up, and (host) pick
// bots, bridge length and bot skill, then start. The match itself is run by the server (server/bridge.js) and drawn by bridge.js.
import { connect } from './net.js';
import { OnlineBridge } from './bridge-net.js';
import { crazy } from './crazy.js';
import { COLORS, C2S, S2C, BRIDGE_MAX, cleanName, cleanCode } from '../shared/protocol.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const device = matchMedia('(pointer: coarse)').matches ? 'phone' : 'pc';

// getHat(): the hat picked in the menu. onStart(online): a match begins. onLost(): the connection dropped during a match. onOpen(on): the lobby panel opened or closed.
export function initBridgeLobby({ getHat, onStart, onLost, onOpen, unlock = () => {} }) {
  let profile = { name: '', color: (Math.random() * COLORS.length) | 0 };
  try { profile = { ...profile, ...JSON.parse(store.get('gk-profile') || '{}') }; } catch { /* keep default */ }
  let net = null, me = null, room = null, busy = false, online = null, isOpen = false;

  const say = (text = '', bad = true) => { const el = $('bMsg'); el.textContent = text; el.className = bad ? 'bad' : 'good'; };
  const myName = () => { try { return JSON.parse(store.get('gk-profile') || '{}').name || ''; } catch { return ''; } };
  const hello = () => net.send(C2S.HELLO, { name: cleanName(myName()), color: profile.color, char: getHat(), device, page: 'bridge', token: store.get('gk-token') || '' });
  const setHash = (code) => history.replaceState(null, '', location.pathname + location.search + (code ? '#' + code : ''));
  const amHost = () => room && room.host === me;

  function onMessage(m) {
    if (m.t === S2C.WELCOME) { me = m.you; store.set('gk-token', m.token); }
    else if (m.t === S2C.LOBBY) { if (!room || room.code !== m.code) say(); room = m; setHash(m.code); render(); crazy.inRoom(m.code); }
    else if (m.t === S2C.ERR) { say(m.msg); render(); }
    else if (m.t === S2C.START) { if (m.game !== 'bridge') return; online = new OnlineBridge(m, me, net); say(); document.activeElement?.blur(); close(true); onStart(online); }
    else online?.onMessage(m); // snapshots, events, results
  }
  function onClose() {
    const was = online; online = null; net = null; room = null; me = null; render();
    if (was) onLost(); else say('Lost the connection to the server. Press Join or Create to get back in.');
  }
  async function request(fn) {
    if (busy) return; busy = true; say('Connecting…', false);
    try {
      if (!net) {
        const n = await connect(onMessage, onClose); if (!isOpen) { n.close(); busy = false; return; }
        net = n;
      }
      hello(); // name and hat as they are now (inside a room the server only updates the profile)
      say(); fn();
    } catch { say('Could not reach the server. Check your connection and try again.'); }
    busy = false; render();
  }
  const create = () => request(() => net.send(C2S.CREATE, {}));
  const join = (code) => { code = cleanCode(code || $('bCode').value); if (code.length < 4) return say('Type the 4-letter room code.'); request(() => net.send(C2S.JOIN, { code })); };
  const settings = (patch) => { if (net && amHost()) net.send(C2S.SETTINGS, patch); };
  const leave = () => { if (net) { net.send(C2S.LEAVE, {}); net.close(); } net = null; room = null; me = null; online?.close(); online = null; setHash(''); render(); crazy.leftRoom(); };

  // ---------- drawing the panel ----------
  function seg(el, opts, cur, labels, onPick, enabled) {
    el.replaceChildren(...opts.map((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = labels ? labels[i] : String(o); b.className = String(cur) === String(o) ? 'on' : ''; b.disabled = !enabled; b.onclick = () => { unlock(); onPick(o); }; return b; }));
  }
  function render() {
    const inRoom = !!room;
    $('bJoin').style.display = inRoom ? 'none' : ''; $('bRoom').style.display = inRoom ? '' : 'none';
    if (!inRoom) return;
    const host = amHost(), S = room.settings, humans = room.players.length;
    $('bCodeShow').textContent = room.code;
    $('bPlayers').replaceChildren(...room.players.map((p) => {
      const li = document.createElement('li'); li.style.setProperty('--c', COLORS[p.color] || '#fff');
      const dot = document.createElement('i'), name = document.createElement('span'), tag = document.createElement('em');
      name.textContent = p.id === me ? `${p.name} (you)` : p.name;
      tag.textContent = p.id === room.host ? '👑 host' : p.ready ? '✔ ready' : 'not ready'; tag.className = p.id === room.host || p.ready ? 'ok' : '';
      li.append(dot, name, tag); return li;
    }));
    const maxBots = Math.max(0, BRIDGE_MAX - humans);
    $('bBotsRow').style.display = ''; seg($('bBots'), Array.from({ length: Math.min(5, maxBots) + 1 }, (_, i) => i), Math.min(S.bots, maxBots), null, (n) => settings({ bots: n }), host);
    seg($('bCourse'), ['bridge', 'wreck'], S.bridge.course || 'bridge', ['Bridge', 'Wrecking Run'], (v) => settings({ bridge: { course: v } }), host); // v1.67.7
    $('bLenRow').style.display = S.bridge.course === 'wreck' ? 'none' : '';
    seg($('bLen'), ['short', 'long'], S.bridge.length, ['Short 60 m', 'Long 100 m'], (v) => settings({ bridge: { length: v } }), host);
    seg($('bDiff'), ['easy', 'normal', 'hard'], S.bridge.difficulty, ['Easy', 'Normal', 'Hard'], (v) => settings({ bridge: { difficulty: v } }), host);
    const waiting = room.players.filter((p) => p.id !== room.host && !p.ready).length;
    const total = humans + Math.min(S.bots, maxBots);
    $('bStart').style.display = host ? '' : 'none'; $('bReady').style.display = host ? 'none' : '';
    const meP = room.players.find((p) => p.id === me); $('bReady').textContent = meP?.ready ? '✔ Ready (tap to undo)' : "I'm ready";
    $('bStart').textContent = waiting ? `Waiting for ${waiting} player${waiting > 1 ? 's' : ''}…` : total < 2 ? 'Add a bot to start' : `Start (${total} players, ${total} rounds)`;
    $('bStart').disabled = waiting > 0 || total < 2;
    $('bHint').textContent = host ? 'You are the host: set the match up, then start when everyone is ready.' : 'The host sets up the match. Press ready when you are in.';
  }

  $('bCreate').onclick = () => { unlock(); create(); };
  $('bGo').onclick = () => { unlock(); join(); };
  $('bCode').addEventListener('input', (e) => { e.target.value = cleanCode(e.target.value); });
  $('bCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  $('bReady').onclick = () => { const meP = room?.players.find((p) => p.id === me); net?.send(C2S.READY, { on: !meP?.ready }); };
  $('bStart').onclick = () => { unlock(); net?.send(C2S.START, {}); };
  $('bLeave').onclick = () => { leave(); say(); };
  $('bBack').onclick = () => { leave(); close(); };
  $('bShare').onclick = async () => {
    if (!room) return; const url = crazy.inviteLink(room.code) || `${location.origin}${location.pathname}#${room.code}`, text = `Join my Dunk Dash room (${room.code})`;
    try { if (navigator.share) { await navigator.share({ title: 'Chaos Club presents Dunk Dash', text, url }); return; } await navigator.clipboard.writeText(url); say('Invite link copied. Send it to your friends.', false); } catch { say(`Room code ${room.code}: friends type it under Play with Friends.`, false); }
  };

  function open() { isOpen = true; $('mSetup').style.display = 'none'; $('blobby').style.display = ''; onOpen(true); render(); requestAnimationFrame(() => $('blobby').scrollIntoView({ block: 'start', behavior: 'smooth' })); } // on a phone the panel sits below the title
  function close(keepRoom = false) { isOpen = false; $('blobby').style.display = 'none'; $('mSetup').style.display = ''; if (!keepRoom) say(); onOpen(false); }
  // after the results: back into the room
  function showRoom() { online = null; $('menu').style.display = 'flex'; open(); }
  const hash = cleanCode((location.hash || '').slice(1)) || cleanCode(new URLSearchParams(location.search).get('room') || '');
  return {
    open, close, showRoom, leave, create, join,
    inMatch: () => !!online,
    // an invite link (/bridge#ABCD) opens the lobby and joins at once
    autoJoin() { if (hash.length === 4) { open(); $('bCode').value = hash; join(hash); } },
    // CrazyGames: a friend's invite joins that room; instant multiplayer makes a room straight away
    joinCode(code) { if (room?.code === code) return; if (room) leave(); open(); $('bCode').value = code; join(code); },
    instant() { open(); create(); },
  };
}
