// Menu music, made live with Web Audio. Music plays on the menus only. A section can instead play a recorded track
// (v1.42.9: the home page plays the Chaos Club Anthem MP3); if the file can't load, the procedural tune plays instead:
// once a race or a match starts, the game's own sounds take over (see client/sfx.js).
//   home: the Chaos Club home page: "Chaos Club anthem", a desi party groove (synth dhol, claps, bouncy bass)
//         with a call-and-response hook: one voice calls, a giggly voice answers back, like friends teasing
//   gk:   the Gravity Karts menu and results: the same tune, full drum and bass groove
//   bk:   the Bumpy Karts menu and results: bouncy fairground funk, boing bass and brass stabs
// Each tune lives in THEMES, so it can be swapped without touching the engine.

import { createIdleFade } from './idle-fade.js';

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const mod = (a, n) => ((a % n) + n) % n;

const CH = { C: [60, 64, 67], Bb: [58, 62, 65], F: [57, 60, 65], G: [55, 59, 62], Am: [57, 60, 64] };
const ROOT = { C: 36, Bb: 34, F: 41, G: 43, Am: 45 };

export const THEMES = {
  // The Chaos Club anthem (council verdict, v1.33): 124 BPM, C mixolydian (the flat 7th, Bb, keeps it cheeky).
  // 32 bars (~62 s), four 8-bar parts so a long wait in the lobby keeps changing:
  //   A: dhol groove, the call (lead) and the giggly answer (squeak)    B: everyone in, the full hook, a "whoop"
  //   brk: drums drop to dhol and claps, giggles, a build                A2: the call and answer again with the full kit
  chaos: {
    bpm: 124,
    form: [
      { name: 'A', chords: ['C', 'Bb', 'F', 'G'], drums: 'dhol', hook: 'call', pad: 'stab', hats: 0.5 },
      { name: 'B', chords: ['Am', 'F', 'C', 'G'], drums: 'full', hook: 'full', pad: 'sustain', hats: 1, whoop: true },
      { name: 'brk', chords: ['F', 'G', 'Am', 'G'], drums: 'break', hook: 'laugh', pad: 'sustain', hats: 0 },
      { name: 'A2', chords: ['C', 'Bb', 'F', 'G'], drums: 'full', hook: 'call', pad: 'stab', hats: 1, whoop: true }
    ],
    bass: [[0, 2, 0], [3, 1, 12], [4, 2, 0], [6, 1, 12], [8, 2, 0], [10, 1, 7], [12, 2, 0], [14, 1, 10]],
    // the call: two bars of lead, then the answer: two bars of quick "ha-ha-ha" giggles a little higher
    call: [[0, 67, 2], [2, 72, 2], [4, 76, 2], [6, 79, 4], [11, 76, 1], [12, 77, 2], [14, 76, 2], [16, 74, 3], [19, 72, 1], [20, 70, 2], [22, 72, 4]],
    answer: [[32, 81, 1], [33, 79, 1], [34, 81, 1], [36, 77, 1], [37, 76, 1], [38, 77, 1], [40, 72, 2], [44, 74, 1], [46, 76, 1],
      [48, 79, 1], [49, 77, 1], [50, 79, 1], [52, 74, 1], [53, 72, 1], [54, 74, 1], [56, 71, 2], [60, 74, 1], [62, 79, 2]],
    hook: [[0, 76, 2], [2, 76, 1], [3, 74, 1], [4, 72, 2], [6, 69, 2], [8, 72, 4], [12, 74, 2], [14, 76, 2],
      [16, 77, 3], [19, 76, 1], [20, 74, 2], [22, 72, 2], [24, 69, 4], [28, 72, 2], [30, 74, 2],
      [32, 76, 2], [34, 79, 2], [36, 76, 2], [38, 72, 2], [40, 74, 4], [44, 76, 2], [46, 77, 2],
      [48, 79, 4], [52, 77, 2], [54, 76, 2], [56, 74, 6], [62, 67, 2]],
    dagga: [0, 6, 10], tilli: [2, 3, 7, 11, 12, 14, 15], // dhol: the low (dagga) and high (tilli) sides of a bhangra chaal
    voice: { bass: 'boing', lead: 'brass', pad: 'stab' }
  },
  dnb: {
    bpm: 172,
    chords: [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]], // Am, F, C, G
    bassRoot: [33, 29, 36, 31],
    bass: [[0, 6, 0], [6, 2, 12], [10, 4, 0], [14, 2, 7]], // [16th step, length in 16ths, semitones above the root]
    hook: [ // four bars of [16th step from the phrase start, MIDI note, length in 16ths]
      [0, 76, 2], [3, 72, 2], [6, 69, 1], [8, 71, 1], [10, 72, 1], [12, 74, 1], [14, 76, 2],
      [16, 79, 3], [19, 76, 1], [22, 74, 2], [24, 72, 1], [26, 71, 1], [28, 69, 4],
      [32, 76, 2], [35, 72, 2], [38, 69, 1], [40, 71, 1], [42, 72, 1], [44, 74, 1], [46, 76, 2],
      [48, 74, 3], [51, 72, 1], [54, 71, 2], [56, 67, 2], [59, 69, 5]
    ],
    kick: [0, 10], snare: [4, 12], ghost: [7, 15], halfKick: [0], halfSnare: [8], perc: [],
    voice: { bass: 'reese', lead: 'square', pad: 'sustain' }
  },
  bumpy: {
    bpm: 118,
    chords: [[65, 69, 72], [62, 65, 69], [62, 65, 70], [64, 67, 72]], // F, Dm, Bb, C
    bassRoot: [41, 38, 34, 36],
    bass: [[0, 2, 0], [3, 1, 12], [4, 2, 0], [7, 1, 12], [8, 2, 0], [10, 1, 7], [12, 2, 0], [14, 1, 12]],
    hook: [
      [0, 72, 1], [2, 69, 1], [4, 72, 1], [6, 74, 1], [8, 72, 2], [11, 69, 1], [12, 65, 3],
      [16, 74, 1], [18, 77, 1], [20, 74, 1], [22, 72, 1], [24, 69, 2], [27, 65, 1], [28, 62, 3],
      [32, 70, 1], [34, 74, 1], [36, 77, 2], [39, 74, 1], [40, 70, 1], [42, 74, 1], [44, 77, 3],
      [48, 79, 2], [51, 77, 1], [52, 76, 2], [55, 74, 1], [56, 72, 2], [59, 70, 1], [60, 67, 3]
    ],
    kick: [0, 8, 11], snare: [4, 12], ghost: [], halfKick: [0, 8], halfSnare: [12], perc: [3, 14], // perc = woodblock
    voice: { bass: 'boing', lead: 'brass', pad: 'stab' }
  }
};

