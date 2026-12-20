// Post-race awards and night-league points. Pure data in, data out: used by the server (online) and the client (solo).
// A row is { id, name, time (null if not finished), falls, overtakes, maxAir, maxJump, airTime, scrapeT, human }.
export const LEAGUE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const leaguePoints = (place) => LEAGUE_POINTS[place] ?? 0; // place is 0-based

// Each award: the best finisher by a score, only if the score is worth mentioning. Returns [{ key, id, v }].
export function computeAwards(rows) {
  const done = rows.filter((r) => r.time !== null);
  const out = [];
  const best = (key, pool, score, min, dir = 1) => {
    let top = null;
    for (const r of pool) { const v = score(r); if (v * dir > min * dir && (!top || v * dir > top.v * dir)) top = { key, id: r.id, v }; }
    if (top) out.push(top);
  };
  best('jump', rows, (r) => r.maxJump || 0, 30);                           // ski map: longest jump in metres (only shows up when somebody flew at least 30 m)
  best('air', rows, (r) => r.maxAir, 0.8);                                // biggest jump, metres above the road
  best('overtakes', rows.filter((r) => r.human), (r) => r.overtakes, 2);   // most places gained (bots are not counted)
  const clean = done.filter((r) => r.falls === 0).sort((a, b) => a.scrapeT - b.scrapeT)[0];
  if (clean && done.length > 1) out.push({ key: 'clean', id: clean.id, v: clean.scrapeT });
  if (done.length > 1) {
    const sorted = done.slice().sort((a, b) => a.time - b.time);
    let gap = Infinity, win = null; // closest battle for any position
    for (let i = 1; i < sorted.length; i++) { const g = sorted[i].time - sorted[i - 1].time; if (g < gap) { gap = g; win = sorted[i - 1]; } }
    if (win && gap < 0.4) out.push({ key: 'photo', id: win.id, v: gap });
  }
  best('hang', rows, (r) => r.airTime, 1.5);                              // longest time off the ground
  return out;
}
