import { cleanKart } from '../shared/garage.js';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { delayLine } from './lag.js';
import { createPads } from './pads.js';
import { COLORS, cleanChar, CODE_LETTERS, C2S, S2C, msg, parse, cleanName, cleanCode, clockNow } from '../shared/protocol.js';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };

async function serveFile(req, res) {
  try {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(DIST, url === '/' || url === '/bumpy' ? 'index.html' : url === '/pad' ? 'pad.html' : url === '/bridge' || url === '/dunk' ? 'bridge.html' : url);
    if (!file.startsWith(DIST + path.sep)) throw new Error('outside dist');
    const body = await readFile(file), type = MIME[path.extname(file)] || 'application/octet-stream';
    // v1.65: byte ranges for the intro video (Safari/iPhone only plays video served in ranges; seeking needs them everywhere)
    const m = type === 'video/mp4' && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let a = m[1] ? +m[1] : body.length - +m[2], b = m[1] && m[2] ? +m[2] : body.length - 1; b = Math.min(b, body.length - 1);
      if (a > b || a >= body.length) { res.writeHead(416, { 'Content-Range': `bytes */${body.length}` }).end(); return; }
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${body.length}`, 'Content-Length': b - a + 1 }).end(body.subarray(a, b + 1)); return;
    }
    res.writeHead(200, { 'Content-Type': type, ...(type === 'video/mp4' ? { 'Accept-Ranges': 'bytes' } : {}) }).end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found. If this is the front page, run: npm run build');
  }
}

export function startServer({ port = 8787, emptyRoomMs = 60000, heartbeatMs = 10000, lagMs = 0, jitterMs = 0, now = clockNow } = {}) {
  const rooms = new Map(); // code -> Room
  const pads = createPads({ now });
  let nextId = 1;
  const server = http.createServer(serveFile);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  const newCode = () => {
    let code;
    do code = Array.from({ length: 4 }, () => CODE_LETTERS[Math.random() * CODE_LETTERS.length | 0]).join(''); while (rooms.has(code));
    return code;
  };
  // An empty room is kept for a while, so a host whose phone dropped the connection can get back in
  const leave = (c) => {
    const room = c.room; if (!room) return;
    c.room = null; room.remove(c);
    if (!room.players.length) room.expiry = setTimeout(() => rooms.delete(room.code), emptyRoomMs);
  };
  const enter = (c, room) => {
    if (c.room === room) return null;
    const old = c.room, wanted = c.color;
    if (old) leave(c);
    c.color = wanted;
    const err = room.add(c);
    if (!err) { c.room = room; clearTimeout(room.expiry); }
    return err;
  };

  function handle(c, m) {
    if (m.t === C2S.PING) return c.send(msg(S2C.PONG, { ping: m.ping, server: now() }));
    if (m.t === C2S.HELLO) {
      const name = cleanName(m.name), color = Number.isInteger(m.color) && COLORS[m.color] ? m.color : 0;
      const char = cleanChar(m.char, color % 8), kart = cleanKart(m.kart); // v1.67: the kart they bought and chose (looks only)
      if (c.room) return c.room.setProfile(c, name, color, char, kart);
      Object.assign(c, { name, color, char, kart, device: m.device === 'phone' ? 'phone' : 'pc', page: m.page === 'bridge' ? 'bridge' : 'main', hello: true }); // page: which game page the player is on (Bridge rooms and kart rooms are separate)
      c.token = typeof m.token === 'string' && m.token.length <= 64 && m.token ? m.token : c.token || randomUUID();
      return c.send(msg(S2C.WELCOME, { you: c.id, token: c.token }));
    }
    // phone-as-controller pairing needs no hello and no room
    if (m.t === C2S.PAD_HOST) return pads.host(c);
    if (m.t === C2S.PAD_JOIN) return pads.join(c, m.code);
    if (m.t === C2S.PAD_RELAY) return pads.relay(c, m.d);
    if (!c.hello) return 'Say hello first.';
    if (m.t === C2S.CREATE) {
      const room = new Room(newCode(), { now }); rooms.set(room.code, room);
      if (c.page === 'bridge') room.settings.game = 'bridge'; // a room made from the Bridge page plays Bridge Basket Blast
      return enter(c, room);
    }
    if (m.t === C2S.JOIN) {
      const code = cleanCode(m.code), room = rooms.get(code);
      return room ? enter(c, room) : `Room ${code || '????'} has closed, or the code is wrong. You can create a new one.`;
    }
    if (m.t === C2S.LEAVE) return leave(c);
    if (!c.room) return 'You are not in a room.';
    if (m.t === C2S.READY) return c.room.setReady(c, m.on);
    if (m.t === C2S.SETTINGS) return c.room.setSettings(c, m);
    if (m.t === C2S.KICK) { const t = c.room.kickTarget(c, m.id); if (typeof t === 'string') return t; t.send(msg(S2C.KICKED, {})); leave(t); return null; }
    if (m.t === C2S.START) return c.room.start(c, m);
    if (m.t === C2S.INPUT) return c.room.input(c, m);
    if (m.t === C2S.EMOTE) return c.room.emote(c, m);
    if (m.t === C2S.CHAT) return c.room.chat(c, m);
  }

  wss.on('connection', (ws) => {
    // delayLine does nothing unless the lag simulator is on
    const out = delayLine((text) => { if (ws.readyState === ws.OPEN) ws.send(text); }, lagMs, jitterMs);
    const c = { id: nextId++, room: null, hello: false, send: out, kick: () => ws.terminate() };
    const receive = delayLine((raw) => {
      const m = parse(raw);
      if (!m) return;
      const err = handle(c, m);
      if (err) c.send(msg(S2C.ERR, { msg: err }));
    }, lagMs, jitterMs);
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (raw) => receive(raw.toString()));
    ws.on('close', () => { receive.stop(); out.stop(); leave(c); pads.drop(c); });
    ws.on('error', () => ws.terminate());
  });

  // Drop connections that stopped answering (phone locked, network gone)
  const beat = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  }, heartbeatMs);

  const close = () => new Promise((done) => {
    clearInterval(beat);
    for (const ws of wss.clients) ws.terminate();
    for (const r of rooms.values()) { clearTimeout(r.expiry); r.stop(); }
    rooms.clear(); wss.close(); server.close(() => done()); server.closeAllConnections();
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    wss.on('error', () => {}); // ws repeats the http server's errors; the line above reports them
    server.listen(port, () => resolve({ port: server.address().port, rooms, close }));
  });
}
