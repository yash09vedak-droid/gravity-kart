// Link between a PC page (role 'host') and the phone that steers it (role 'pad'). The server pairs them with a code and
// relays messages at first; as soon as a direct WebRTC channel opens, inputs go straight phone -> PC.
import { wsUrl, siteUrl } from './which-game.js';
import { C2S, S2C, msg, parse, PAD_CODE_LEN } from '../shared/protocol.js';

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const RETRY_MS = 1500;

export function padLink(role, { code, url, onStatus = () => {}, onInput = () => {}, onCode = () => {}, onCal = () => {}, rtc = true } = {}) {
  const target = url || wsUrl();
  const L = { role, status: 'connecting', direct: false, rtt: 0, code: code || '', error: '' };
  let ws = null, pc = null, dc = null, stopped = false, retry = 0, pingTimer = 0, rtcTimer = 0;
  const set = (status, error = '') => { L.status = status; L.error = error; onStatus(L); };
  const relay = (d) => { if (ws && ws.readyState === 1) ws.send(msg(C2S.PAD_RELAY, { d })); };

  // inputs and pings: over the direct channel when it is open, otherwise through the server
  L.send = (d) => { if (dc && dc.readyState === 'open') { try { dc.send(JSON.stringify(d)); return; } catch {} } relay(d); };

  const handle = (d) => {
    if (!d || typeof d !== 'object') return;
    if (d.i) onInput(d.i);
    else if (d.cal) onCal();                                // the PC says the countdown is on: take the way the phone is held as straight
    else if (d.p != null) L.send({ q: d.p });             // the PC answers a ping so the phone can show the round trip
    else if (d.q != null) { L.rtt = Math.round(performance.now() - d.q); onStatus(L); }
    else if (d.sdp) signalIn(d.sdp);
    else if (d.ice) { if (pc) pc.addIceCandidate(d.ice).catch(() => {}); }
  };

  async function signalIn(desc) {
    try {
      if (!pc) makePc();
      await pc.setRemoteDescription(desc);
      if (desc.type === 'offer') { await pc.setLocalDescription(); relay({ sdp: pc.localDescription.toJSON() }); }
    } catch { /* stays on the relay */ }
  }
  function wireChannel(ch) {
    dc = ch;
    ch.onopen = () => { L.direct = true; clearTimeout(rtcTimer); set(L.status); };
    ch.onclose = () => { if (dc === ch) { dc = null; L.direct = false; if (!stopped) set(L.status); } };
    ch.onmessage = (e) => { try { handle(JSON.parse(e.data)); } catch {} };
  }
  function makePc() {
    pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = (e) => { if (e.candidate) relay({ ice: e.candidate.toJSON() }); };
    pc.ondatachannel = (e) => wireChannel(e.channel);
  }
  async function startRtc() {
    if (!rtc || typeof RTCPeerConnection === 'undefined') return;
    closeRtc(); makePc();
    if (role === 'pad') { // the phone offers; unordered and no resends, so an old reading never holds up a new one
      wireChannel(pc.createDataChannel('pad', { ordered: false, maxRetransmits: 0 }));
      try { await pc.setLocalDescription(); relay({ sdp: pc.localDescription.toJSON() }); } catch {}
    }
    rtcTimer = setTimeout(() => { /* no direct path (some mobile networks): the relay carries on */ }, 8000);
  }
  function closeRtc() { clearTimeout(rtcTimer); try { dc?.close(); } catch {} try { pc?.close(); } catch {} dc = null; pc = null; L.direct = false; }

  function open() {
    if (stopped) return;
    ws = new WebSocket(target);
    ws.onopen = () => { retry = 0; ws.send(msg(role === 'host' ? C2S.PAD_HOST : C2S.PAD_JOIN, { code: L.code })); set('waiting'); };
    ws.onmessage = (e) => {
      const m = parse(e.data); if (!m) return;
      if (m.t === S2C.ERR) { if (role === 'pad') { stopped = true; set('closed', m.msg); ws.close(); } return; }
      if (m.t !== S2C.PAD) return;
      if (m.ev === 'code') { L.code = m.code; onCode(m.code); set('waiting'); }
      else if (m.ev === 'paired' || m.ev === 'joined') { set('paired'); startRtc(); }
      else if (m.ev === 'unpaired' || m.ev === 'gone') { closeRtc(); set('waiting'); if (m.ev === 'gone') { stopped = true; set('closed', 'The game page closed.'); } }
      else if (m.ev === 'm') handle(m.d);
    };
    ws.onclose = () => { closeRtc(); if (stopped) return; set('connecting'); setTimeout(open, Math.min(8000, RETRY_MS * ++retry)); };
    ws.onerror = () => {};
  }
  open();
  if (role === 'pad') pingTimer = setInterval(() => L.status === 'paired' && L.send({ p: performance.now() }), 1000);
  L.close = () => { stopped = true; clearInterval(pingTimer); closeRtc(); try { ws?.close(); } catch {} set('closed'); };
  return L;
}
export const PAD_URL = (code) => `${siteUrl()}/pad.html#${code}`; // the phone controller always comes from our server
export const padCodeOk = (c) => /^\d+$/.test(c) && c.length === PAD_CODE_LEN;
