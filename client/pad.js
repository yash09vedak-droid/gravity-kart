// The phone side of "phone as a controller": tilt steers, big buttons brake and tuck.
import { padLink, padCodeOk } from './padlink.js';
import { createTilt } from './tilt.js';
import { packPad, PAD_BEAT_MS } from '../shared/protocol.js';

const $ = (id) => document.getElementById(id);
const tilt = createTilt();
const btn = { brake: 0, tuck: 0, left: 0, right: 0 };
let link = null, seq = 0, lastSent = '', lastAt = 0, holdThrow = 0, holdBoost = 0, loop = 0, wake = null;

$('code').value = (location.hash || '').replace(/\D/g, '').slice(0, 5);
$('go').addEventListener('click', async () => {
  const code = $('code').value.trim();
  if (!padCodeOk(code)) { $('err').textContent = 'The code has 5 digits.'; return; }
  $('err').textContent = '';
  goLandscape();
  const ok = await tilt.enable(); // this tap is what lets an iPhone ask for tilt permission
  show(code, ok);
});

// Android: full screen, locked to landscape (only allowed from a tap, in full screen). iPhone has neither: the page asks to turn it.
function goLandscape() {
  try { const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); p?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch {}
}
$('anyway').addEventListener('click', () => $('pad').classList.add('anyway'));
function show(code, tiltOk) {
  $('join').style.display = 'none'; $('pad').style.display = 'block';
  if (!tiltOk) { $('bLeft').style.display = $('bRight').style.display = 'flex'; $('wheel').style.opacity = '.25'; $('lvl').style.display = 'none'; }
  try { navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {}); } catch {}
  link = padLink('pad', {
    code,
    onCal: () => tilt.calibrate(), // the game sends this all through the countdown, so "straight" is however you hold it at GO
    onStatus: (L) => {
      $('dot').classList.toggle('ok', L.status === 'paired');
      if (L.status === 'paired' && !L._cal) { L._cal = 1; setTimeout(() => tilt.calibrate(), 2500); } // a first guess; the countdown sets it properly
      $('stat').textContent = L.status === 'paired' ? `Connected · ${L.direct ? 'direct' : 'via server'}${L.rtt ? ` · ${L.rtt} ms` : ''}${!L.direct && L.rtt > 120 ? ' · same Wi-Fi as the PC is faster' : ''}`
        : L.status === 'closed' ? (L.error || 'Disconnected') : L.status === 'waiting' ? 'Waiting for the game page…' : 'Connecting…';
      if (L.status === 'closed' && L.error) { clearInterval(loop); backToJoin(L.error); }
    },
  });
  loop = setInterval(tick, 1000 / 60);
}
function backToJoin(err) { $('pad').style.display = 'none'; $('join').style.display = 'flex'; $('err').textContent = err; link?.close(); tilt.disable(); }

function tick() {
  const steer = tilt.on ? tilt.steer : btn.right - btn.left;
  $('wheel').style.transform = `rotate(${(tilt.on ? tilt.tilt() * 180 / Math.PI : steer * 40).toFixed(1)}deg)`; // the wheel shows the real tilt angle
  $('angle').textContent = tilt.on ? `${Math.round(tilt.tilt() * 180 / Math.PI)}°  ·  steer ${Math.round(steer * 100)}%` : '';
  if (!link || link.status !== 'paired') return;
  const now = performance.now();
  const s = { steer, brake: btn.brake, tuck: btn.tuck, throw: now < holdThrow ? 1 : 0, boost: now < holdBoost ? 1 : 0 };
  const key = `${Math.round(steer * 100)}|${s.brake}|${s.tuck}|${s.throw}|${s.boost}`;
  if (key === lastSent && now - lastAt < PAD_BEAT_MS) return; // unchanged: only a heartbeat
  lastSent = key; lastAt = now; link.send({ i: packPad(++seq, s) });
}

const hold = (id, on, off) => {
  const el = $(id);
  const down = (e) => { e.preventDefault(); el.classList.add('on'); on(); try { navigator.vibrate?.(12); } catch {} };
  const up = (e) => { e.preventDefault(); el.classList.remove('on'); off && off(); };
  el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
};
hold('bBrake', () => { btn.brake = 1; }, () => { btn.brake = 0; });
hold('bTuck', () => { btn.tuck = 1; }, () => { btn.tuck = 0; });
hold('bLeft', () => { btn.left = 1; }, () => { btn.left = 0; });
hold('bRight', () => { btn.right = 1; }, () => { btn.right = 0; });
hold('bThrow', () => { holdThrow = performance.now() + 150; });
hold('bBoost', () => { holdBoost = performance.now() + 150; });
$('lvl').addEventListener('click', () => tilt.calibrate());
document.addEventListener('visibilitychange', () => { if (!document.hidden && wake && wake.released) navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {}); });
addEventListener('contextmenu', (e) => e.preventDefault());
