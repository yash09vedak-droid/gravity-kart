// Bridge Basket Blast sound: procedural Web Audio, no files.
// Menu and final results get a short bouncy loop (112 BPM, original tune). During rounds: game sounds only.
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

import { createIdleFade } from './idle-fade.js';

export function createBridgeAudio({ music = 60, sfx = 100 } = {}) {
  let idle = null, C = null, out = null, mus = null, fx = null, noise = null, timer = null, step = 0, nextT = 0, playing = false;
  const vol = { music, sfx };
  function init() {
    if (C) return true;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return false;
    C = new AC(); out = C.createDynamicsCompressor(); out.threshold.value = -10; out.ratio.value = 4; out.connect(C.destination);
    idle = createIdleFade(C); idle.node.connect(out); // v1.61: menu music fades after 3 minutes with no input
    mus = C.createGain(); mus.gain.value = 0; mus.connect(idle.node);
    fx = C.createGain(); fx.gain.value = 0.8 * vol.sfx / 100; fx.connect(out);
    noise = C.createBuffer(1, C.sampleRate, C.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  // must be called from a tap or click (browsers only start audio from a gesture)
  let muted = false;
  const unlock = () => { if (init() && !muted && C.state === 'suspended') C.resume(); };

  // ---------- small building blocks ----------
  function tone(t, f0, f1, dur, type, level, dest = fx, attack = 0.005) {
    const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
  }
  function hiss(t, type, f, q, level, dur, dest = fx, attack = 0.003, f1 = f) {
    const s = C.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.7 + Math.random() * 0.6;
    const fl = C.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f1 !== f) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  // ---------- game sounds ----------
  // near (0..1): how close to the camera, so far-away cannons are quieter
  const SFX = {
    fire(t, near = 1) { const l = 0.25 + 0.75 * near; tone(t, 120, 38, 0.32, 'sine', 0.9 * l); hiss(t, 'lowpass', 900, 0.7, 0.5 * l, 0.25, fx, 0.002, 200); tone(t, 420, 160, 0.08, 'triangle', 0.25 * l); },
    bounce(t, near = 1, mat = false) { const l = 0.2 + 0.8 * near; if (mat) { tone(t, 90, 55, 0.25, 'sine', 0.5 * l); return; } tone(t, 210, 120, 0.12, 'sine', 0.75 * l); hiss(t, 'bandpass', 1800, 3, 0.25 * l, 0.05); },
    hit(t) { tone(t, 160, 60, 0.22, 'sine', 1); hiss(t, 'lowpass', 1400, 0.8, 0.7, 0.18); tone(t + 0.01, 300, 140, 0.1, 'square', 0.12); },
    boing(t) { const o = tone(t, 180, 180, 0.7, 'sine', 0.8); o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(320, t + 0.12); o.frequency.linearRampToValueAtTime(170, t + 0.3); o.frequency.linearRampToValueAtTime(240, t + 0.45); o.frequency.linearRampToValueAtTime(150, t + 0.7); },
    ooh(t) { for (const [f, d] of [[520, 0], [780, 0.03], [360, 0.05]]) hiss(t + d, 'bandpass', f, 6, 0.55, 1.1, fx, 0.25, f * 0.8); },
    cheer(t) { hiss(t, 'bandpass', 1500, 0.8, 0.5, 1.8, fx, 0.15); for (let i = 0; i < 10; i++) hiss(t + Math.random() * 1.2, 'bandpass', 2500 + Math.random() * 2000, 8, 0.12, 0.12); },
    whistle(t) { const o = tone(t, 2300, 2300, 0.55, 'sine', 0.35, fx, 0.01); const lfo = C.createOscillator(), lg = C.createGain(); lfo.frequency.value = 32; lg.gain.value = 140; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 0.6); },
    beep(t) { tone(t, 880, 880, 0.14, 'square', 0.18); },
    horn(t) { for (const m of [58, 62, 65]) for (const det of [-6, 6]) { const o = tone(t, midiHz(m), midiHz(m), 1.1, 'sawtooth', 0.09, fx, 0.03); o.detune.value = det; } },
    jump(t) { tone(t, 300, 620, 0.12, 'triangle', 0.22); },
    hop(t, near = 1) { hiss(t, 'bandpass', 600, 1.5, 0.25 * near, 0.4, fx, 0.05, 1500); },
    click(t) { tone(t, 1200, 900, 0.04, 'square', 0.08); },
    twang(t, near = 1) { const l = 0.3 + 0.7 * near; const o = tone(t, 200, 95, 0.35, 'triangle', 0.7 * l); tone(t, 400, 190, 0.18, 'sawtooth', 0.12 * l); hiss(t, 'bandpass', 1200, 2, 0.25 * l, 0.12); },
    pop(t, near = 1) { const l = 0.3 + 0.7 * near; hiss(t, 'highpass', 2500, 0.7, 0.6 * l, 0.09, fx, 0.001); tone(t, 260, 80, 0.12, 'sine', 0.5 * l); hiss(t + 0.03, 'bandpass', 900, 1.2, 0.35 * l, 0.35, fx, 0.01, 400); },
    plop(t, near = 1) { const l = 0.25 + 0.75 * near; const o = tone(t, 500, 900, 0.12, 'sine', 0.4 * l); hiss(t, 'lowpass', 1400, 0.8, 0.3 * l, 0.25); },
    whoosh(t, near = 1) { hiss(t, 'bandpass', 500, 1.5, 0.4 * near, 0.35, fx, 0.04, 2200); },
    slide(t, near = 1) { hiss(t, 'lowpass', 900, 0.7, 0.35 * near, 0.5, fx, 0.01, 300); tone(t, 90, 60, 0.2, 'sine', 0.3 * near); },
    splash(t) { hiss(t, 'lowpass', 2500, 0.6, 0.9, 1.0, fx, 0.01, 500); hiss(t, 'bandpass', 4000, 1, 0.35, 0.6, fx, 0.02); tone(t, 120, 50, 0.3, 'sine', 0.6); for (let i = 0; i < 8; i++) tone(t + 0.15 + Math.random() * 0.6, 700 + Math.random() * 900, 1400, 0.06, 'sine', 0.08); },
  };
  let str = null; // the band creak while pulling
  function stretch(on) {
    if (!C || vol.sfx <= 0) return;
    if (on && !str) {
      const t = C.currentTime, o = C.createOscillator(), g = C.createGain(), lfo = C.createOscillator(), lg = C.createGain(), f = C.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(150, t + 1.0);
      lfo.frequency.value = 23; lg.gain.value = 12; lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'bandpass'; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(1400, t + 1.0); f.Q.value = 3;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.08);
      o.connect(f); f.connect(g); g.connect(fx); o.start(t); lfo.start(t); str = { o, lfo, g };
    } else if (!on && str) { const t = C.currentTime; str.g.gain.setTargetAtTime(0, t, 0.03); str.o.stop(t + 0.2); str.lfo.stop(t + 0.2); str = null; }
  }
  function sfxPlay(name, ...a) { if (!C || vol.sfx <= 0) return; try { SFX[name]?.(C.currentTime + 0.005, ...a); } catch (e) {} }

  // ---------- menu music: 8-bar loop ----------
  // C major, I - vi - IV - V with a bouncy octave bass, clap backbeat and a call-and-answer lead (square call, triangle answer)
  const BPM = 112, SD = 60 / BPM / 4;
  const CH = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], ROOT = [36, 33, 29, 31];
  const CALL = [[0, 72, 2], [2, 76, 2], [4, 79, 3], [8, 76, 1], [10, 79, 2], [12, 81, 4]];
  const ANSWER = [[0, 84, 1], [2, 83, 1], [4, 81, 2], [7, 79, 1], [8, 76, 2], [11, 74, 1], [12, 72, 4]];
  function kick(t) { tone(t, 140, 45, 0.25, 'sine', 0.9, mus); }
  function clap(t) { hiss(t, 'bandpass', 1300, 1.2, 0.45, 0.14, mus); hiss(t + 0.012, 'bandpass', 1300, 1.2, 0.3, 0.12, mus); }
  function hat(t, open) { hiss(t, 'highpass', 8000, 0.7, open ? 0.12 : 0.07, open ? 0.12 : 0.04, mus); }
  function note(t, m, len, type, level) { tone(t, midiHz(m), midiHz(m), len, type, level, mus, 0.008); }
  function schedule(t, i) {
    const bar = Math.floor(i / 16) % 8, s = i % 16, c = bar % 4;
    if (s % 8 === 0 || s === 10) kick(t);
    if (s === 4 || s === 12) clap(t);
    if (s % 2 === 0) hat(t, s % 4 === 2);
    if (s % 4 === 0 || s === 6 || s === 14) note(t, ROOT[c] + (s % 8 === 0 ? 0 : 12), SD * 1.8, 'triangle', 0.5);
    if (s === 0 || s === 8) for (const m of CH[c]) note(t, m, SD * 7, 'sawtooth', 0.035);
    const phrase = bar % 2 ? ANSWER : CALL, type = bar % 2 ? 'triangle' : 'square', lvl = bar % 2 ? 0.2 : 0.07;
    if (bar < 6 || bar === 7) for (const [st, m, l] of phrase) if (st === s) note(t, m, SD * l * 0.9, type, lvl);
  }
  function tick() {
    while (nextT < C.currentTime + 0.15) { schedule(nextT, step); step++; nextT += SD; }
  }
  function musicOn(on) {
    if (!C) return;
    if (on && !playing) { playing = true; idle?.wake(); clearInterval(timer); step = 0; nextT = C.currentTime + 0.08; tick(); timer = setInterval(tick, 40); mus.gain.setTargetAtTime(0.55 * vol.music / 100, C.currentTime, 0.2); }
    if (!on && playing) { playing = false; mus.gain.setTargetAtTime(0, C.currentTime, 0.12); const tm = timer; setTimeout(() => { if (!playing) clearInterval(tm); }, 500); }
  }
  // v1.54: silence everything (during a CrazyGames ad, or when CrazyGames says mute)
  const setMuted = (on) => { muted = !!on; if (!C) return; if (on && C.state === 'running') C.suspend(); else if (!on && C.state === 'suspended') C.resume(); };
  return { unlock, sfx: sfxPlay, music: musicOn, stretch, setMuted, get ready() { return !!C; } };
}
