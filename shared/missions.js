// v1.49: missions. Pure data and logic, no screen and no storage (a test greps shared/ for rendering code).
// A mission is checked against a "race summary" (what happened in one race) and the player's running totals.
//   race: { ...conditions }   every condition must hold in ONE race (a number means "at least", [a, b] means "between a and b")
//   total: { key: n }         a running total reached n (shown as progress)
// Special race conditions: win (1st place against at least 3 rivals), minRivals, minLength, minKm, track (list of track ids), soloOnly,
// wasLast (was last at some point after 20% of the race), hunted (a rival bot was hunting you).

export const TIERS = [
  { tier: 1, title: 'Rookie' }, { tier: 2, title: 'Racer' }, { tier: 3, title: 'Pro' }, { tier: 4, title: 'Legend' },
];
export const TIER_OPEN_AFTER = 4;   // missions to finish in a tier before the next tier opens
export const WIN_MIN_RIVALS = 3;    // a "win" or a place bonus needs at least this many other racers (bots or friends)

export const MISSIONS = [
  { id: 'first-run', tier: 1, name: 'First Run', text: 'Finish any race', reward: 25, race: {} },
  { id: 'podium', tier: 1, name: 'Podium', text: 'Finish in the top 3 with at least 3 rivals', reward: 40, race: { place: [1, 3], minRivals: 3 } },
  { id: 'big-air', tier: 1, name: 'Big Air', text: 'Get 2 m of air off a jump', reward: 40, race: { maxAir: 2 } },
  { id: 'tuck', tier: 1, name: 'Tuck and Roll', text: 'Finish having tucked for half the race', reward: 40, race: { tuckShare: 0.5 } },
  { id: 'draft', tier: 1, name: 'In the Draft', text: 'Spend 10 seconds in a slipstream', reward: 50, race: { draftT: 10 } },

  { id: 'first-win', tier: 2, name: 'First Win', text: 'Win a race with at least 3 rivals', reward: 100, race: { win: true } },
  { id: 'clean', tier: 2, name: 'Clean Sheet', text: 'Finish with no falls and under 2 s of wall scrape', reward: 80, race: { falls: [0, 0], scrapeT: [0, 2] } },
  { id: 'overtaker', tier: 2, name: 'Overtaker', text: 'Make 5 overtakes in one race', reward: 90, race: { overtakes: 5 } },
  { id: 'ton-up', tier: 2, name: 'Ton Up', text: 'Reach 100 km/h', reward: 75, race: { maxKmh: 100 } },
  { id: 'tourist', tier: 2, name: 'Tourist', text: 'Finish a race on 7 different tracks', reward: 120, total: { tracksDone: 7 } },

  { id: 'razor', tier: 3, name: "Razor's Edge", text: 'Win on Razor with no falls', reward: 200, race: { win: true, track: [2], falls: [0, 0] } },
  { id: 'wall-rider', tier: 3, name: 'Wall Rider', text: 'Ride a bobsleigh wall for 5 s without flying off (Launch Pad or Skyfall)', reward: 150, race: { track: [5, 6], wallRideT: 5, offs: [0, 0] } },
  { id: 'photo', tier: 3, name: 'Photo Finish', text: 'Win by less than 0.2 s', reward: 200, race: { win: true, winGap: [0, 0.2] } },
  { id: 'last-first', tier: 3, name: 'Last to First', text: 'Be last after the first fifth of the race, then win', reward: 250, race: { win: true, wasLast: true } },
  { id: 'long-haul', tier: 3, name: 'Long Hauler', text: 'Finish a race of 4 km or more', reward: 200, race: { minKm: 4 } },

  { id: 'full-field', tier: 4, name: 'Full Field', text: 'Win against 7 rivals on Switchback Ridge or Grand Descent', reward: 400, race: { win: true, minRivals: 7, track: [7, 8] } },
  { id: 'skyfall', tier: 4, name: 'Untouchable', text: 'Win on Skyfall with no falls and no hard wall hits', reward: 400, race: { win: true, track: [6], falls: [0, 0], hardWalls: [0, 0] } },
  { id: 'grudge', tier: 4, name: 'Grudge Match', text: 'Solo: win while a rival bot is hunting you', reward: 300, race: { win: true, hunted: true, soloOnly: true } },
  { id: 'marathon', tier: 4, name: 'Marathon', text: 'Race 100 km in total', reward: 500, total: { km: 100 } },
  { id: 'all-rounder', tier: 4, name: 'All-Rounder', text: 'Win on 7 different tracks', reward: 500, total: { tracksWon: 7 } },
];
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const TRACK_TOTAL = 7;

// ---------- tiers ----------
export const inTier = (tier) => MISSIONS.filter((m) => m.tier === tier);
export const tierDone = (done, tier) => inTier(tier).filter((m) => done[m.id]).length;
export const tierOpen = (done, tier) => tier <= 1 || tierDone(done, tier - 1) >= TIER_OPEN_AFTER;
// the title of the highest tier with every mission done (null if none)
export function titleFor(done) {
  let t = null;
  for (const { tier, title } of TIERS) if (tierDone(done, tier) === inTier(tier).length) t = title; else break;
  return t;
}