// What each section plays: cut = the filter on the whole mix; lead 'alt' = the hook every other 4-bar phrase.
export const SECTIONS = {
  off: null,
  home: { theme: 'chaos', bass: 0.85, pad: 0.8, leadVol: 0.7, hats: 0.8, cut: 6500 },
  gk: { theme: 'dnb', drums: 'full', bass: 1, pad: 0.6, lead: 'alt', leadVol: 0.75, hats: 1, cut: 4200 },
  bk: { theme: 'bumpy', drums: 'full', bass: 1, pad: 1, lead: 'alt', leadVol: 0.8, hats: 1, cut: 7000 }
};

// Which section fits the game right now. Pure, so it can be tested in node.
// g: { state: 'menu'|'race'|'online'|'replay'|'sumo', screen: 'home'|'menu'|'bump'|'lobby', results, sumoDone }
export function pickSection(g) {
  if (g.state === 'sumo') return g.sumoDone ? 'bk' : 'off'; // in the arena: bell, bumps and crowd, no music
  if (g.state === 'race' || g.state === 'online') return g.results ? 'gk' : 'off'; // racing: wind and wheels, no music
  if (g.state === 'replay') return 'gk';
  if (g.screen === 'menu') return 'gk';
  if (g.screen === 'bump') return 'bk';
  return 'home';
}

