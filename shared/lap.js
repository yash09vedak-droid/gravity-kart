// Dunk Dash lap (v1.55): the courses run back to back as ONE timed run for each runner. For now: course 1 (the bridge,
// shared/bridge.js) then course 2 (Wrecking Run, shared/wrecking.js). Between them is a corner platform: a checkpoint, so a
// fall on course 2 restarts course 2. Each course keeps its own rules, attackers and time limit; the lap adds up the split
// times and the points. Pure simulation, seeded, no drawing.
// The object returned looks like a course match to the page (cfg, runner, cannons, balls, attackers, wballs, kind come
// from the course being played), but rounds, players, scores and the champion belong to the lap.
import { makeRng } from './core.js';
import { createBridge, stepBridge, startRound as startBridgeRound } from './bridge.js';
import { createWrecking, stepWrecking, startRound as startWreckRound } from './wrecking.js';

export const LAP = { COURSES: ['bridge', 'wreck'], END: 3, PTS_FINISH: 10, GO_IN: 1.2 };
const NAMES = { bridge: 'Bridge', wreck: 'Wrecking Run' };
const PASS_ON = new Set(['roundEnd', 'round', 'done']); // the lap decides these

function course(L, i) { // a fresh course match with this round's runner and everyone else attacking
  const kind = LAP.COURSES[i], opts = { length: 'short', difficulty: L.difficulty };
  const players = L.seats.map((isBot) => ({ isBot })), seed = (L.rng() * 1e9) | 0;
  const C = kind === 'bridge' ? createBridge({ players, seed, options: opts }) : createWrecking({ players, seed, options: opts });
  const rid = L.order[L.round - 1];
  C.order = [rid, ...C.order.filter((id) => id !== rid)]; C.round = 0; (kind === 'bridge' ? startBridgeRound : startWreckRound)(C);
  if (i > 0) { C.phase = 'count'; C.t = -LAP.GO_IN; } // after the corner: a quick GO, no long intro
  return C;
}

export function createLap({ players = [{ isBot: false }, { isBot: true }, { isBot: true }], seed = 1, options = {} } = {}) {
  const rng = makeRng(seed);
  const P = players.map((p, i) => ({ id: i, isBot: !!p.isBot, score: 0, hits: 0, kos: 0, run: null }));
  const order = P.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const L = { lap: true, rng, seats: P.map((p) => p.isBot), difficulty: options.difficulty || 'normal', players: P, order, round: 0, rounds: P.length,
    stage: 0, cur: null, splits: [], champion: null, lapPhase: null, endAt: 0, tick: 0 };
  // the page reads the course being played through these
  for (const k of ['cfg', 'runner', 'cannons', 'balls', 'attackers', 'wballs', 'kind', 't', 'cross']) Object.defineProperty(L, k, { get() { return L.cur[k]; }, enumerable: true });
  Object.defineProperty(L, 'phase', { get() { return L.lapPhase || L.cur.phase; }, enumerable: true });
  startLapRound(L); return L;
}
export const courseName = (L) => NAMES[LAP.COURSES[L.stage]];
export const lapTime = (L) => L.splits.reduce((a, s) => a + s.time, 0) + (L.lapPhase ? 0 : Math.max(0, L.cur.t));

function startLapRound(L) { L.round++; L.stage = 0; L.splits = []; L.lapPhase = null; L.cur = course(L, 0); }

// the attackers keep what they scored on each course; the runner is scored on the whole lap at the end
function bank(L) {
  const C = L.cur, rid = C.runner.id;
  for (const p of C.players) { if (p.id === rid) continue; const q = L.players[p.id]; q.score += p.score; q.hits += p.hits; q.kos += p.kos; }
}

export function stepLap(L, dt, inputs = new Map()) {
  L.tick++; const ev = [];
  if (L.lapPhase === 'done') return ev;
  if (L.lapPhase === 'end') {
    L.cur.t += dt; // keep the splash going behind the result
    if (L.cur.t >= L.endAt) {
      if (L.round >= L.rounds) { L.lapPhase = 'done'; const top = Math.max(...L.players.map((p) => p.score)); L.champion = L.players.find((p) => p.score === top).id; ev.push({ type: 'done', champion: L.champion }); }
      else { startLapRound(L); ev.push({ type: 'round', round: L.round, runner: L.cur.runner.id }); }
    }
    return ev;
  }
  const C = L.cur, step = C.kind === 'wreck' ? stepWrecking : stepBridge;
  for (const e of step(C, dt, inputs)) if (!PASS_ON.has(e.type)) ev.push(e);
  if (C.phase !== 'end' && C.phase !== 'done') return ev;
  // this course is over: on to the next, or the end of the run
  const r = C.runner, finished = r.done;
  L.splits.push({ course: LAP.COURSES[L.stage], time: finished ? r.finishT : C.cfg.TIME, finished, best: Math.min(1, r.best / C.cfg.L) });
  bank(L);
  if (finished && L.stage + 1 < LAP.COURSES.length) {
    L.stage++; L.cur = course(L, L.stage);
    ev.push({ type: 'stage', stage: L.stage, name: courseName(L), split: L.splits.at(-1).time, total: lapTime(L) });
    return ev;
  }
  endLapRound(L, ev);
  return ev;
}
function endLapRound(L, ev) {
  const rid = L.order[L.round - 1], p = L.players[rid], n = LAP.COURSES.length, all = L.splits.length === n && L.splits.every((s) => s.finished);
  const total = L.splits.reduce((a, s) => a + s.time, 0), limit = lapLimit(L);
  const progress = (L.splits.filter((s) => s.finished).length + (all ? 0 : L.splits.at(-1).best)) / n; // courses done, plus how far into the last one
  const pts = all ? LAP.PTS_FINISH + Math.max(0, Math.floor((limit - total) / 2)) : Math.floor(progress * 10);
  p.score += pts; p.run = { pts, finished: all, time: total, splits: L.splits.map((s) => s.time), best: progress, falls: 0, hits: 0 };
  L.lapPhase = 'end'; L.endAt = L.cur.t + LAP.END;
  ev.push({ type: 'roundEnd', runner: rid, pts, finished: all, total, splits: L.splits.map((s) => s.time) });
}
// the sum of the courses' time limits (bridge 45 s + Wrecking Run 60 s)
export function lapLimit() { return 45 + 60; }
