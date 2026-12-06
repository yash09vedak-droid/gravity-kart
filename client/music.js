// Procedural music: drum and bass at 172 BPM, made live with Web Audio (no audio files).
// The tune itself (chords, bass line, hook) lives in THEME, so it can be swapped without touching the engine.
// Sections: menu (half-time, chilled), count (riser that lands on "GO"), race (full groove), final (last 200 m:
// faster hats, the hook doubled an octave up, filter wide open), finish (a stinger) and outro (results).
// Speed opens the filter and lifts the hats, so going fast sounds fast.

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const mod = (a, n) => ((a % n) + n) % n;

export const THEME = {
  bpm: 172,
  // one chord per bar, four-bar loop in A minor: Am, F, C, G (pad notes as MIDI numbers)
  chords: [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]],
  bassRoot: [33, 29, 36, 31], // A1, F1, C2, G1
  // bass rhythm in one bar: [16th step, length in 16ths, semitones above the root]
  bass: [[0, 6, 0], [6, 2, 12], [10, 4, 0], [14, 2, 7]],
  // the hook: four bars of [16th step from the phrase start, MIDI note, length in 16ths]
  hook: [
    [0, 76, 2], [3, 72, 2], [6, 69, 1], [8, 71, 1], [10, 72, 1], [12, 74, 1], [14, 76, 2],
    [16, 79, 3], [19, 76, 1], [22, 74, 2], [24, 72, 1], [26, 71, 1], [28, 69, 4],
    [32, 76, 2], [35, 72, 2], [38, 69, 1], [40, 71, 1], [42, 72, 1], [44, 74, 1], [46, 76, 2],
    [48, 74, 3], [51, 72, 1], [54, 71, 2], [56, 67, 2], [59, 69, 5]
  ],
  stinger: [57, 64, 69, 71, 76] // Am(add9) for crossing the line
};

// What each section plays. cut = filter range [slow, fast]; hats = 8ths or 16ths; lead: 'alt' every other phrase.
const LAYERS = {
  off: null,
  menu: { drums: 'half', bass: 'sub', pad: 1, lead: 'alt', leadVol: 0.45, hats: 8, cut: [1500, 1500] },
  count: { drums: null, bass: null, pad: 1, lead: null, hats: 0, cut: [2400, 2400] },
  race: { drums: 'full', bass: 'reese', pad: 0.5, lead: 'alt', leadVol: 0.8, hats: 8, cut: [1300, 9000] },
  final: { drums: 'full', bass: 'reese', pad: 0.7, lead: 'all', leadVol: 1, octave: true, hats: 16, cut: [9000, 14000] },
  arena: { drums: 'full', bass: 'reese', pad: 0.5, lead: 'alt', leadVol: 0.7, hats: 8, cut: [5000, 5000] },
  outro: { drums: null, bass: 'sub', pad: 0.9, lead: null, hats: 0, cut: [1100, 1100] }
};

// Which section fits the game right now. Pure, so it can be tested in node.
// g: { state: 'menu'|'race'|'online'|'replay'|'sumo', raceTime, toFinish (metres), finished }
export function pickSection(g) {
  if (g.state === 'sumo') return 'arena';
  if (g.state === 'replay') return 'outro';
  if (g.state !== 'race' && g.state !== 'online') return 'menu';
  if (g.finished) return 'finish';
  const t = g.raceTime;
  if (!(t >= -3)) return 'menu'; // pre-race talk: keep it chilled
  if (t < 0) return 'count';
  return g.toFinish < 200 ? 'final' : 'race';
}

