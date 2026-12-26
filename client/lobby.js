import { skillToLevel } from '../shared/core.js';
import { myKart } from './progress.js'; // v1.67: your Garage kart goes with your look
import { connect, OnlineRace } from './net.js';
import { OnlineSumo } from './sumo-net.js';
import { COLORS, C2S, S2C, cleanName, cleanCode, cleanChat, CHAT_MAX } from '../shared/protocol.js';
import { TRACKS, lengthsOf } from '../shared/tracks.js';
import { drawPreview, trackFacts } from './preview.js';
import { byLength, statLine, MAP_GROUPS, groupOf } from '../shared/trackstats.js';
import { LOOKS } from './models.js';
import { GAME, GAME_NAME, CG } from './which-game.js';
import { crazy } from './crazy.js';
import { guestName } from '../shared/guest.js';
const MY_GAME = GAME === 'bumpy' ? 'bumpy' : 'kart'; // v1.53: each page hosts one game only (room setting name)

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

export function initLobby({ getTune, onOpen, onBack = null, onRace, getChar = () => 0, setChar = () => {}, onChat = () => {}, getBumpy = () => ({}), getTrack = () => 0, onRoom = () => {}, setBotLevel = () => {} }) {
  // v1.60.2: on the Gravity Karts page the room panel lives inside the main menu, in place of Race Setup, so the friends' room looks exactly
  // like the main menu (title, mascot, map cards, controls bar); the map cards then pick the room's map. Bumpy Karts keeps its own panel.
  const IN_MENU = MY_GAME === 'kart';
  if (IN_MENU) { document.querySelector('#menu .kmain')?.append($('lobby')); $('lobby').classList.add('kset', 'inmenu'); }
  else if (MY_GAME === 'bumpy') $('lobby').classList.add('bk'); // v1.61: orange like the Bumpy menu
  const showPanel = (on) => { if (IN_MENU) { $('menu').classList.toggle('room', on); if (on) $('menu').style.display = 'flex'; } $('lobby').style.display = on ? 'flex' : 'none'; };
  let lobbyTrack = -1; // the track whose preview is drawn
  let showGroup = null; // v1.60.1: which map group's maps are listed (null = the group of the room's map)
  const device = (CG && crazy.device ? crazy.device !== 'desktop' : matchMedia('(pointer: coarse)').matches) ? 'phone' : 'pc';
  let profile = { name: '', color: Math.random() * COLORS.length | 0 };
  try { profile = { ...profile, ...JSON.parse(store.get('gk-profile') || '{}') }; } catch { /* keep default */ }

  let net = null, me = null, room = null, busy = false, isOpen = false;
  let from = 'menu', wantGame = null; // the menu the lobby was opened from (Back goes there); the game a new room should be set to
  let online = null; // the race in progress; the lobby panel is hidden while it runs

  // v1.81.0: on CrazyGames friends see your CrazyGames name; a guest gets a made-up one (nothing typed, so nothing to moderate)
  if (CG && !profile.guest) { profile.guest = guestName(); store.set('gk-profile', JSON.stringify(profile)); }
  const roomName = () => (CG ? crazy.userName || profile.guest : cleanName(profile.name));
  const say = (text = '', bad = true) => { const el = $('lMsg'); el.textContent = text; el.className = bad ? 'bad' : 'good'; };
  const saveProfile = () => store.set('gk-profile', JSON.stringify(profile));
  const hello = () => net.send(C2S.HELLO, { name: roomName(), color: profile.color, char: getChar(), kart: myKart(), device, token: store.get('gk-token') || '' });
  const setHash = (code) => history.replaceState(null, '', location.pathname + location.search + (code ? '#' + code : ''));

  let wasIn = false, wait = '', waitT = 0; // v1.81.0: a room that is racing: keep asking until the race ends
  const stopWait = () => { wait = ''; clearTimeout(waitT); };
  const tellCrazy = () => { if (room) crazy.inRoom(room.code, room.players.length < 8 && (!online || !!online.results)); }; // CrazyGames shows friends whether they can join now
  function onMessage(m) {
    if (m.t === S2C.WELCOME) { me = m.you; store.set('gk-token', m.token); }
    else if (m.t === S2C.LOBBY) { if (!room || room.code !== m.code) say(); room = m; stopWait(); setHash(m.code); pickGame(); render(); tellCrazy(); } // CrazyGames shows the room to friends
    else if (m.t === S2C.ERR) { say(m.msg); render(); if (!room && wait && /mid-(race|match)/.test(m.msg)) { say('Your friends are racing right now. You will join when it ends.', false); clearTimeout(waitT); waitT = setTimeout(() => { if (isOpen && !room && wait) request(C2S.JOIN, { code: wait }, true); }, 4000); } else stopWait(); }
    else if (m.t === S2C.NOTICE) say(m.msg, false);
    else if (m.t === S2C.KICKED) { online = null; room = null; setHash(''); render(); $('lChat').replaceChildren(); crazy.leftRoom(); say('The host removed you from the room.'); popKick(); }
    else if (m.t === S2C.START) startRace(m);
    else if (m.t === S2C.CHAT) { chatLine(m); onChat(m, m.id === me); }
    else online?.onMessage(m); // snapshots, events, results
  }
  // v1.49.2: a loud, animated pop-up for the player who was removed (tap to close, or it goes after 6 s)
  let kickTimer = 0;
  function popKick() {
    const el = $('kickPop'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(kickTimer);
    const close = () => { el.classList.remove('on'); clearTimeout(kickTimer); };
    el.onclick = close; kickTimer = setTimeout(close, 6000);
    try { navigator.vibrate?.([120, 60, 120]); } catch { /* not supported */ }
  }
  function startRace(m) {
    online = m.game === 'bumpy' ? new OnlineSumo(m, me, net) : new OnlineRace(m, me, net);
    say(); document.activeElement?.blur(); // so Space and Enter don't press a hidden button
    showPanel(false);
    onRace(online); tellCrazy();
  }
  // Back to the room after the results (or after losing the connection)
  function showRoom() {
    online = null; onOpen(from);
    if (!IN_MENU) $('menu').style.display = 'none'; showPanel(true); render();
  }
  function onClose() {
    if (online) showRoom();
    if (room) $('lCode').value = room.code;
    net = null; room = null; crazy.leftRoom(); render(); say('Lost the connection to the server. Press Join to get back in.');
  }

  // Connect if needed, introduce ourselves, then send the request
  async function request(type, data, quiet) {
    if (busy) return;
    busy = true; if (!quiet) say('Connecting…', false);
    wait = type === C2S.JOIN ? data.code : '';
    try {
      await crazy.userReady;
      if (!net) { const n = await connect(onMessage, onClose).catch(() => { if (!isOpen) throw new Error('left'); say('Still connecting…', false); return connect(onMessage, onClose); }); if (!isOpen) { n.close(); return; } net = n; }
      if (!quiet) say(); hello(); net.send(type, data);
    } catch { say('The friends server can\'t be reached right now. You can race the bots and try again in a minute.'); }
    finally { busy = false; }
  }

  function leaveRoom() {
    stopWait();
    if (net && room) net.send(C2S.LEAVE);
    online = null; room = null; setHash(''); say(); render(); $('lChat').replaceChildren(); crazy.leftRoom();
  }
  // Opened from the Bumpy Karts menu: a room we create starts as a Bumpy Karts room, with our solo menu choices
  function pickGame() {
    if (!wantGame || !room || room.host !== me) return;
    if (room.settings.game !== wantGame) { const b = getBumpy(); net.send(C2S.SETTINGS, { game: wantGame, bumpy: b.options, bots: b.bots, tune: getTune() }); }
    else if (wantGame === 'kart' && IN_MENU && (room.settings.track || 0) !== getTrack()) net.send(C2S.SETTINGS, { track: getTrack(), tune: getTune() }); // v1.60.2: the map picked in the menu
    wantGame = null;
  }
  function open(code = '', { game = null, back: to = null } = {}) {
    from = code ? (GAME === 'bumpy' ? 'bump' : 'menu') : to || (game === 'bumpy' ? 'bump' : 'menu'); wantGame = game || MY_GAME;
    onOpen(from); // stops a single-player race if a room link is opened during one; `from` picks the scene behind the room panel
    isOpen = true; for (const id of IN_MENU ? ['home', 'bump'] : ['menu', 'home', 'bump']) $(id).style.display = 'none'; showPanel(true); // a room link skips the home page
    if (code) $('lCode').value = code;
    say(); render();
  }
  function back() {
    leaveRoom(); net?.close(); net = null; isOpen = false;
    showPanel(false); $('menu').style.display = 'none';
    if (onBack) onBack(from); else $(from).style.display = 'flex';
  }

  function render() {
    if (room && room.host !== me && room.settings.game && room.settings.game !== MY_GAME) { // a room of the other game: this page cannot play it
      const other = room.settings.game === 'bumpy' ? 'Bumpy Karts' : 'Gravity Karts'; leaveRoom(); say(`That room is playing ${other}. Open ${other} to join it.`); return;
    }
    $('lGame').parentElement.hidden = true; // one game per page now
    const mine = room?.players.find((p) => p.id === me);
    const host = !!room && room.host === me;
    $('lEntry').hidden = !!room; $('lRoom').hidden = !room; $('lRoomInfo').hidden = !room; if ($('lobby').classList.toggle('inroom', !!room) !== wasIn) { wasIn = !!room; $('lobby').scrollTop = 0; }
    const color = mine ? mine.color : profile.color;
    [...$('lColors').children].forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === color));
      b.disabled = !!room && room.players.some((p) => p.color === i && p.id !== me);
    });
    [...$('lChars').children].forEach((b, i) => b.setAttribute('aria-pressed', String(LOOKS[i].v === (mine?.char ?? getChar()))));
    onRoom(); // the menu's map cards follow the room
    $('lTitle').textContent = (room ? room.settings.game === 'bumpy' : from === 'bump') ? 'Play with friends' : 'Race with friends';
    if (!room) return;
    const bumpy = room.settings.game === 'bumpy', B = room.settings.bumpy || {};
    $('lRoomCode').textContent = room.code;
    [...$('lGame').children].forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.game === (room.settings.game || 'kart'))); b.disabled = !host; });
    $('lKartOpts').hidden = bumpy; $('lBumpOpts').hidden = !bumpy;
    for (const seg of $('lBumpOpts').querySelectorAll('[data-b]')) [...seg.children].forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.v === String(B[seg.dataset.b]))); b.disabled = !host; });
    $('lStart').lastChild.textContent = bumpy ? 'Start match' : 'Start race'; // keeps the play icon
    if (bumpy) $('lCount').textContent = `Players ${room.players.length}/8 · bots ${room.settings.bots} · Bumpy Karts · ${B.size} ring${B.shrink ? ' (shrinks)' : ''} · first to ${B.rounds}${B.floor === 'icy' ? ' · icy' : ''}`;
    else $('lCount').textContent = `Racers ${room.players.length}/8 · bots ${room.settings.bots} · ${TRACKS[room.settings.track || 0].name}${room.settings.lanes ? ' (lanes)' : room.settings.narrow ? ' (narrow)' : ''}${room.settings.ghost && !room.settings.lanes ? ' · ghost karts' : ''}${(room.settings.length || 1) > 1 ? ` · ${room.settings.length}× long` : ''}${room.settings.mode === 'balloon' ? ' · water balloons' : room.settings.mode === 'oil' ? ` · oil ×${room.settings.oils || 3}` : ''}${room.settings.boosts ? ` · ${room.settings.boosts} boosts` : ''}`;
    $('lList').replaceChildren(...room.players.map((p) => {
      const li = document.createElement('li');
      const dot = document.createElement('i'); dot.style.background = COLORS[p.color];
      const name = document.createElement('b'); name.textContent = p.name + (p.id === me ? ' (you)' : '');
      const dev = document.createElement('span'); dev.textContent = p.device === 'phone' ? '📱' : '💻'; dev.title = p.device === 'phone' ? 'Phone' : 'PC';
      const state = document.createElement('em'); state.textContent = p.id === room.host ? 'Host' : p.ready ? 'Ready ✓' : 'Not ready'; state.className = p.ready || p.id === room.host ? 'on' : '';
      li.append(dot, dev, name, state);
      if (host && p.id !== me && !online) { // v1.49.2: the host can remove a player (a second tap confirms; browsers block confirm() inside CrazyGames' page)
        const x = document.createElement('button'); x.type = 'button'; x.className = 'lKick'; x.textContent = 'Remove'; x.title = 'Remove ' + p.name + ' from the room';
        x.addEventListener('click', () => { if (x.dataset.sure) { net.send(C2S.KICK, { id: p.id }); return; } x.dataset.sure = 1; x.textContent = 'Sure?'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 3000); }); li.append(x);
      }
      return li;
    }));
    $('lBots').max = 8 - room.players.length; $('lBots').value = room.settings.bots; $('lBotN').textContent = room.settings.bots;
    $('lBots').disabled = !host;
    if (host && Math.abs((room.settings.tune?.skill ?? 0) - getTune().skill) > 0.0005) net.send(C2S.SETTINGS, { tune: getTune() }); // the room shows the host's level from the first look
    { const lv = skillToLevel(room.settings.tune?.skill ?? 0.92); $('lLevel').value = lv; $('lLevelN').textContent = lv; $('lLevel').disabled = !host; } // v1.68.1: the host's bot level
    [...$('lRule').children].forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.rule === room.settings.deviceRule)); b.disabled = !host; });
    $('lBoost').value = room.settings.boosts || 0; $('lBoostN').textContent = room.settings.boosts || 0; $('lBoost').disabled = !host;
    const tid = room.settings.track || 0, tlen = 1, tkey = `${tid}|${tlen}`; if (lobbyTrack !== tkey) { lobbyTrack = tkey; drawPreview($('pvLobby'), tid, tlen); $('pvLobbyInfo').textContent = trackFacts(tid, tlen); }
    const g = showGroup || groupOf(room.settings.track || 0);
    [...$('lGroups').children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === g)));
    [...$('lTrack').children].forEach((b) => { b.setAttribute('aria-pressed', String(+b.dataset.track === (room.settings.track || 0))); b.disabled = !host; b.hidden = groupOf(+b.dataset.track) !== g; });
    $('lOilRow').hidden = room.settings.mode !== 'oil' || room.settings.lanes; $('lOil').value = room.settings.oils || 3; $('lOilN').textContent = room.settings.oils || 3; $('lOil').disabled = !host;
    const launch = !!(TRACKS[room.settings.track || 0]?.launch || TRACKS[room.settings.track || 0]?.snow);
    [...$('lGhost').children].forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.ghost === (room.settings.ghost ? '1' : '0'))); b.disabled = !host || room.settings.lanes; }); // lanes have no contact anyway
    const road = room.settings.lanes ? 'lanes' : room.settings.narrow ? 'narrow' : 'normal';
    [...$('lRoad').children].forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.road === road)); b.disabled = !host || launch; });
    [...$('lMode').children].forEach((b) => { b.setAttribute('aria-pressed', String(room.settings.lanes ? b.dataset.mode === 'basic' : b.dataset.mode === (room.settings.mode || 'basic'))); b.disabled = !host || room.settings.lanes; }); // lanes: no contact, so basic only
    $('lHostNote').hidden = host;
    $('lStart').hidden = !host; $('lReady').hidden = host;
    $('lReady').textContent = mine?.ready ? 'Not ready' : "I'm ready";
    $('lStart').disabled = room.players.some((p) => p.id !== room.host && !p.ready);
    document.querySelectorAll('#lobby .kstep button').forEach((b) => { b.disabled = $(b.dataset.for).disabled; });
  }

  // ---------- wiring ----------
  $('lColors').replaceChildren(...COLORS.map((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', `Kart colour ${i + 1}`);
    b.addEventListener('click', () => { profile.color = i; saveProfile(); say(); if (room) hello(); else render(); });
    return b;
  }));
  $('lChars').replaceChildren(...LOOKS.map(({ v: i, name: n, img }) => { // v1.68.0: + the ten characters, with a picture
    const b = document.createElement('button'); b.type = 'button'; b.textContent = n;
    if (img) { const im = document.createElement('img'); im.src = img; im.alt = ''; im.className = 'lchar'; im.loading = 'lazy'; b.prepend(im); b.classList.add('haschar'); }
    b.addEventListener('click', () => { setChar(i); const mine = room?.players.find((p) => p.id === me); if (mine) net.send(C2S.HELLO, { name: roomName(), color: mine.color, char: i, kart: myKart(), device }); render(); }); // keep the colour the room gave us
    return b;
  }));
  $('lName').value = profile.name;
  $('lName').addEventListener('input', (e) => { profile.name = e.target.value; saveProfile(); });
  $('lName').addEventListener('change', () => {
    if (!room) return;
    const mine = room.players.find((p) => p.id === me); // keep the colour the room gave us
    net.send(C2S.HELLO, { name: roomName(), color: mine.color, char: getChar(), kart: myKart(), device });
  });
  if (CG) { // the name row: your CrazyGames name, or a made-up one you can swap
    const nm = $('lName'), box = document.createElement('div'), b1 = document.createElement('button'), b2 = document.createElement('button'); box.className = 'lwho'; for (const b of [b1, b2]) { b.type = 'button'; b.className = 'btn'; }
    nm.readOnly = true; nm.maxLength = 20; b1.textContent = 'New name'; b2.textContent = 'Log in'; nm.after(box); box.append(nm, b1, b2); box.parentElement.classList.add('kwide');
    const show = () => { if (crazy.userName) { profile.name = crazy.userName; saveProfile(); } nm.value = roomName(); b1.hidden = !!crazy.userName; b2.hidden = !crazy.canSignIn; const mine = room?.players.find((p) => p.id === me); if (mine && mine.name !== roomName()) net.send(C2S.HELLO, { name: roomName(), color: mine.color, char: getChar(), kart: myKart(), device }); };
    b1.addEventListener('click', () => { profile.guest = guestName(); saveProfile(); show(); }); b2.addEventListener('click', () => crazy.signIn()); crazy.onUser(show); show();
  }
  $('lCode').addEventListener('input', (e) => { e.target.value = cleanCode(e.target.value); });
  const join = () => { const code = cleanCode($('lCode').value); if (code.length !== 4) return say('Type the 4-letter room code.'); request(C2S.JOIN, { code }); };
  $('lJoin').addEventListener('click', join);
  $('lCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  $('lCreate').addEventListener('click', () => request(C2S.CREATE));
  $('lBack').addEventListener('click', back);
  $('lLeave').addEventListener('click', leaveRoom);
  $('lReady').addEventListener('click', () => net.send(C2S.READY, { on: !room.players.find((p) => p.id === me).ready }));
  $('lStart').addEventListener('click', () => { say(); net.send(C2S.START, { tune: getTune() }); });
  // The host's own tuning sliders travel with every settings change
  const settings = (data) => net.send(C2S.SETTINGS, { ...data, tune: getTune() });
  $('lLevel').addEventListener('input', (e) => { $('lLevelN').textContent = e.target.value; setBotLevel(+e.target.value); settings({}); });
  $('lBots').addEventListener('input', (e) => { $('lBotN').textContent = e.target.value; settings({ bots: +e.target.value }); });
  $('lRule').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { say(); settings({ deviceRule: b.dataset.rule }); } });
  $('lGhost').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) settings({ ghost: b.dataset.ghost === '1' }); });
  $('lRoad').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) settings({ narrow: b.dataset.road === 'narrow', lanes: b.dataset.road === 'lanes' }); });
  $('lOil').addEventListener('input', (e) => { $('lOilN').textContent = e.target.value; settings({ oils: +e.target.value }); });
  $('lBoost').addEventListener('input', (e) => { $('lBoostN').textContent = e.target.value; settings({ boosts: +e.target.value }); });
  $('lobby').addEventListener('click', (e) => { // v1.60.2: the - / + steppers drive the hidden sliders
    const b = e.target.closest('.kstep button'); if (!b) return; const r = $(b.dataset.for);
    r.value = Math.max(+r.min, Math.min(+r.max, +r.value + +b.dataset.d)); r.dispatchEvent(new Event('input'));
  });
  for (const id of byLength()) { // the host's map buttons come from the track list, shortest first (v1.50)
    const b = document.createElement('button'), st = document.createElement('small'); b.dataset.track = id; b.append(TRACKS[id].name); st.textContent = statLine(id); b.append(st); $('lTrack').append(b);
  }
  $('lTrack').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { say(); showGroup = null; settings({ track: +b.dataset.track }); } });
  $('lGroups').replaceChildren(...MAP_GROUPS.map((G) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.g = G.id; b.textContent = G.name; b.title = G.sub; return b; }));
  $('lGroups').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { showGroup = b.dataset.g; render(); } }); // only changes which maps are listed
  $('lGame').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { say(); settings({ game: b.dataset.game }); } });
  $('lBumpOpts').addEventListener('click', (e) => {
    const b = e.target.closest('button'), seg = b?.closest('[data-b]'); if (!b || !seg || !room) return;
    const v = b.dataset.v, val = v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? +v : v;
    settings({ bumpy: { ...room.settings.bumpy, [seg.dataset.b]: val } });
  });
  $('lMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { say(); settings({ mode: b.dataset.mode }); } });
  $('lCopy').addEventListener('click', async () => {
    const text = `Come play ${GAME_NAME} with me! Room ${room.code}${CG ? '' : ':'} ${crazy.inviteLink(room.code) || (CG ? '' : `${location.origin}${location.pathname}#${room.code}`)}`;
    const box = $('lLink');
    const to = CG ? 'send it to your friends' : 'paste it into WhatsApp';
    try { await navigator.clipboard.writeText(text); box.hidden = true; say(`Copied. Now ${to}.`, false); }
    catch { box.hidden = false; box.value = text; box.focus(); box.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ } say(ok ? `Copied. Now ${to}.` : `Copy the text above and ${to}.`, false); } // no clipboard on plain http
  });
  $('mOnline').addEventListener('click', () => open());
  $('bOnline').addEventListener('click', () => open('', { game: 'bumpy' }));

  // A WhatsApp link (…/#ABCD) opens the lobby with the code filled in
  const fromHash = () => { const code = cleanCode(location.hash); if (/^#[a-z]{4}$/i.test(location.hash) && room?.code !== code) { if (room) leaveRoom(); open(code); setHash(code); } };
  addEventListener('hashchange', fromHash);

  // Leave the race and the room, back to the main menu
  const quit = () => { showRoom(); back(); };
  // Rematch: straight back to the room with the same settings; guests are marked ready, so the host only has to press Start
  const rematch = () => { showRoom(); if (net && room && me !== room.host) net.send(C2S.READY, { on: true }); };
  // ---------- room chat ----------
  // CrazyGames' disableChat setting turns room chat off (typed messages only; the preset emotes stay)
  const chatRule = () => { const off = crazy.disableChat; $('lChatF').hidden = off; $('lChat').hidden = off; if (CG) $('lChat').closest('.krow').hidden = true; };
  chatRule();
  function chatLine(m) { // names and text come from other players: text nodes only
    if (crazy.disableChat) return;
    const row = document.createElement('div'), b = document.createElement('b');
    b.textContent = (m.id === me ? 'You' : m.name) + ' '; b.style.color = COLORS[m.color] || '#fff';
    row.append(b, document.createTextNode(m.text)); $('lChat').appendChild(row);
    while ($('lChat').children.length > 30) $('lChat').firstChild.remove();
    $('lChat').scrollTop = $('lChat').scrollHeight;
  }
  const sendChat = (raw) => { const text = cleanChat(raw); if (!text || !net || !room || crazy.disableChat) return false; net.send(C2S.CHAT, { text }); return true; };
  $('lChatIn').maxLength = CHAT_MAX;
  $('lChatF').addEventListener('submit', (e) => { e.preventDefault(); if (sendChat($('lChatIn').value)) $('lChatIn').value = ''; });
  // CrazyGames: join a friend's room from an invite, or make a room at once (instant multiplayer)
  const joinCode = (code) => { if (room?.code === code) return; if (room) leaveRoom(); open(code); request(C2S.JOIN, { code }); };
  const instant = () => { open(); request(C2S.CREATE); };
  const look = () => { const mine = room?.players.find((p) => p.id === me); return { color: COLORS[mine ? mine.color : profile.color], char: mine?.char ?? getChar(), kart: myKart() }; }; // v1.60.1 (v1.67: + kart): the mascot behind the lobby wears your colour and head item
  const resendLook = () => { const mine = room?.players.find((p) => p.id === me); if (mine) net.send(C2S.HELLO, { name: roomName(), color: mine.color, char: getChar(), kart: myKart(), device }); }; // v1.67: after a Garage change
  return { look, resendLook, isHost: () => !!room && room.host === me, roomTrack: () => (room ? room.settings.track || 0 : null), setTrack: (id) => { if (room && room.host === me) { say(); settings({ track: id }); } }, joinCode, instant, chatRule, open, game: () => room?.settings.game, isOpen: () => isOpen && !online, openFromLink: fromHash, showRoom, rematch, quit, sendChat, inRoom: () => !!room };
}
