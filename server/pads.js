// Pairs a PC page with the phone that will steer it, and passes their messages along. Not part of any room.
import { S2C, msg, cleanPadCode, PAD_CODE_LEN } from '../shared/protocol.js';

const MAX_FAILS = 8;        // wrong codes from one connection before it is cut off
const RELAY_PER_SEC = 240;  // messages a pad connection may pass along per second

export function createPads({ now = Date.now } = {}) {
  const pairs = new Map(); // code -> { host, pad }
  const newCode = () => {
    let code;
    do code = String(Math.floor(Math.random() * 10 ** PAD_CODE_LEN)).padStart(PAD_CODE_LEN, '0'); while (pairs.has(code));
    return code;
  };
  const tell = (c, data) => c && c.send(msg(S2C.PAD, data));

  return {
    pairs,
    host(c) {
      if (c.padHost) return tell(c, { ev: 'code', code: c.padHost.code });
      const entry = { code: newCode(), host: c, pad: null }; pairs.set(entry.code, entry); c.padHost = entry;
      tell(c, { ev: 'code', code: entry.code });
    },
    join(c, raw) {
      const code = cleanPadCode(raw), entry = pairs.get(code);
      if (!entry) { c.padFails = (c.padFails || 0) + 1; if (c.padFails >= MAX_FAILS) c.kick?.(); return `No controller code ${code || '?????'}.`; }
      if (entry.pad && entry.pad !== c) return 'That code already has a phone on it.';
      if (c.padOf === entry) return;
      c.padOf = entry; entry.pad = c;
      tell(c, { ev: 'joined' }); tell(entry.host, { ev: 'paired' });
    },
    // pass a message from one side to the other
    relay(c, d) {
      const entry = c.padHost || c.padOf; if (!entry) return 'Not paired.';
      const t = now();
      if (!c.padWin || t - c.padWin > 1000) { c.padWin = t; c.padN = 0; }
      if (++c.padN > RELAY_PER_SEC) return;
      tell(c === entry.host ? entry.pad : entry.host, { ev: 'm', d });
    },
    drop(c) {
      const h = c.padHost;
      if (h) { pairs.delete(h.code); if (h.pad) { h.pad.padOf = null; tell(h.pad, { ev: 'gone' }); } c.padHost = null; }
      const e = c.padOf;
      if (e) { if (e.pad === c) e.pad = null; c.padOf = null; tell(e.host, { ev: 'unpaired' }); }
    },
  };
}
