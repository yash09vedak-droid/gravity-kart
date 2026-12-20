// v1.70.3: the Ski Flying briefing: six short pages shown before the first ride on the snow map. Skippable (Skip, Esc, or "don't show again").
// Plain words and pictures for young and non-technical players: no graphs, no numbers beyond a few easy ones.
const KEY = 'gk-ski-brief-off';
const get = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const set = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch {} };
export const skiBriefWanted = () => !get();

// a tiny picture of a kart on the landing slope: ok (flat on it), bad (a bit crooked), crash (far off)
const kartSvg = (deg, tone, label) => `<figure><svg viewBox="0 0 120 70" width="120" height="70" aria-hidden="true"><polygon points="0,10 120,52 120,70 0,70" fill="#eef4fa" stroke="#9db8d3" stroke-width="2"/><g transform="translate(60,${31 - Math.sin(deg / 57.3) * 6}) rotate(${22 - deg})"><rect x="-22" y="-9" width="44" height="12" rx="5" fill="${tone}"/><rect x="-26" y="3" width="52" height="4" rx="2" fill="#2b6fd6"/><circle cx="-6" cy="-14" r="6" fill="${tone}"/></g></svg><figcaption>${label}</figcaption></figure>`;

const PAGES = [
  { t: 'Welcome to Ski Flying ❄️', b: ['<b>5 giant jumps</b> on a 5.5 km snow slope.', 'You fly for about <b>5 seconds</b> off each ramp. The more speed you have at the top of the ramp, the <b>farther</b> you fly.', 'Your kart has <b>skis</b> instead of wheels. Same gravity racing, new tricks!'] },
  { t: 'Before the ramp', b: ['Stay <b>straight</b> on the way up to every ramp. Each ramp is on a straight bit of track.', 'Hold <b>Shift</b> (tuck) to go faster. Let go to slow down a little.', 'Don\'t brake on the ramp: you want <b>all your speed</b> when you leave it.'] },
  { t: 'In the air', b: ['A little level meter shows your kart and the slope you will land on.', '<b>Tuck (Shift)</b> leans you forward: nose <b>down</b>. <b>Let go</b> and the nose tips up a little. <b>S / Brake</b> leans you <b>back</b>: nose <b>up</b> fast.', 'Keep the nose <b>level with the slope below</b>. Tap Shift, don\'t hold it the whole flight.'] },
  { t: 'Landing', html: `<div class="skb-row">${kartSvg(0, '#2bb673', 'Flat on the slope: you keep your speed')}${kartSvg(14, '#f2a900', 'A bit crooked: you lose speed')}${kartSvg(34, '#d9381e', 'Way off: CRASH')}</div>`, b: ['The closer you land to the slope\'s angle, the <b>more speed you keep</b>.'] },
  { t: 'If you crash', b: ['Your kart rolls over and the rider flies off. You stay down.', 'Press <b>R</b> (or the <b>R · New kart</b> button) for a <b>fresh kart</b>. It starts from <b>zero speed</b> on the slope.', 'No button pressed? You are put back after <b>15 seconds</b>.'] },
  { t: 'Walls, skis and friends', b: ['The walls are <b>low brick walls</b>. Hit one <b>hard from the side</b> and your skis stop but your body keeps going: the kart <b>tips over</b>. After a big jump, <b>slow down</b> and aim straight.', 'Leave the ramp <b>straight</b>. Take off at an angle and you fly <b>over the wall</b> and off the track. Watch out: a bump from a friend at the ramp can send you sideways!', 'Skis grip snow <b>less</b> than wheels: steer <b>gently</b> and brake early.', 'Ride close behind another kart to <b>slipstream</b>: the bar at the top shows it.'] },
];

export function skiBrief(onDone) {
  if (get()) { onDone?.(); return; }
  let i = 0, done = false;
  const box = document.createElement('div'); box.id = 'skiBrief'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Ski Flying: what to know');
  box.innerHTML = `<style>
  #skiBrief{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(8,24,44,.78);font-family:Barlow,system-ui,sans-serif;color:#fff}
  #skiBrief .skb{width:min(560px,92vw);padding:22px 24px 16px;border-radius:20px;background:linear-gradient(#17406e,#0d2747);border:3px solid #fff;box-shadow:0 12px 40px #000a}
  #skiBrief h2{margin:0 0 10px;font:400 28px Bungee,sans-serif;color:#ffd60a;text-shadow:0 3px 0 #0a1f38}
  #skiBrief p{margin:8px 0;font-size:18px;line-height:1.35}
  #skiBrief .skb-row{display:flex;gap:10px;justify-content:space-around;margin:6px 0 10px}
  #skiBrief figure{margin:0;text-align:center;font-size:13px;font-weight:700;max-width:150px}#skiBrief svg{background:rgba(255,255,255,.08);border-radius:10px}
  #skiBrief .skb-bar{display:flex;align-items:center;gap:8px;margin-top:14px}
  #skiBrief .skb-dots{flex:1;display:flex;gap:6px}#skiBrief .skb-dots i{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.3)}#skiBrief .skb-dots i.on{background:#ffd60a}
  #skiBrief button{font:800 16px system-ui;padding:9px 16px;border-radius:12px;border:2px solid #fff;background:#1f5da3;color:#fff;cursor:pointer}
  #skiBrief button.go{background:#ffd60a;color:#10223a;border-color:#ffd60a}
  #skiBrief button.sk{background:none;border-color:rgba(255,255,255,.5);font-weight:700}
  #skiBrief label{display:block;margin-top:10px;font-size:13px;opacity:.85;cursor:pointer}
  </style><div class="skb"><h2></h2><div class="skb-html"></div><div class="skb-text"></div>
  <div class="skb-bar"><button type="button" class="sk" id="skbSkip">Skip</button><div class="skb-dots"></div><button type="button" id="skbBack">Back</button><button type="button" class="go" id="skbNext">Next</button></div>
  <label><input type="checkbox" id="skbOff"> Don't show this again</label></div>`;
  const q = (s) => box.querySelector(s), dots = q('.skb-dots'); PAGES.forEach(() => dots.appendChild(document.createElement('i')));
  const finish = () => { if (done) return; done = true; set(q('#skbOff').checked); removeEventListener('keydown', key, true); box.remove(); onDone?.(); };
  const draw = () => {
    const p = PAGES[i]; q('h2').textContent = p.t; q('.skb-html').innerHTML = p.html || ''; q('.skb-text').innerHTML = p.b.map((x) => `<p>${x}</p>`).join('');
    [...dots.children].forEach((d, n) => d.classList.toggle('on', n === i)); q('#skbBack').style.visibility = i ? 'visible' : 'hidden'; q('#skbNext').textContent = i === PAGES.length - 1 ? 'Start riding!' : 'Next';
  };
  const next = () => (i === PAGES.length - 1 ? finish() : (i++, draw()));
  const key = (e) => { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); finish(); } else if (e.code === 'Enter' || e.code === 'ArrowRight') { e.stopPropagation(); e.preventDefault(); next(); } else if (e.code === 'ArrowLeft' && i) { e.stopPropagation(); i--; draw(); } };
  q('#skbSkip').addEventListener('click', finish); q('#skbNext').addEventListener('click', next); q('#skbBack').addEventListener('click', () => { if (i) { i--; draw(); } });
  addEventListener('keydown', key, true); draw(); document.body.appendChild(box); q('#skbNext').focus();
}