export function createMusic(ctx, out, noise, { tracks = {} } = {}) {
  const C = ctx;
  // ---- recorded tracks (tracks: { section: url }): streamed from an <audio> element, looped, with its own fade
  const idle = createIdleFade(C); idle.node.connect(out); // v1.61: fades the menu music after 3 minutes with no input
  const trackG = C.createGain(); trackG.gain.value = 0; trackG.connect(idle.node);
  let audio = null, trackOn = false, trackFailed = false, pauseT = null, direct = false;
  const hasTrack = (name) => !!tracks[name] && !trackFailed;
  const trackVol = (t, tau = 0.4) => { const g = trackOn ? volume * volume * 0.55 : 0; trackG.gain.setTargetAtTime(g, t, tau); if (direct && audio) audio.volume = Math.min(1, g); };
  function playTrack(name, now) {
    if (!audio) {
      audio = new Audio(); audio.loop = true; audio.preload = 'auto'; audio.src = tracks[name];
      audio.addEventListener('error', () => { trackFailed = true; const was = trackOn; trackOn = false; if (was) { const n = sec; sec = 'off'; this_.want(n); } }); // no file: the procedural tune takes over
      try { C.createMediaElementSource(audio).connect(trackG); } catch (e) { direct = true; } // no Web Audio route: set the element's own volume instead
    }
    clearTimeout(pauseT); trackOn = true; if (volume > 0) audio.play().catch(() => {}); trackVol(now, 0.6);
  }
  function stopTrack(now) {
    if (!trackOn) return; trackOn = false; trackVol(now, 0.25);
    clearTimeout(pauseT); pauseT = setTimeout(() => { if (!trackOn) audio?.pause(); }, 1500); // paused after the fade; the song resumes where it left off
  }
  let this_ = null;
  // ---- the mix: everything -> lowpass -> compressor -> volume -> out
  const vol = C.createGain(); vol.gain.value = 0; vol.connect(idle.node);
  const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.15; comp.connect(vol);
  const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.8; lp.connect(comp);
  const dry = C.createGain(); dry.connect(lp);
  const dl = C.createDelay(1); dl.delayTime.value = 0.26; const fb = C.createGain(); fb.gain.value = 0.3; const wet = C.createGain(); wet.gain.value = 0.25;
  dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(lp); // an echo on the lead

  // ---- sustained pad (drum and bass): three notes, two detuned saws each, retuned each bar
  const padF = C.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 1100; padF.Q.value = 0.5;
  const padG = C.createGain(); padG.gain.value = 0; padG._lvl = 0; padF.connect(padG); padG.connect(dry);
  const padV = [0, 1, 2].map(() => [-9, 9].map((det) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.connect(padF); o.start(); return o; }));
  // ---- reese bass (drum and bass): two detuned saws + a sub sine, with a slow wobble on the filter
  const bassF = C.createBiquadFilter(); bassF.type = 'lowpass'; bassF.frequency.value = 320; bassF.Q.value = 3;
  const reeseG = C.createGain(); reeseG.gain.value = 0; bassF.connect(reeseG); reeseG.connect(dry);
  const reese = [-14, 14].map((det) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.connect(bassF); o.start(); return o; });
  const wob = C.createOscillator(); wob.frequency.value = 1.43; const wobG = C.createGain(); wobG.gain.value = 140; wob.connect(wobG); wobG.connect(bassF.frequency); wob.start();
  const sub = C.createOscillator(); sub.type = 'sine'; sub.start(); const subG = C.createGain(); subG.gain.value = 0; sub.connect(subG); subG.connect(comp);

  let sec = 'off', pending = null, step = 0, nextT = 0, volume = 0, timer = null, fake = null, T = THEMES.dnb, SD = 60 / T.bpm / 4;
  const clock = () => (fake === null ? C.currentTime : fake);
  const setVol = (t, tau = 0.1) => vol.gain.setTargetAtTime(sec === 'off' ? 0 : volume * volume * 0.6, t, tau);

  const noiseHit = (t, type, f, q, level, decay, dest = dry) => {
    const s = C.createBufferSource(); s.buffer = noise; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain();
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + decay + 0.02);
  };
  const tone = (t, type, f0, f1, level, decay, dest = dry, glide = 0.08) => {
    const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay); o.connect(g); g.connect(dest); o.start(t); o.stop(t + decay + 0.02);
  };
  const kick = (t, level = 1) => {
    tone(t, 'sine', 170, 46, level * 0.9, 0.3, comp, 0.11);
    noiseHit(t, 'highpass', 3000, 0.7, level * 0.12, 0.012);
    if (padG._lvl) { padG.gain.setTargetAtTime(padG._lvl * 0.45, t, 0.005); padG.gain.setTargetAtTime(padG._lvl, t + 0.04, 0.08); } // the pad ducks under the kick
  };
  const snare = (t, level = 1) => { noiseHit(t, 'bandpass', 1900, 0.8, level * 0.55, 0.17); tone(t, 'triangle', 230, 170, level * 0.35, 0.09, dry, 0.06); };
  const clap = (t) => { for (let i = 0; i < 3; i++) noiseHit(t + i * 0.011, 'bandpass', 1400, 1.2, 0.4, 0.12); };
  const hat = (t, level) => noiseHit(t, 'highpass', 7500, 0.8, level, 0.035);
  const block = (t) => tone(t, 'sine', 1250, 1250, 0.18, 0.06);
  const dagga = (t, level = 1) => { tone(t, 'sine', 130, 62, level * 0.75, 0.32, comp, 0.09); noiseHit(t, 'lowpass', 500, 0.8, level * 0.18, 0.05); }; // the big side of the dhol
  const tilli = (t, level = 1) => { tone(t, 'triangle', 420, 330, level * 0.16, 0.07, dry, 0.03); noiseHit(t, 'bandpass', 2600, 1.5, level * 0.2, 0.05); }; // the stick side: a sharp slap
  const squeak = (t, m, len, level) => { // the giggly answer: a short note that slides up into pitch, like a laugh
    const f = midiHz(m), d = Math.min(len * SD, 0.22), o = C.createOscillator(), o2 = C.createOscillator(), g = C.createGain();
    o.type = 'triangle'; o2.type = 'square'; o.frequency.setValueAtTime(f * 0.84, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035); o2.frequency.setValueAtTime(f * 0.84, t); o2.frequency.exponentialRampToValueAtTime(f, t + 0.035);
    const vib = C.createOscillator(), vg = C.createGain(); vib.frequency.value = 11; vg.gain.value = f * 0.015; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const o2g = C.createGain(); o2g.gain.value = 0.25; o2.connect(o2g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * 0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.06);
    o.connect(g); o2g.connect(g); g.connect(dry); g.connect(dl); for (const x of [o, o2, vib]) { x.start(t); x.stop(t + d + 0.08); }
  };
  const whoop = (t, level = 1) => { // friends shouting "whoo!": rising filtered noise and a gliding whistle
    for (const [f, q, lv] of [[700, 2.5, 0.16], [1400, 3, 0.1]]) { const s2 = C.createBufferSource(); s2.buffer = noise; const fl = C.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q; const g = C.createGain();
      fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.35); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lv * level, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      s2.connect(fl); fl.connect(g); g.connect(dry); s2.start(t, Math.random()); s2.stop(t + 0.75); }
    tone(t, 'sine', 900, 1800, 0.035 * level, 0.5, dry, 0.3);
  };
  const lead = (t, m, len, level) => {
    const f = midiHz(m), d = len * SD, brass = T.voice.lead === 'brass';
    const o = C.createOscillator(), o2 = C.createOscillator(), fl = C.createBiquadFilter(), g = C.createGain();
    o.type = brass ? 'sawtooth' : 'square'; o.frequency.value = f; o2.type = brass ? 'sawtooth' : 'triangle'; o2.frequency.value = brass ? f : f * 2; o2.detune.value = brass ? 12 : 6;
    fl.type = 'lowpass'; fl.Q.value = brass ? 1.5 : 4;
    if (brass) { fl.frequency.setValueAtTime(700, t); fl.frequency.linearRampToValueAtTime(3200, t + 0.04); fl.frequency.setTargetAtTime(1400, t + 0.06, 0.1); }
    else { fl.frequency.setValueAtTime(4200, t); fl.frequency.exponentialRampToValueAtTime(900, t + Math.max(0.12, d)); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * 0.11, t + 0.006); g.gain.setTargetAtTime(level * 0.06, t + 0.03, 0.08); g.gain.setTargetAtTime(0, t + d * 0.92, 0.03);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(dry); g.connect(dl); o.start(t); o2.start(t); o.stop(t + d + 0.2); o2.stop(t + d + 0.2);
  };
  const stab = (t, ch, level) => { // a short off-beat chord: the fairground "skank"
    for (const m of ch) { const o = C.createOscillator(), fl = C.createBiquadFilter(), g = C.createGain(); o.type = 'square'; o.frequency.value = midiHz(m);
      fl.type = 'lowpass'; fl.frequency.value = 2200; g.gain.setValueAtTime(level * 0.035, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(fl); fl.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.14); }
  };
  const bassNote = (t, m, len, level) => {
    const f = midiHz(m), end = t + len * SD * 0.92;
    if (T.voice.bass === 'boing') { // a plucked, slightly springy bass
      const o = C.createOscillator(), s2 = C.createOscillator(), fl = C.createBiquadFilter(), g = C.createGain();
      o.type = 'square'; s2.type = 'sine'; o.frequency.setValueAtTime(f * 1.12, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); s2.frequency.value = f;
      fl.type = 'lowpass'; fl.Q.value = 6; fl.frequency.setValueAtTime(1800, t); fl.frequency.exponentialRampToValueAtTime(260, t + 0.18);
      g.gain.setValueAtTime(0.26 * level, t); g.gain.exponentialRampToValueAtTime(0.001, end + 0.05);
      o.connect(fl); s2.connect(fl); fl.connect(g); g.connect(comp); o.start(t); s2.start(t); o.stop(end + 0.08); s2.stop(end + 0.08);
      return;
    }
    for (const o of reese) o.frequency.setValueAtTime(f, t);
    sub.frequency.setValueAtTime(f, t);
    if (level >= 1) { reeseG.gain.setTargetAtTime(0.22 * level, t, 0.004); reeseG.gain.setTargetAtTime(0, end, 0.02); }
    subG.gain.setTargetAtTime((level >= 1 ? 0.32 : 0.22) * Math.min(1, level), t, 0.006); subG.gain.setTargetAtTime(0, end, 0.03);
  };

  function hush(t) { for (const p of [padG.gain, reeseG.gain, subG.gain]) { p.cancelScheduledValues(t); p.setTargetAtTime(0, t, 0.05); } padG._lvl = 0; }

  function play(s, t) {
    const s16 = mod(s, 16), bar = Math.floor(s / 16);
    if (s16 === 0 && pending) { sec = pending; pending = null; lp.frequency.setTargetAtTime(SECTIONS[sec].cut, t, 0.3); }
    const L = SECTIONS[sec]; if (!L) return;
    if (T.form) return playForm(s, t, s16, bar, L);
    const ch = mod(bar, 4), phrase = Math.floor(bar / 4), chord = T.chords[ch];
    if (s16 === 0 && T.voice.pad === 'sustain') { // new bar: retune the pad
      chord.forEach((m, i) => padV[i].forEach((o) => o.frequency.setTargetAtTime(midiHz(m), t, 0.03)));
      padG._lvl = 0.05 * L.pad; padG.gain.setTargetAtTime(padG._lvl, t, 0.3);
    }
    if (T.voice.pad === 'stab' && s16 % 4 === 2) stab(t, chord, L.pad);
    // drums
    const has = (arr) => arr.includes(s16);
    if (L.drums === 'full') {
      if (has(T.kick)) kick(t);
      if (has(T.snare)) (T.voice.pad === 'stab' ? clap : snare)(t);
      else if (has(T.ghost)) snare(t, 0.22);
      if (bar % 4 === 3 && s16 >= 13 && T.voice.pad !== 'stab') snare(t, 0.35 + (s16 - 12) * 0.15); // a fill every 4th bar
    } else if (L.drums === 'half') {
      if (has(T.halfKick)) kick(t, 0.7); if (has(T.halfSnare)) snare(t, 0.6);
    }
    if (has(T.perc) && L.drums === 'full') block(t);
    if (L.hats && s16 % 2 === 0) hat(t, (s16 % 4 === 2 ? 0.14 : 0.06) * L.hats);
    // bass
    for (const [st, len, semi] of T.bass) if (st === s16) bassNote(t, T.bassRoot[ch] + semi, len, L.bass);
    // lead hook
    if (L.lead === 'all' || phrase % 2 === 1) { const p = mod(s, 64); for (const [st, m, len] of T.hook) if (st === p) lead(t, m, len, L.leadVol); }
  }

  // Themes with a form (the Chaos Club anthem): four 8-bar parts, each with its own drums, pad and hook.
  function playForm(s, t, s16, bar, L) {
    const partI = mod(Math.floor(bar / 8), T.form.length), P = T.form[partI], inBar = mod(bar, 8), name = P.chords[inBar % 4], chord = CH[name];
    const lastBar = inBar === 7, p64 = mod(s, 64); // position inside the 4-bar call-and-answer
    if (s16 === 0) { // new bar: pad
      if (P.pad === 'sustain') { chord.forEach((m, i) => padV[i].forEach((o) => o.frequency.setTargetAtTime(midiHz(m), t, 0.03))); padG._lvl = 0.045 * L.pad; padG.gain.setTargetAtTime(padG._lvl, t, 0.25); }
      else if (padG._lvl) { padG._lvl = 0; padG.gain.setTargetAtTime(0, t, 0.1); }
      if (inBar === 0 && P.whoop) whoop(t);
    }
    if (P.pad === 'stab' && s16 % 4 === 2) stab(t, chord, L.pad);
    // drums
    const on = (arr) => arr.includes(s16);
    if (P.drums === 'dhol' || P.drums === 'full') {
      if (on(T.dagga)) dagga(t, s16 === 0 ? 1 : 0.75);
      if (on(T.tilli)) tilli(t, s16 % 4 === 3 ? 1 : 0.6);
      if (s16 === 4 || s16 === 12) clap(t);
      if (P.drums === 'full' && (s16 === 0 || s16 === 8)) kick(t, 0.9);
      if (lastBar && s16 >= 12 && P.drums === 'full') snare(t, 0.3 + (s16 - 12) * 0.15); // a fill into the next part
    } else if (P.drums === 'break') {
      if (on(T.tilli)) tilli(t, 0.5);
      if (inBar >= 4 && s16 % (inBar >= 6 ? 2 : 4) === 0) clap(t); // the claps speed up: the build
      if (lastBar && s16 >= 8) snare(t, 0.2 + (s16 - 8) * 0.08);
      if (lastBar && s16 === 8) whoop(t, 0.6);
    }
    if (P.hats && s16 % 2 === 0) hat(t, (s16 % 4 === 2 ? 0.12 : 0.05) * P.hats * L.hats);
    // bass (none in the first half of the break: it drops out, then comes back)
    if (P.drums !== 'break' || inBar >= 4) for (const [st, len, semi] of T.bass) if (st === s16) bassNote(t, ROOT[name] + semi, len, L.bass);
    // hook
    if (P.hook === 'call') {
      for (const [st, m, len] of T.call) if (st === p64) lead(t, m, len, L.leadVol);
      for (const [st, m, len] of T.answer) if (st === p64) squeak(t, m, len, L.leadVol);
    } else if (P.hook === 'full') {
      for (const [st, m, len] of T.hook) if (st === p64) { lead(t, m, len, L.leadVol); if (mod(bar, 8) >= 4) squeak(t, m + 12, len, L.leadVol * 0.35); }
    } else if (P.hook === 'laugh' && inBar % 2 === 1) {
      for (const [st, m, len] of T.answer) if (st < 48 && st - 32 === s16) squeak(t, m, len, L.leadVol * 0.6); // a giggle every other bar
    }
  }

  function schedule(now, ahead = 0.3) { // 0.3 s ahead rides out a slow frame on a phone
    if (sec === 'off' && !pending) return;
    if (trackOn) return; // a recorded track is playing this section
    if (nextT < now - 0.1) { const skip = Math.ceil((now - nextT) / SD); step += skip; nextT += skip * SD; } // a hidden tab fell behind: keep the beat, skip the gap
    while (nextT < now + ahead) { play(step, nextT); step++; nextT += SD; }
  }

  this_ = {
    get section() { return pending || sec; },
    // Ask for a section. Repeating the same ask every frame is fine.
    want(name) {
      if (name === (pending || sec)) return;
      const now = clock();
      if (hasTrack(name)) { hush(now); vol.gain.setTargetAtTime(0, now, 0.15); sec = name; pending = null; playTrack(name, now); return; } // the recorded track instead of the tune
      if (trackOn) { stopTrack(now); sec = 'off'; } // leaving the track: the tune for the next section starts fresh
      const next = SECTIONS[name], cur = SECTIONS[sec];
      if (!next) { hush(now); sec = 'off'; pending = null; setVol(now, 0.25); return; } // into a race or a match: fade the music out
      if (!cur || next.theme !== cur.theme) { // from silence, or to the other tune: a short fade and a fresh start
        const wasOff = !cur; idle.wake(); hush(now); T = THEMES[next.theme]; SD = 60 / T.bpm / 4; dl.delayTime.setValueAtTime(SD * 3, now);
        const t0 = now + (wasOff ? 0.05 : 0.35); if (!wasOff) vol.gain.setTargetAtTime(0, now, 0.08);
        sec = name; pending = null; step = 0; nextT = t0; lp.frequency.setValueAtTime(next.cut, t0); setVol(t0, 0.15); return;
      }
      pending = name; // same tune, different part: change at the next bar
    },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (trackOn) { trackVol(clock(), 0.1); if (volume === 0) audio?.pause(); else audio?.play().catch(() => {}); } else setVol(clock()); }, // muted or a hidden tab: the track pauses
    pump() { if (timer) schedule(C.currentTime); }, // called from the game loop too, in case timers run late
    start() { if (!timer) timer = setInterval(() => schedule(C.currentTime), 30); },
    stop() { clearInterval(timer); timer = null; },
    _at(t) { fake = t; schedule(t); } // offline rendering for checks: pretend the clock reads t
  };
  return this_;
}