export function createMusic(ctx, out, noise) {
  const T = THEME, SD = 60 / T.bpm / 4; // one 16th note in seconds
  const C = ctx;
  // ---- the mix: everything -> lowpass -> compressor -> volume -> out
  const vol = C.createGain(); vol.gain.value = 0; vol.connect(out);
  const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.15; comp.connect(vol);
  const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.8; lp.connect(comp);
  const dry = C.createGain(); dry.connect(lp);
  const dl = C.createDelay(1); dl.delayTime.value = SD * 3; const fb = C.createGain(); fb.gain.value = 0.3; const wet = C.createGain(); wet.gain.value = 0.25;
  dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(lp); // dotted-8th echo for the lead

  // ---- pad: three notes, two detuned saws each, always running; retuned each bar
  const padF = C.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 1100; padF.Q.value = 0.5;
  const padG = C.createGain(); padG.gain.value = 0; padG._lvl = 0; padF.connect(padG); padG.connect(dry);
  const padV = [0, 1, 2].map(() => [-9, 9].map((det) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.connect(padF); o.start(); return o; }));
  // ---- bass: reese (two detuned saws + a sub sine) with a slow wobble on the filter
  const bassF = C.createBiquadFilter(); bassF.type = 'lowpass'; bassF.frequency.value = 320; bassF.Q.value = 3;
  const reeseG = C.createGain(); reeseG.gain.value = 0; bassF.connect(reeseG); reeseG.connect(dry);
  const reese = [-14, 14].map((det) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.connect(bassF); o.start(); return o; });
  const wob = C.createOscillator(); wob.frequency.value = T.bpm / 60 / 2; const wobG = C.createGain(); wobG.gain.value = 140; wob.connect(wobG); wobG.connect(bassF.frequency); wob.start();
  const sub = C.createOscillator(); sub.type = 'sine'; sub.start(); const subG = C.createGain(); subG.gain.value = 0; sub.connect(subG); subG.connect(comp); // the sub skips the lowpass
  // ---- countdown riser: filtered noise that sweeps up into the drop
  const rsrc = C.createBufferSource(); rsrc.buffer = noise; rsrc.loop = true; const rF = C.createBiquadFilter(); rF.type = 'bandpass'; rF.Q.value = 1.2; rF.frequency.value = 300;
  const rG = C.createGain(); rG.gain.value = 0; rsrc.connect(rF); rF.connect(rG); rG.connect(comp); rsrc.start(); // skips the lowpass so the sweep is heard

  let sec = 'off', pending = null, step = 0, nextT = 0, speed = 0, volume = 0, dropT = -1, finT = -1, timer = null, fake = null;
  const clock = () => (fake === null ? C.currentTime : fake);

  const noiseHit = (t, type, f, q, level, decay, dest = dry) => {
    const s = C.createBufferSource(); s.buffer = noise; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain();
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + decay + 0.02);
  };
  const kick = (t, level = 1) => {
    const o = C.createOscillator(), g = C.createGain(); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    g.gain.setValueAtTime(level * 0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(comp); o.start(t); o.stop(t + 0.32);
    noiseHit(t, 'highpass', 3000, 0.7, level * 0.12, 0.012);
    padG.gain.setTargetAtTime(padG._lvl * 0.45, t, 0.005); padG.gain.setTargetAtTime(padG._lvl, t + 0.04, 0.08); // the pad ducks under the kick
  };
  const snare = (t, level = 1) => {
    noiseHit(t, 'bandpass', 1900, 0.8, level * 0.55, 0.17);
    const o = C.createOscillator(), g = C.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.06);
    g.gain.setValueAtTime(level * 0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.1);
  };
  const hat = (t, level) => noiseHit(t, 'highpass', 7500, 0.8, level, 0.035);
  const lead = (t, m, len, level) => {
    const f = midiHz(m), d = len * SD;
    const o = C.createOscillator(), o2 = C.createOscillator(), fl = C.createBiquadFilter(), g = C.createGain();
    o.type = 'square'; o.frequency.value = f; o2.type = 'triangle'; o2.frequency.value = f * 2; o2.detune.value = 6;
    fl.type = 'lowpass'; fl.Q.value = 4; fl.frequency.setValueAtTime(4200, t); fl.frequency.exponentialRampToValueAtTime(900, t + Math.max(0.12, d));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * 0.11, t + 0.006); g.gain.setTargetAtTime(level * 0.06, t + 0.03, 0.08); g.gain.setTargetAtTime(0, t + d * 0.92, 0.03);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(dry); g.connect(dl); o.start(t); o2.start(t); o.stop(t + d + 0.2); o2.stop(t + d + 0.2);
  };
  const bassNote = (t, m, len, mode, level = 1) => {
    const f = midiHz(m), end = t + len * SD * 0.92;
    for (const o of reese) o.frequency.setValueAtTime(f, t);
    sub.frequency.setValueAtTime(f, t);
    if (mode === 'reese') { reeseG.gain.setTargetAtTime(0.22 * level, t, 0.004); reeseG.gain.setTargetAtTime(0, end, 0.02); }
    subG.gain.setTargetAtTime((mode === 'reese' ? 0.32 : 0.22) * level, t, 0.006); subG.gain.setTargetAtTime(0, end, 0.03);
  };
  const stinger = (t) => {
    kick(t, 1.1); noiseHit(t, 'highpass', 5000, 0.5, 0.35, 1.4);
    T.stinger.forEach((m, i) => { const o = C.createOscillator(), g = C.createGain(); o.type = 'sawtooth'; o.frequency.value = midiHz(m); o.detune.value = (i - 2) * 5;
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6); o.connect(g); g.connect(dry); g.connect(dl); o.start(t); o.stop(t + 1.7); });
  };
  const tick = (t, m) => { const o = C.createOscillator(), g = C.createGain(); o.type = 'square'; o.frequency.value = midiHz(m); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.16); };

  function applyCut(t) {
    const L = LAYERS[sec]; if (!L) return; const [a, b] = L.cut;
    lp.frequency.setTargetAtTime(a + (b - a) * Math.pow(speed, 1.3), t, 0.25);
  }

  function play(s, t) {
    const s16 = mod(s, 16), bar = Math.floor(s / 16);
    if (s16 === 0 && pending && s >= 0) { sec = pending; pending = null; applyCut(t); }
    if (finT > 0 && t >= finT) { stinger(finT); finT = -1; sec = 'outro'; applyCut(t); }
    const L = LAYERS[sec]; if (!L) return;
    const ch = mod(bar, 4), phrase = Math.floor(bar / 4);
    if (s16 === 0) { // new bar: retune the pad
      T.chords[ch].forEach((m, i) => padV[i].forEach((o) => o.frequency.setTargetAtTime(midiHz(m), t, 0.03)));
      padG._lvl = 0.05 * L.pad; padG.gain.setTargetAtTime(padG._lvl, t, 0.3);
    }
    // drums
    const fill = bar % 4 === 3 && s16 >= 12;
    if (L.drums === 'full') {
      if (s16 === 0 || s16 === 10) kick(t);
      if (s16 === 4 || s16 === 12) snare(t);
      else if (s16 === 7 || s16 === 15) snare(t, 0.22); // ghost notes
      if (fill && sec !== 'arena' && s16 !== 12) snare(t, 0.35 + (s16 - 12) * 0.15);
    } else if (L.drums === 'half') {
      if (s16 === 0) kick(t, 0.7); if (s16 === 8) snare(t, 0.6);
    }
    if (L.hats) {
      const h = L.hats === 16 || speed > 0.85 ? 1 : 2;
      if (s16 % h === 0) hat(t, (s16 % 4 === 2 ? 0.16 : 0.07) * (0.6 + 0.6 * speed) * (L.drums === 'half' ? 0.6 : 1));
    }
    // bass
    if (L.bass) for (const [st, len, semi] of T.bass) if (st === s16) bassNote(t, T.bassRoot[ch] + semi, len, L.bass, L.bass === 'sub' ? 0.7 : 1);
    // lead hook
    if (L.lead && (L.lead === 'all' || phrase % 2 === 1)) {
      const p = mod(s, 64);
      for (const [st, m, len] of T.hook) if (st === p) { lead(t, m, len, L.leadVol); if (L.octave) lead(t, m + 12, len, L.leadVol * 0.45); }
    }
  }

  function schedule(now, ahead = 0.3) { // 0.3 s ahead rides out a slow frame on a phone
    if (nextT < now - 0.1) { const skip = Math.ceil((now - nextT) / SD); step += skip; nextT += skip * SD; } // a hidden tab fell behind: keep the beat, skip the gap
    while (nextT < now + ahead) { play(step, nextT); step++; nextT += SD; }
  }

  const api = {
    get section() { return sec; },
    // Ask for a section. Repeating the same ask each frame is fine. arg: seconds to "GO" for 'count'.
    want(name, arg) {
      const now = clock();
      if (name === 'count') {
        const drop = now + arg;
        if (Math.abs(drop - dropT) < 0.25) return; // already counting down to this "GO" (the music may already be past it: it runs a little ahead)
        sec = 'count'; pending = 'race'; dropT = drop; finT = -1; applyCut(now);
        const before = Math.floor(arg / SD); step = -before; nextT = drop - before * SD; // bar 0 of the race lands on "GO"
        rG.gain.cancelScheduledValues(now); rG.gain.setValueAtTime(0, now); rG.gain.linearRampToValueAtTime(0.3, drop); rG.gain.setValueAtTime(0, drop);
        rF.frequency.cancelScheduledValues(now); rF.frequency.setValueAtTime(300, now); rF.frequency.exponentialRampToValueAtTime(7000, drop);
        for (let k = 1; k <= 3; k++) if (arg > k - 0.05) tick(drop - k, 81); // 3, 2, 1 ...
        return;
      }
      if (name === 'finish') { if (finT < 0 && sec !== 'outro') finT = nextT; return; }
      if (sec === 'count' && name !== 'race' && name !== 'final') { rG.gain.cancelScheduledValues(now); rG.gain.setTargetAtTime(0, now, 0.05); dropT = -1; sec = name; pending = null; applyCut(now); return; } // left before "GO"
      if (sec === 'count') return; // the drop takes us into the race
      if (name === sec || name === pending) return;
      if (sec === 'off') { sec = name; step = 0; nextT = now + 0.05; applyCut(now); return; }
      if (name === 'final') { sec = 'final'; pending = null; applyCut(now); return; } // the last 200 m start now, not at the next bar
      pending = name;
    },
    setSpeed(x) { const v = Math.max(0, Math.min(1, x || 0)); if (Math.abs(v - speed) > 0.02) { speed = v; applyCut(clock()); } },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); vol.gain.setTargetAtTime(volume * volume * 0.6, clock(), 0.1); },
    pump() { if (timer) schedule(C.currentTime); }, // called from the game loop too, in case timers run late
    start() { if (!timer) timer = setInterval(() => schedule(C.currentTime), 30); },
    stop() { clearInterval(timer); timer = null; },
    _at(t) { fake = t; schedule(t); } // offline rendering for checks: pretend the clock reads t
  };
  return api;
}
