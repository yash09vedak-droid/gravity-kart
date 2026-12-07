// Game sounds made live with Web Audio (no audio files): start signals, crowd, bumper-car noises.
// The race's own wind and wheel sounds stay in game.js (AU.update); this file adds the rest.

export function createSfx(ctx, out, noise) {
  const C = ctx;
  const now = () => C.currentTime;
  const env = (g, t, level, attack, decay) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); };
  const osc = (type, f, t, dur, level, attack = 0.005, dest = out) => { const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); env(g, t, level, attack, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + attack + dur + 0.05); return o; };
  const burst = (t, type, f, q, level, dur, attack = 0.003) => {
    const s = C.createBufferSource(); s.buffer = noise; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain();
    env(g, t, level, attack, dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 1.5); s.stop(t + attack + dur + 0.05); return fl;
  };
  const loop = (type, f, q) => { const s = C.createBufferSource(); s.buffer = noise; s.loop = true; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out); s.start(); return { fl, g }; };

  // ---- crowd: a murmur bed you can raise, and cheers on top
  const crowd = [loop('bandpass', 520, 0.9), loop('bandpass', 1150, 1.4)];
  const crowdLfo = C.createOscillator(); crowdLfo.frequency.value = 0.37; const crowdLfoG = C.createGain(); crowdLfoG.gain.value = 0; crowdLfo.connect(crowdLfoG); crowdLfoG.connect(crowd[1].g.gain); crowdLfo.start();
  // ---- bumper car motor: an electric whine that follows your speed
  const motor = C.createOscillator(); motor.type = 'sawtooth'; motor.frequency.value = 60; const motF = C.createBiquadFilter(); motF.type = 'lowpass'; motF.frequency.value = 500; motF.Q.value = 2;
  const motG = C.createGain(); motG.gain.value = 0; motor.connect(motF); motF.connect(motG); motG.connect(out); motor.start();

  return {
    // Gravity Karts start lights: a short beep on 3, 2, 1
    beep() { const t = now(); osc('square', 660, t, 0.16, 0.12); },
    // ... and an air horn on GO: three detuned saws through a nasal filter
    horn() {
      const t = now(), fl = C.createBiquadFilter(), g = C.createGain(); fl.type = 'bandpass'; fl.frequency.value = 900; fl.Q.value = 1.1; fl.connect(g); g.connect(out);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.04); g.gain.setValueAtTime(0.5, t + 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
      for (const [f, d] of [[233, 0], [235, 9], [466, -6]]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.92, t); o.frequency.linearRampToValueAtTime(f, t + 0.06); o.detune.value = d; o.connect(fl); o.start(t); o.stop(t + 1.1); }
      this.cheer(0.5, 0.3);
    },
    // Bumpy Karts: the wrestling bell. n rings (3 to start a match, 1 between rounds)
    bell(n = 3) {
      for (let i = 0; i < n; i++) {
        const t = now() + i * 0.32, g = C.createGain(); g.connect(out);
        for (const [r, lv, d] of [[1, 0.32, 1.6], [2.76, 0.16, 0.9], [5.4, 0.1, 0.5], [8.93, 0.05, 0.3]]) osc('sine', 830 * r, t, d, lv * (n > 1 ? 0.9 : 1), 0.002, g); // a struck metal bell: inharmonic partials
        burst(t, 'highpass', 5000, 0.7, 0.15, 0.03); // the hammer
      }
    },
    // a cheer: the crowd swells and fades; size 0..1
    cheer(size = 1, delay = 0) {
      const t = now() + delay;
      for (const [f, q, lv] of [[700, 0.8, 0.22], [1500, 1.2, 0.14], [2800, 1.5, 0.07]]) {
        const fl = burst(t, 'bandpass', f, q, lv * size, 1.4 + size, 0.18);
        fl.frequency.setValueAtTime(f * 0.85, t); fl.frequency.linearRampToValueAtTime(f * 1.1, t + 0.5);
      }
      for (let i = 0; i < 4 * size; i++) { const w = t + 0.1 + Math.random() * 0.8, f = 1400 + Math.random() * 900; const o = osc('sine', f, w, 0.35, 0.025 * size, 0.04); o.frequency.linearRampToValueAtTime(f * 1.35, w + 0.25); } // whistles
    },
    // the crowd murmur under a match: level 0..1 (0 = off)
    crowd(level) {
      const t = now(); crowd[0].g.gain.setTargetAtTime(0.09 * level, t, 0.4); crowd[1].g.gain.setTargetAtTime(0.035 * level, t, 0.4); crowdLfoG.gain.setTargetAtTime(0.02 * level, t, 0.4);
      if (!level) motG.gain.setTargetAtTime(0, t, 0.1);
    },
    // a bumper hit: rubbery thud plus a little boing; mag 0..1, near = your car is in it
    bump(mag, near) {
      const t = now(), lv = (near ? 1 : 0.35) * (0.3 + 0.7 * mag);
      burst(t, 'lowpass', 420, 1, 0.5 * lv, 0.18);
      const o = osc('sine', 150 + 60 * mag, t, 0.22, 0.4 * lv); o.frequency.exponentialRampToValueAtTime(70, t + 0.2);
      if (mag > 0.35) { const b = osc('triangle', 300, t + 0.01, 0.25, 0.08 * lv); b.frequency.setValueAtTime(300, t + 0.01); b.frequency.exponentialRampToValueAtTime(520, t + 0.08); b.frequency.exponentialRampToValueAtTime(260, t + 0.25); }
      if (near && mag > 0.6) burst(t, 'highpass', 3500, 0.8, 0.12, 0.12); // sparks off the pole
    },
    // a dash: a quick whoosh
    dash() { const t = now(), fl = burst(t, 'bandpass', 600, 1.2, 0.22, 0.35, 0.05); fl.frequency.setValueAtTime(500, t); fl.frequency.exponentialRampToValueAtTime(2600, t + 0.3); },
    // knocked off the ring: a falling whistle, then a distant splash; mine = it was you
    fall(mine) {
      const t = now(), o = osc('sine', 1400, t, 0.9, mine ? 0.09 : 0.04, 0.02); o.frequency.exponentialRampToValueAtTime(260, t + 0.9);
      burst(t + 0.95, 'lowpass', 900, 0.7, mine ? 0.35 : 0.15, 0.5);
    },
    // your bumper car's motor: speed 0..1, on = driving in the arena
    motor(speed, on) { const t = now(); motor.frequency.setTargetAtTime(55 + speed * 90, t, 0.08); motF.frequency.setTargetAtTime(380 + speed * 900, t, 0.1); motG.gain.setTargetAtTime(on ? 0.025 + speed * 0.05 : 0, t, 0.1); }
  };
}
