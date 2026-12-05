// Oil mode. Each racer has a few oil pouches; dropping one leaves a slick behind the kart.
// A kart that rolls over a slick loses most of its grip for a moment, so on a bend it slides out wide
// (core.js does the sliding; this file only decides who is on oil).
export { OIL_GRIP } from './core.js';
export const OIL_LIFE = 30;      // seconds a slick stays on the road
export const OIL_TIME = 0.9;     // seconds of almost no grip after touching a slick
const OIL_S = 1.8, OIL_D = 1.4;  // size of a slick (half-length, half-width), m
const BOT_GAP = 14;              // a bot drops oil when someone is this close behind

const alive = (k) => !k.finished && !(k.fallen > 0) && !(k.ghost > 0);

export function startOil(race, pouches) {
  race.slicks = []; race.nextSlick = 0; race.held = new Map();
  for (const k of race.karts) { k.oils = pouches; k.oil = 0; }
}

// One tick. Returns events: { type: 'drop' | 'oiled', ... }.
export function stepOil(race, tr, dt, inputs) {
  const events = [], K = race.karts;
  for (const k of K) {
    let want = false;
    if (k.isBot) {
      if (k.oils > 0 && race.time > 4 && alive(k) && k.rng() < dt * 0.35)
        want = K.some((q) => q !== k && alive(q) && k.s - q.s > 3 && k.s - q.s < BOT_GAP && Math.abs(q.d - k.d) < 2.5);
    } else {
      const pressed = !!inputs?.get(k.id)?.throw;
      want = pressed && !race.held.get(k.id); race.held.set(k.id, pressed);
    }
    if (want && k.oils > 0 && alive(k) && race.time > 0) {
      k.oils--;
      race.slicks.push({ id: ++race.nextSlick, owner: k.id, s: k.s - 2.2, d: k.d, age: 0 });
      events.push({ type: 'drop', id: k.id });
    }
  }
  for (const sl of race.slicks) sl.age += dt;
  race.slicks = race.slicks.filter((sl) => sl.age < OIL_LIFE);
  for (const k of K) {
    if (!alive(k) || k.h > 0.05) continue; // flying over it is safe
    for (const sl of race.slicks) {
      if (sl.owner === k.id && sl.age < 1.5) continue; // just dropped it
      if (Math.abs(k.s - sl.s) < OIL_S && Math.abs(k.d - sl.d) < OIL_D) {
        if (!(k.oil > 0.1)) { k.psi += (k.d >= sl.d ? 1 : -1) * 0.06; events.push({ type: 'oiled', id: k.id, by: sl.owner }); } // one wheel hits it first: a small twitch
        k.oil = OIL_TIME; break;
      }
    }
  }
  return events;
}