// ---------- one race ----------
const inRange = (v, spec) => (Array.isArray(spec) ? v >= spec[0] && v <= spec[1] : v >= spec);
// summary: { finished, place (1 = first), rivals, falls, offs, overtakes, maxKmh, maxAir, scrapeT, hardWalls, tuckShare, draftT,
//            wallRideT, winGap (seconds to 2nd place, only when you won), wasLast, hunted, track, length, online }
export function raceConditionsMet(c, s) {
  if (!s.finished) return false;
  const win = s.place === 1 && s.rivals >= WIN_MIN_RIVALS;
  for (const [key, spec] of Object.entries(c)) {
    switch (key) {
      case 'win': if (spec && !win) return false; break;
      case 'minRivals': if (s.rivals < spec) return false; break;
      case 'minLength': if ((s.length || 1) < spec) return false; break;
      case 'minKm': if ((s.km || 0) < spec) return false; break; // v1.50: the maps are fixed lengths now, so long races are asked for in kilometres
      case 'track': if (!spec.includes(s.track)) return false; break;
      case 'soloOnly': if (spec && s.online) return false; break;
      case 'wasLast': if (spec && !s.wasLast) return false; break;
      case 'hunted': if (spec && !s.hunted) return false; break;
      default: { const v = s[key]; if (typeof v !== 'number' || !Number.isFinite(v) || !inRange(v, spec)) return false; }
    }
  }
  return true;
}
// Missions finished by this race, in order. totals must already include this race. A finished mission can open the next tier,
// so keep going until nothing new completes (never more than every mission once).
export function checkMissions(summary, done, totals) {
  const now = { ...done }, got = [];
  for (let again = true; again;) {
    again = false;
    for (const m of MISSIONS) {
      if (now[m.id] || !tierOpen(now, m.tier)) continue;
      const ok = m.total ? Object.entries(m.total).every(([k, n]) => (Array.isArray(totals[k]) ? totals[k].length : totals[k] || 0) >= n) : raceConditionsMet(m.race, summary);
      if (ok) { now[m.id] = 1; got.push(m.id); again = true; }
    }
  }
  return got;
}
// progress shown on the Missions screen: [have, need] for a total mission, else null
export function missionProgress(m, totals) {
  if (!m.total) return null;
  const [k, n] = Object.entries(m.total)[0];
  const have = Array.isArray(totals[k]) ? totals[k].length : totals[k] || 0;
  return [Math.min(n, Math.round(have * 10) / 10), n];
}

// ---------- the watcher (read only: it looks at a kart every step and never changes anything) ----------
// Works for solo and online: online the kart is the predicted copy, so the fields it relies on are the ones the client already draws (v, h, wall, tuck, wallHit, out).
export function watchRun(me, race) {
  return { me, race, t: 0, maxKmh: 0, maxAir: 0, airT: 0, scrapeT: 0, hardWalls: 0, wallHigh: false, tuckT: 0, groundT: 0, draftT: 0, wallRideT: 0,
    offs: 0, wasOut: false, wasLast: false, hunted: false, sample: 0, fin: 1 };
}
// dt seconds since the last call; draftFn(race, kart) from core (passed in so this file has no imports); fin is the finish distance
export function tickRun(w, dt, draftFn, fin) {
  const k = w.me; if (!k || !(dt > 0)) return;
  w.t += dt; w.fin = fin || w.fin;
  const kmh = Math.abs(k.v) * 3.6; if (kmh > w.maxKmh) w.maxKmh = kmh;
  const h = k.h || 0; if (h > w.maxAir) w.maxAir = h;
  const air = h > 0.05 && !k.wall;
  if (air) w.airT += dt; else { w.groundT += dt; if (k.tuck) w.tuckT += dt; }
  if (k.wall) w.wallRideT += dt;
  if (k.wallHit > 0.3) w.scrapeT += dt;
  if (k.wallHit > 12) { if (!w.wallHigh) { w.hardWalls++; w.wallHigh = true; } } else if (k.wallHit < 6) w.wallHigh = false; // one hard hit counts once
  const out = !!k.out; if (out && !w.wasOut) w.offs++; w.wasOut = out;
  w.sample += dt;
  if (w.sample >= 0.1) { // ten looks a second is plenty for the slower stats
    const step = w.sample; w.sample = 0;
    if (draftFn && w.race) { const d = draftFn(w.race, k); if (d && d.inZone) w.draftT += step; }
    if (k.s > w.fin * 0.2 && w.race && !k.finished && w.race.karts.length > 1 && w.race.karts.every((q) => q === k || q.s > k.s)) w.wasLast = true;
  }
}
// info: what only the race result knows { finished, place, rivals, falls, overtakes, time, winGap, track, length, online, hunted }.
// override: values to prefer over the watcher's own (online the server's numbers for air, scrape, falls and overtakes are the true ones).
export function summarize(w, info, override = {}) {
  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    finished: !!info.finished, km: info.km || 0, place: info.place, rivals: info.rivals, falls: info.falls | 0, offs: w.offs, overtakes: info.overtakes | 0,
    maxKmh: r2(w.maxKmh), maxAir: r2(w.maxAir), scrapeT: r2(w.scrapeT), hardWalls: w.hardWalls,
    tuckShare: w.groundT > 0 ? r2(w.tuckT / w.groundT) : 0, draftT: r2(w.draftT), wallRideT: r2(w.wallRideT),
    winGap: info.winGap ?? Infinity, wasLast: w.wasLast, hunted: !!(info.hunted || w.hunted), time: info.time ?? null,
    track: info.track, length: info.length || 1, online: !!info.online, ...override,
  };
}
