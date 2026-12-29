import * as THREE from 'three';
import { TRACKS, defFor, lengthsOf, SKI } from './tracks.js';

export const G = 9.81;
export const HALF_W = 4.2;
export const LANE_W = 2.4;     // width of one lane in lanes mode (the road widens to fit every racer)
export const NARROW_W = 2.5;  // half-width of a narrow road (5 m wide: two karts side by side)
export const DS = 1;
export const FINISH_PAD = 45;
export const ROLL = 0.008;
export const STEER_OVER = 1.08;
export const STEER_MAX = 1.8;   // steering past 1 forces the kart into a drift (players: full steering + brake)
export const TIP_G = 1.35;      // lateral g (plus banking) the rider can hold before tipping
export const FALL_TIME = 1.6, GHOST_TIME = 5;
export const BOOST_TIME = 1.4, BOOST_ACCEL = 5; // a short push: about +7 m/s on top of what gravity gives
export const DAZE_TIME = 2.5; // seconds of wobbly steering after a water balloon hit
export const WALL_TOP = 0.55;  // barrier height: a kart flying higher than this goes over the wall, not into it
export const OFF_TIME = 2.6;   // seconds lost when a kart lands outside the road and is put back on it
// v1.48: along each jump's landing stretch the barrier is taller, so a kart that is nudged off line before a jump and lands wide meets a wall
// instead of flying over it (a kart 0.05 rad off line at 140 km/h drifts about 4 m sideways in the air). Eases in and out over 8 m. Not on launch maps.
export const JUMP_WALL = 2.4, JUMP_WALL_FROM = 10, JUMP_WALL_LEN = 130;
const ss3 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function wallTopAt(tr, s) {
  let top = WALL_TOP;
  if (LEGACY.soft148 && tr.jumps && !tr.launch && !tr.snow) for (const j of tr.jumps) { // (the ski map keeps its low brick wall everywhere)
    const a = j - JUMP_WALL_FROM, b = j + JUMP_WALL_LEN; if (s < a - 8 || s > b + 8) continue;
    top = Math.max(top, WALL_TOP + (JUMP_WALL - WALL_TOP) * ss3(a - 8, a, s) * (1 - ss3(b, b + 8, s)));
  }
  return top;
}
export const AIR_H = 0.05;     // metres above the road at which a kart counts as airborne (no grip, no brake)
export const OIL_GRIP = 0.15;   // fraction of grip left while a kart is on an oil slick (oil mode)
export const LAND_HARD = 3;    // m/s of downward impact on landing before it costs speed
// v1.66: pitch in the air. On the road the kart lies along the road. At take-off it keeps part of the crest's nose-down spin (PITCH_INHERIT),
// then the rider's weight tips it: tucked (weight forward) the nose drops, upright (weight back) the nose rises, PITCH_ACC rad/s^2 either way.
// Landing more than LAND_TOL off parallel to the road costs speed, growing with the angle (nose-down digs in a little worse), up to half.
export const PITCH_ACC = 0.7, PITCH_INHERIT = 0.3, LAND_TOL = 0.09, LAND_LOSS_MAX = 0.5;
// v1.67.4 (Yash): sitting up is stronger than tucking. Upright, the rider's weight sits at the back (PITCH_BACK) and the rider's body, high above
// the low sleek kart, catches the wind (PITCH_DRAG * v^2): both lift the nose, the drag more the faster you go (capped at PITCH_UP_MAX).
// Tucked, the weight moves forward: nose down at PITCH_ACC. And the posture you leave the ramp in sets the first spin: sitting up as the
// kart leaves the lip kicks the nose up (TAKEOFF_UP rad/s at 90 km/h and above; 0.3 + 0.0008 v^2 = 0.8 rad/s^2 at 90 km/h), tucked tips it down a little (TAKEOFF_TUCK).
export const PITCH_BACK = 0.3, PITCH_DRAG = 0.0008, PITCH_UP_MAX = 1.6, TAKEOFF_UP = 0.35, TAKEOFF_TUCK = 0.1;
export const pitchAcc = (tuck, v) => (tuck ? -PITCH_ACC : Math.min(PITCH_UP_MAX, PITCH_BACK + PITCH_DRAG * v * v));
export function landingLoss(mis) { const m = Math.abs(mis) - LAND_TOL; return m <= 0 ? 0 : Math.min(LAND_LOSS_MAX, LAND_LOSS_MAX * Math.pow(m / 0.5, 1.2) * (mis < 0 ? 1.15 : 1)); }    // m/s of downward impact on landing before it costs speed
export const TUNE_DEFAULT = { slope: 1.3, grip: 1.0, drag: 1.0, brake: 1.0, bots: 5, skill: 0.92, rub: 0.4, tyre: 1, skiSteer: 1 };
// v1.68.1: bot level 1-10 (1 = a beginner, 7 = the old default, 10 = as quick as the bots go). Winner's time on Hillside, 8 bots: about 81 s at level 1, 64 s at 7, 62 s at 10.
export const BOT_LEVELS = [0.40, 0.50, 0.60, 0.70, 0.79, 0.86, 0.92, 0.97, 1.02, 1.10];
export const levelToSkill = (n) => BOT_LEVELS[Math.max(1, Math.min(10, Math.round(+n) || 7)) - 1];
export const skillToLevel = (sk) => BOT_LEVELS.reduce((best, v, i) => (Math.abs(v - sk) < Math.abs(BOT_LEVELS[best] - sk) ? i : best), 0) + 1;
// v1.68.1: the bump box, centre to centre. It was 1.7 x 1.0 m, but the karts are about 2.5 m long and 1.5 m wide, so close karts drove through each other.
export const BUMP_LEN = 2.3, BUMP_WID = 1.45;
// v1.68.2: kart rub. Karts side by side that touch scrub each other's tyres: both lose the same speed. tune.rub is the share of real-world strength
// (0 = off, 1 = real; default 0.4). Real is about 0.75 m/s2, which would cancel a gravity kart's whole downhill push (about 0.24 m/s2 on average), so we ship a soft version.
// v1.70.0: snow and the ski-kart (tracks with tr.snow). Steering is edge tilt: a skier tilts the skis, the more tilt the tighter the carve (radius = SIDECUT / tan(edge)).
// Skis grip snow less than tyres grip tar (SNOW_GRIP), the brake is a claw in the snow, and snow friction replaces rolling resistance. Landing more than CRASH_MIS
// off the slope, or tipping over, is a crash: the kart slides on (friction SLIDE_MU) and stays down until R, or CRASH_AUTO seconds (bots: BOT_RESET).
export const WALL_TIP = 6.5; // ski map: hit the low brick wall at more than this sideways speed (m/s, about 23 km/h) and the skis take the blow, the kart tips over towards the wall
export const SIDECUT = 14, EDGE_MAX = 0.9, SNOW_GRIP = 0.8, SNOW_BRAKE = 0.7, SLIDE_MU = 0.3, CRASH_MIS = 0.44, CRASH_AUTO = 15, BOT_RESET = 2;
export const LEAN_BACK = 1.1; // v1.70.3: in the air on snow, S / Brake leans the rider hard back (nose up); Shift leans forward (nose down); nothing = a gentle nose-up
export const SKI_ALIGN = 0.9, SKI_DAMP = 0.5, SKI_RIDER = 0.8, TRIM_TUCK = -0.10, TRIM_UP = 0.04; // in the air the kart weathervanes towards its flight path; tuck / sit up trims it
// v1.69.0: tyres. Four tyres: index 0 front +d side, 1 front -d side, 2 rear +d side, 3 rear -d side (+d is the side psi > 0 turns towards).
// Rubbing a kart or scraping a wall heats the tyres on that side; a hot tyre wears; a worn-out tyre bursts (bit i of k.burst).
export const TY_RUB_HEAT = 0.4, TY_WALL_HEAT = 0.5, TY_COOL = 0.3, TY_HOT = 0.55, TY_WEAR = 0.3; // heat per s at full contact, 1/s cooling, heat where wear starts, wear per s at full heat
export const TY_BURST_ROLL = 0.06, TY_PULL = 0.25; // m/s2 extra rolling drag per burst tyre; rad/s pull towards a burst tyre's side
export const popBits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
export const steerAuth = (burst) => { const f = (burst & 3) === 3 ? 0.35 : (burst & 3) ? 0.6 : 1; return f; }; // one front tyre left to steer: 60%; none: 35%
export const tyrePull = (burst) => ((burst & 1) ? 1 : 0) - ((burst & 2) ? 1 : 0) + 0.5 * (((burst & 4) ? 1 : 0) - ((burst & 8) ? 1 : 0)); // + pulls towards +d
export function tyreHeat(k, mask, amount) { // heat the tyres in mask (bits) by amount
  if (!(amount > 0) || k.burst === 15) return;
  const T = k.tyT; for (let i = 0; i < 4; i++) if ((mask >> i) & 1 && !((k.burst >> i) & 1)) { T[i] = Math.min(1, T[i] + amount); k.tyHot |= 1 << i; }
}
function tyreStep(k, dt) { // cool what was not heated this tick, wear what is hot, burst what is worn out
  const T = k.tyT, W = k.tyW;
  for (let i = 0; i < 4; i++) {
    if ((k.burst >> i) & 1) { T[i] = 0; continue; }
    if (!((k.tyHot >> i) & 1)) T[i] = Math.max(0, T[i] - TY_COOL * dt);
    if (T[i] > TY_HOT) W[i] += (T[i] - TY_HOT) / (1 - TY_HOT) * TY_WEAR * dt;
    if (W[i] >= 1) { W[i] = 1; k.burst |= 1 << i; k.bursts = (k.bursts || 0) + 1; }
  }
  k.tyHot = 0;
}
export function startCrash(k) { // down until R (or the timer): slides on, no control
  k.crash = 1; k.crashT = 0; k.fallen = FALL_TIME; k.falls++; k.tip = 0; k.fly = 0; k.h = 0; k.vy = 0; k.steer = 0; k.brake = 0; k.tuck = 0;
}
export function respawnKart(k) { // fresh tyres, no momentum (the player asked for it)
  k.burst = 0; k.tyT.fill(0); k.tyW.fill(0); k.tyHot = 0; k.crash = 0; k.crashT = 0; k.fallen = 0; k.h = 0; k.vy = 0; k.fly = 0; k.tip = 0;
  k.v = 0; k.psi = 0; k.steer = 0; k.yaw = 0; k.tip = 0; k.ghost = Math.max(k.ghost, GHOST_TIME); k.respawns = (k.respawns || 0) + 1;
}
export const RUB_REAL = 0.75, RUB_CAP_REAL = 3.0, RUB_RAMP = 0.15, RUB_PATCH = 1.5; // m/s2 slow-down, m/s most one contact can cost, seconds to reach full strength, m of side overlap for a full tyre patch


function smooth(arr, w) {
  const n = arr.length, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0, c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { sum += arr[j]; c++; }
    out[i] = sum / c;
  }
  return out;
}

const cache = new Map();
// Tracks are built once per id (and road width) and shared (they are never changed after they are built).
// Race tracks have jumps; buildTrack() on its own gives the plain v1.2 profile that the parity tests compare against.
// opt: true / false for a narrow road (older callers), or { narrow, lanes } where lanes is the number of racers in lanes mode.
export function trackFor(id = 0, opt = false) {
  const i = Number.isInteger(id) && id >= 0 && id < TRACKS.length ? id : 0;
  const { narrow = false, lanes = 0, length = 1 } = typeof opt === 'object' && opt ? opt : { narrow: !!opt };
  const plain = !!TRACKS[i].launch || !!TRACKS[i].snow; // launch maps keep their own road: no narrow road, no lanes
  const nl = lanes && !plain ? Math.max(2, Math.min(8, lanes | 0)) : 0, len = lengthsOf(i).includes(length) ? length : 1; // a designed longer version, or the normal one
  const halfW = nl ? (nl * LANE_W) / 2 : narrow && !plain ? NARROW_W : TRACKS[i].halfW || HALF_W, key = `${i}|${halfW}|${nl}|${len}`;
  if (!cache.has(key)) cache.set(key, buildTrack(i, { jumps: true, halfW, lanes: nl, length: len }));
  return cache.get(key);
}
// Where the finish line is (race tracks carry a longer run-off after it)
export const finishS = (tr) => tr.fin ?? tr.len - FINISH_PAD;
export const DRIFT_DECEL_MAX = 4.5; // m/s^2: the most a drift can take off the speed (v1.49.4; it used to bleed 9+ m/s^2 and felt like a sudden stop)
export const LEGACY = { headingLimit: false, heldKeyDrift: true, soft148: true, driftCap: true, coarseSpacing: false, smallBox: false }; // tests only: v1.2's +-1.2 rad heading limit and its drift on any full steering (v1.47 needs the brake too), so the parity test can still prove everything else is unchanged; soft148 false = before v1.48 (the wall bounce in one step, the barrier always 0.55 m)
export const wrapAngle = (a) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2)); // to -pi..pi

// Finish ramp (v1.67.6, replaces the four kickers): ONE ramp across the whole road, shaped like a plough (the GTA ramp truck).
// Along the road it curves up (h grows with u^2: flush with the road at the front, steepest at the lip). Across it is a ridge:
// highest in the middle, its faces sloping down to the sides. Hit the middle square on and you fly highest and straight;
// hit a side face and it throws you lower and outwards; come in at an angle and you carry that angle off the lip.
export const RAMP_AT = 6, RAMP_L = 5, RAMP_H = 1.0, RAMP_RIDGE = 0.6, RAMP_VY = 7.5, RUNOUT = 90, LAND_W = 40;
const RAMP_THROW = 1.0; // how much of the side face's tilt turns into sideways speed at the lip
function makeRamps(fin, halfW) { return [{ s0: fin + RAMP_AT, s1: fin + RAMP_AT + RAMP_L, d: 0, w: halfW }]; }
// the ramp's surface at (s, d): height and its slopes along (hs) and across (hd) the road, and its bend along the road (hss)
export function rampAt(r, s, d, out = {}) {
  const L = r.L ?? RAMP_L, H = r.H ?? RAMP_H, rg = r.ridge ?? RAMP_RIDGE, u = (s - r.s0) / L, x = d / r.w; // (a kicker has its own length and height, and no ridge)
  if (u < 0 || u > 1 || Math.abs(x) > 1) { out.h = out.hs = out.hd = out.hss = 0; out.on = false; return out; }
  const ridge = 1 - rg * x * x;
  out.h = H * u * u * ridge; out.hs = H * 2 * u / L * ridge; out.hd = -H * u * u * 2 * rg * x / r.w;
  out.hss = 2 * H / (L * L) * ridge; out.on = true; return out;
}
const RA = {};

// Jumps (v1.45): a real roller made only of smooth slope changes, so the road never has a kink in it.
// The road eases a little flatter, then rounds over a crest into a steeper landing slope, then eases back to its normal slope.
// Nothing launches the kart: over the crest the road bends away, and a kart faster than about sqrt(g / bend) (JUMP_V, ~58 km/h)
// cannot follow it, so it flies as a thrown body would; a slower kart rolls over. The landing slope is long enough for a 120 km/h kart.
// Only on long straights, so nobody lands into a wall. Up to three per track (designed long tracks say how many), spread out.
export const JUMP_H_MAX = 1.0; // (old cap, kept for reference; no longer applied) the shape now gives ~0.4 m at 85 km/h, ~1.5 m at 120 km/h
const JUMP_EASE = 0.09, JUMP_STEP = 0.2, JUMP_IN = 16, JUMP_TABLE = 4, JUMP_CREST = 8, JUMP_LAND = 34, JUMP_OUT = 30, JUMP_MIN_G = 0;
// v1.66: bigger jumps without touching the road: a kart fast enough to fly leaves each jump's take-off point at a steeper angle,
// as if the crest had a steeper lip (JUMP_KICK, radians). Maps that set jumpKick: 0 (Straight Drop, the dead-straight maps) keep the old jumps.
export const JUMP_KICK = 0.06; // about 3.5 degrees steeper: twice the height (1.5 m, 1.1 s of air at 100 km/h), still landing on the landing slope
export const JUMP_V = Math.sqrt(9.81 * JUMP_CREST / (1.5 * JUMP_STEP)); // ~16 m/s (58 km/h): smoothstep's sharpest bend is 1.5 x step / length
// Launch maps: the outside of every corner is a bobsleigh wall. The road curves up into a quarter circle of radius RAMP_R and carries on
// straight up for RAMP_WALL more. It starts well before the corner and rises out of the road over RAMP_TAPER metres at each end.
export const RAMP_R = 1.5, RAMP_WALL = 0.6;
const WALL_MU = 0.35; // sideways friction of the tyres on the wall
const LAUNCH_LEAD = 22, LAUNCH_TAIL = 12, RAMP_TAPER = 12;
// The wall's cross-section where a kart is: which side it is on (0 = none here), how much of it there is (k), its height at d,
// and the surface's angle there (sin, cos: 0 = flat road, 1 = vertical). The renderer draws the same shape.
export function wallAt(tr, s, d, out = {}) {
  out.side = 0; out.fh = 0; out.sin = 0; out.cos = 1; out.top = 0; out.k = 0;
  if (!tr.edge) return out;
  const ix = Math.max(0, Math.min(tr.n - 1, Math.round(s / DS))), es = tr.edge[ix], kk = tr.edgeK[ix];
  if (!es || kk <= 0.02) return out;
  const hw = tr.halfW || HALF_W, R = RAMP_R * kk, e = es * d;
  out.side = es; out.k = kk; out.top = (RAMP_R + RAMP_WALL) * kk;
  if (e >= hw) { out.fh = R; out.sin = 1; out.cos = 0; return out; } // the straight-up part
  const sg = 1 - (hw - e) / R;
  if (sg > 0) { out.sin = sg; out.cos = Math.sqrt(1 - sg * sg); out.fh = R * (1 - out.cos); }
  return out;
}
const WA = {};
function addJumps(kap, grade, n, finI, parts = 3) {
  const before = JUMP_IN + JUMP_TABLE + JUMP_CREST / 2, after = JUMP_CREST / 2 + JUMP_LAND + JUMP_OUT; // around the take-off point
  const straight = (i) => { // straight where a kart is in the air (take-off to the far end of the landing slope); the easing in and out may be on a gentle bend
    for (let j = Math.floor(i - before - 4); j <= i + after; j++) {
      if (j < 0 || j >= n) return false;
      if (Math.abs(kap[j]) > (j >= i - 12 && j <= i + JUMP_CREST / 2 + JUMP_LAND + 6 ? 0.012 : 0.03)) return false;
    }
    return true;
  };
  const ss = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const jumps = [], from = 170, to = finI - 90 - JUMP_LAND, third = (to - from) / parts;
  for (let part = 0; part < parts; part++) {
    for (let i = Math.round(from + part * third); i < from + (part + 1) * third; i += 2) {
      if (!straight(i) || (jumps.length && i - jumps[jumps.length - 1] < 150)) continue;
      const a0 = Math.round(i - before), c0 = a0 + JUMP_IN + JUMP_TABLE, l0 = c0 + JUMP_CREST, o0 = l0 + JUMP_LAND, e = o0 + JUMP_OUT;
      const orig = grade.slice(a0, e + 1), base = orig[0];
      const low = Math.max(JUMP_MIN_G, base - JUMP_EASE), top = low + JUMP_STEP; // never uphill, so a slow kart can never stall on it
      for (let q = a0; q <= e; q++) {
        const g0 = orig[q - a0];
        grade[q] = q < a0 + JUMP_IN ? g0 + (low - g0) * ss((q - a0) / JUMP_IN)
          : q < c0 ? low
          : q < l0 ? low + (top - low) * ss((q - c0) / JUMP_CREST)
          : q < o0 ? top
          : top + (g0 - top) * ss((q - o0) / JUMP_OUT);
      }
      jumps.push(c0 + JUMP_CREST / 2); break; // the take-off point: where the crest bends away fastest
    }
  }
  return jumps.map((i) => i * DS);
}

export function buildTrack(id = 0, { jumps = false, halfW = HALF_W, lanes = 0, length = 1 } = {}) {
  const def = defFor(id, length);
  const pts = def.ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const baseCurve = new THREE.CatmullRomCurve3(pts.slice(), false, 'centripetal'); if (!LEGACY.coarseSpacing) baseCurve.arcLengthDivisions = 24000; // exact, like the curve below
  const lenBase = baseCurve.getLength(); // the track as drawn on the map
  if (jumps) { // race tracks: a long straight run-off after the old end, for the finish ramps and landing
    const a = pts[pts.length - 2], b = pts[pts.length - 1], dir = b.clone().sub(a).normalize();
    pts.push(b.clone().addScaledVector(dir, RUNOUT));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  if (!LEGACY.coarseSpacing) curve.arcLengthDivisions = 24000; // v1.49.5: three.js's default table has 200 entries, so on a long or twisty route the 'evenly spaced' points were 0.15-5.8 m apart and the kart's real speed through the world swung -30%..+25% against its speedometer
  const len0 = curve.getLength();
  const N = Math.floor(len0 / DS);
  const sp = curve.getSpacedPoints(N);
  const n = sp.length;
  const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
  const tx = new Float32Array(n), tz = new Float32Array(n);
  let kap = new Float32Array(n), grade = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = sp[Math.max(i - 1, 0)], b = sp[Math.min(i + 1, n - 1)];
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l; px[i] = sp[i].x; pz[i] = sp[i].z;
  }
  for (let i = 1; i < n - 1; i++) {
    const cr = tx[i - 1] * tz[i + 1] - tz[i - 1] * tx[i + 1];
    const dt = tx[i - 1] * tx[i + 1] + tz[i - 1] * tz[i + 1];
    kap[i] = Math.atan2(cr, dt) / (2 * DS);
  }
  kap = smooth(kap, 5);
  // Launch maps: the outer edge of every corner is a curved ramp. edge[i] = which side (+1 / -1) has the ramp at sample i (0 = none).
  // It starts a little before the corner (a kart that brakes late is already sliding wide) and runs a little past it.
  let edge = null, edgeK = null;
  if (def.launch) {
    edge = new Int8Array(n);
    for (let i = 0; i < n;) {
      if (Math.abs(kap[i]) <= 0.012) { i++; continue; }
      const side = -Math.sign(kap[i]); let j = i;
      while (j < n && Math.abs(kap[j]) > 0.012 && -Math.sign(kap[j]) === side) j++;
      for (let q = Math.max(0, i - LAUNCH_LEAD); q < Math.min(n, j + LAUNCH_TAIL); q++) if (!edge[q]) edge[q] = side;
      i = j;
    }
    edgeK = new Float32Array(n); // how much of the ramp is there: it rises out of the road over its first and last few metres
    for (let i = 0; i < n;) {
      if (!edge[i]) { i++; continue; }
      let j = i; while (j < n && edge[j] === edge[i]) j++;
      for (let q = i; q < j; q++) { const t = Math.min(1, Math.min(q - i, j - 1 - q) * DS / RAMP_TAPER); edgeK[q] = t * t * (3 - 2 * t); }
      i = j;
    }
  }
  const bankRaw = new Float32Array(n);
  for (let i = 0; i < n; i++) bankRaw[i] = Math.max(-0.3, Math.min(0.3, kap[i] * 7));
  const bank = smooth(bankRaw, 10);
  for (let i = 0; i < n; i++) {
    const s = i * DS;
    grade[i] = s > lenBase ? 0.03 : Math.max(def.minGrade, def.grade(s)); // run-off: nearly flat
  }
  grade = smooth(grade, def.smooth);
  if (jumps && !def.exact) grade = smooth(grade, 4); // race tracks: no sudden changes of slope (jumps are added after, on purpose)
  const fin = jumps ? Math.floor(lenBase) - FINISH_PAD : (n - 1) * DS - FINISH_PAD;
  const jumpAt = def.skiJumps ? def.skiJumps.slice() : jumps ? addJumps(kap, grade, n, Math.round(fin / DS), def.jumps ?? 3) : []; // three on the normal tracks; designed long ones say how many
  py[0] = 60;
  for (let i = 1; i < n; i++) py[i] = py[i - 1] - grade[i - 1] * DS;
  return { id, n, len: (n - 1) * DS, px, py, pz, tx, tz, kap, grade, bank, halfW, jumps: jumpAt, narrow: halfW < HALF_W, abreast: def.abreast || 2,
    fin, ramps: jumps && !def.snow ? makeRamps(fin, halfW) : [], kickers: jumps && def.kicker ? jumpAt.map((j) => ({ s0: j - def.kicker.L, s1: j, d: 0, w: halfW, L: def.kicker.L, H: def.kicker.H, ridge: 0 })) : [], landMax: def.landMax ?? LAND_LOSS_MAX, lanes, length, launch: !!def.launch, snow: !!def.snow, airG: def.airG ?? 1, jumpKick: jumps ? def.jumpKick ?? JUMP_KICK : 0, edge, edgeK, bridge: def.bridge || null, scenery: def.scenery || null };
}

export function sample(tr, s, o) {
  if (s < 0) s = 0; if (s > tr.len) s = tr.len;
  const f = s / DS; const i = Math.min(Math.floor(f), tr.n - 1); const i1 = Math.min(i + 1, tr.n - 1); const t = f - i;
  const L = (a) => a[i] + (a[i1] - a[i]) * t;
  o.x = L(tr.px); o.y = L(tr.py); o.z = L(tr.pz);
  let ax = L(tr.tx), az = L(tr.tz); const l = Math.hypot(ax, az) || 1;
  o.tx = ax / l; o.tz = az / l; o.kap = L(tr.kap); o.grade = L(tr.grade); o.bank = L(tr.bank);
  return o;
}

export function worldPos(o, d, out) {
  const cb = Math.cos(o.bank), sb = Math.sin(o.bank);
  out.x = o.x - o.tz * d * cb; out.y = o.y - d * sb; out.z = o.z + o.tx * d * cb;
  return out;
}

// Small seeded random generator (mulberry32), so a race can be replayed exactly
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeKart(id, s, d, isBot, skill, rng = Math.random) {
  return { id, s, d, psi: 0, v: 0, steer: 0, brake: 0, tuck: 0, isBot, skill, assist: false, rng, overtakes: 0, ahead: new Map(),
    offset: (rng() - 0.5) * 1.4, slip: 0, sliding: 0, wallHit: 0, bump: 0, tip: 0, fallen: 0, fallSide: 1, ghost: 0, falls: 0, latG: 0, maxAir: 0, airTime: 0, scrapeT: 0, jumpS0: 0, landDist: 0, maxJump: 0, crash: 0, crashT: 0, burst: 0, tyT: [0, 0, 0, 0], tyW: [0, 0, 0, 0], tyHot: 0, wallSide: 0, respawnHeld: 0, over: false, wall: 0, out: 0,
    finished: false, finishTime: 0, yaw: 0, maxV: 0, balloon: 0, reload: 0, daze: 0, boosts: 0, boostT: 0, boostHeld: 0, h: 0, vy: 0, oil: 0, oils: 0, att: 0, attV: 0, fly: 0, landN: 0, landMis: 0, landLoss: 0 };
}

// How fast the grade changes along the road (per metre). Positive on a crest, where the road bends downward.
function gradeBend(tr, s) {
  const i = Math.max(1, Math.min(tr.n - 2, Math.round(s / DS)));
  return (tr.grade[i + 1] - tr.grade[i - 1]) / (2 * DS);
}

function aLatMax(o, tune, dir) {
  return G * Math.max(0.35, 0.95 * tune.grip + Math.tan(dir * o.bank) * 0.9);
}

// Air drag. The sim's drag is a deceleration of dragCoef * v^2; times the rider+kart mass it is a force in newtons, for the HUD.
// Tucking cuts the frontal area (-35%), and a kart in another's slipstream meets thinner air (up to -45%).
export const KART_MASS = 95; // kg
export const TUCK_CUT = 0.35;
export const dragCoef = (tune, tuck, slip) => 0.0011 * tune.drag * (1 - TUCK_CUT * tuck) * (1 - slip);
export const dragForce = (v, tune, tuck, slip) => KART_MASS * dragCoef(tune, tuck, slip) * v * v;
// Slipstream: a kart 1.5 to 14 m behind another, within 1.5 m sideways, gets up to 45% less drag (closer is better)
export const DRAFT = { MIN: 1.5, MAX: 14, SIDE: 1.5, MAXSLIP: 0.45 };
export const draftSlip = (gap) => DRAFT.MAXSLIP * (1 - gap / DRAFT.MAX);
// The kart ahead that matters for drafting: the nearest one within `look` m ahead and `wide` m sideways (d: + is to the right of ours).
// Returns { gap, dd, slip, inZone } or null. slip is what the sim gives for it right now (0 outside the zone).
export function draftTarget(race, k, look = 34, wide = 4) {
  if (race.lanes || k.ghost > 0) return null;
  let best = null, rank = -1;
  for (const q of race.karts) {
    if (q === k || q.ghost > 0 || q.fallen > 0) continue;
    const gap = q.s - k.s, dd = q.d - k.d;
    if (gap <= 0 || gap > look || Math.abs(dd) > wide) continue;
    const inZone = gap > DRAFT.MIN && gap < DRAFT.MAX && Math.abs(dd) < DRAFT.SIDE;
    // one that is giving a draft right now comes first (the strongest); then the nearest one that is not touching; then a kart on our bumper
    const r = inZone ? 3 + draftSlip(gap) : gap > DRAFT.MIN ? 2 - gap / 100 : 1 - gap / 100;
    if (r > rank) { rank = r; best = { gap, dd, inZone }; }
  }
  if (best) best.slip = best.inZone ? draftSlip(best.gap) : 0;
  return best;
}

export function stepKart(k, tr, tune, dt, o) {
  sample(tr, k.s, o);
  const cp = Math.cos(k.psi);
  const air = k.h > AIR_H && !k.wall; // flying: only drag acts along the road, the wheels have nothing to push on (riding a bobsleigh wall is not flying)
  // Load on the wheels: a crest makes the kart light (less grip), a dip presses it down (more grip)
  const load = air ? 0 : Math.max(0.15, Math.min(1.6, 1 - gradeBend(tr, k.s) * k.v * k.v / G));
  const aG = air ? 0 : G * o.grade * tune.slope * cp;
  // Speed is signed along the kart's heading: turned round to face uphill, gravity rolls it backwards down the hill.
  // Rolling resistance and the brake always oppose the motion and can hold the kart still, never push it the other way.
  const roll = !air && Math.abs(k.v) > 0.05 ? (tr.snow ? SKI.rollSnow * G : ROLL * G + (k.burst ? TY_BURST_ROLL * popBits(k.burst) : 0)) : 0; // burst tyres: bare metal drags; snow friction on skis
  const dragK = dragCoef(tune, k.tuck, k.slip), br = air ? 0 : k.brake * 7 * tune.brake * (k.oil > 0 ? 0.3 : 1) * (tr.snow ? SNOW_BRAKE : 1), hold = (air ? 0 : tr.snow ? SKI.rollSnow * G : ROLL * G) + br;
  if (k.v >= 0) { // rolling forwards (the same sum as ever); coming to a stop, it starts rolling back only if gravity beats the brake and rolling resistance
    const vn = k.v + (aG - roll - dragK * k.v * k.v - br + (k.boostT > 0 && !air ? BOOST_ACCEL : 0)) * dt;
    k.v = vn >= 0 ? vn : Math.min(0, (aG + hold) * dt);
  } else { // rolling backwards: the same forces, mirrored
    const vn = k.v + (aG + roll + dragK * k.v * k.v + br) * dt;
    k.v = vn <= 0 ? vn : Math.max(0, (aG - hold) * dt);
  }
  const sv = k.v < 0 ? -1 : 1, av = Math.abs(k.v); // rolling backwards, the steering works the other way round (like a real cart)
  // Steering asks for a share of the available grip. |steer| <= 1 stays near the limit;
  // holding past 1 (up to STEER_MAX) forces a drift: more turn, heavy speed scrub, rider load builds.
  const tuckF = k.tuck ? 0.6 : 1;
  const lim = aLatMax(o, tune, Math.sign(k.steer) || 1) * Math.min(1, load / 0.8) * (k.oil > 0 ? OIL_GRIP : 1) * (k.burst ? 1 - 0.1 * popBits(k.burst) : 1) * (tr.snow ? SNOW_GRIP : 1); // on oil: almost no grip, so it slides out wide on a bend; only a really light kart (near take-off) loses grip; in the air, none
  const sa = k.burst ? steerAuth(k.burst) : 1; // front tyres gone: less steering
  const sc = Math.max(-1, Math.min(1, k.steer)) * sa;
  const yawGeo = (tr.snow ? k.v * Math.tan(sc * EDGE_MAX) / SIDECUT * Math.max(0.3, Math.min(2, tune.skiSteer ?? 1)) : k.v * Math.tan(sc * 0.5) / 1.15) * tuckF; // skis: more edge, tighter carve
  const yawGrip = sv * k.steer * sa * lim * STEER_OVER / Math.max(av, 1) * tuckF;
  let yaw = air ? 0 : Math.abs(yawGeo) < Math.abs(yawGrip) ? yawGeo : yawGrip; // in the air the kart keeps its heading
  if (k.burst && !air) yaw += tyrePull(k.burst) * TY_PULL * Math.min(1, av / 8) * sv; // the dragging side pulls the kart round
  k.sliding = 0;
  if (!air && av > 0.5 && Math.abs(yaw) * av > lim) {
    const yl = lim / av; const over = Math.abs(yaw) - yl; const ex = over / Math.abs(yaw);
    yaw = Math.sign(yaw) * (yl + over * 0.5);
    const scrub = (0.25 * ex + 1.5 * ex * ex) * Math.abs(k.v) * dt;
    k.v -= Math.sign(k.v) * (LEGACY.driftCap ? Math.min(scrub, DRIFT_DECEL_MAX * dt) : scrub);
    k.sliding = Math.min(1, ex * 4);
  }
  // Rider balance: lateral load above the tipping limit builds up (inertia) until the kart rolls over
  const latA = Math.abs(yaw) * Math.abs(k.v); // after the drift scrub
  const tipLim = G * (TIP_G + Math.max(-0.3, Math.tan(Math.sign(yaw) * o.bank)));
  k.latG = latA / G;
  if (!air && !k.wall && latA > tipLim) k.tip += (latA / tipLim - 1) * 25 * dt; else k.tip = Math.max(0, k.tip - 1.5 * dt); // on a wall the wall carries the load
  if (k.tip >= 1) { if (tr.snow) startCrash(k); else { k.fallen = FALL_TIME; k.falls++; k.tip = 0; } k.fallSide = -Math.sign(yaw) || 1; }
  const fac = Math.max(0.3, 1 - k.d * o.kap);
  const sdot = k.v * cp / fac;
  k.psi += (yaw - o.kap * sdot) * dt;
  if (!air && k.assist && Math.abs(k.steer) < 0.05 && (LEGACY.headingLimit || Math.abs(k.psi) <= 1.2)) k.psi -= k.psi * Math.min(1, 2.2 * dt); // the touch assist straightens a kart heading downhill, not one turned round
  k.psi = LEGACY.headingLimit ? Math.max(-1.2, Math.min(1.2, k.psi)) : wrapAngle(k.psi); // free to turn all the way round (v1.42.0); kept in -pi..pi
  k.s += sdot * dt;
  if (tr.snow && !(k.h > AIR_H) && !k.fly) for (const j of tr.jumps) if (k.s - sdot * dt < j && k.s >= j) { k.vy = -o.grade * sdot + SKI.pop; k.h = Math.max(k.h, 0.001); break; } // the push off the end of the take-off table
  k.d += k.v * Math.sin(k.psi) * dt;
  k.yaw = yaw;
  // Height above the road. The kart moves like a thrown stone; the road can only push it up, never pull it down.
  // So where the road drops away faster than gravity can follow (a sharp crest), the kart leaves it.
  if (!(k.h > 0)) k.vy = -o.grade * sdot; // on the road at the start of the tick: moving up or down with it
  sample(tr, k.s, o);
  const vRoad = -o.grade * sdot; // how fast the road under the kart is going up or down now
  k.vy -= G * (k.fly ? tr.airG ?? 1 : 1) * dt; // snow tracks: the kart glides, gravity in the air is only airG of normal
  k.h += (k.vy - vRoad) * dt; // vy is the kart's own vertical speed, kept from the last tick
  if (k.h <= 0) {
    if (air) { // landing after a real flight (rolling through a dip is not a landing)
      const impact = Math.max(0, vRoad - k.vy); // speed into the road, m/s (vertical, relative to the road)
      k.v += o.grade * impact / (1 + o.grade * o.grade); // the road takes the part of the motion square to its surface; on a downslope the rest of the fall becomes speed along it
      if (impact > LAND_HARD) k.v *= 1 - Math.min(0.3, (impact - LAND_HARD) * 0.05); // a hard landing scrubs speed
    }
    if (k.fly) { // v1.66: the end of a real flight: how far off parallel to the road it came down
      const mis = wrapAngle(k.att - -Math.atan(o.grade)), loss = Math.min(tr.landMax ?? LAND_LOSS_MAX, landingLoss(mis));
      if (tr.snow && Math.abs(mis) > CRASH_MIS) startCrash(k); // a landing too far off the slope: down
      else { k.v *= 1 - loss; k.landDist = k.s - k.jumpS0; if (tr.snow && k.landDist > k.maxJump) k.maxJump = k.landDist; } // v1.70.3: metres flown, for the pop-up and the longest-jump award
      k.landN = (k.landN || 0) + 1; k.landMis = mis; k.landLoss = loss; k.fly = 0;
    }
    k.h = 0; k.vy = vRoad;
  }
  if (k.wall) k.fly = 0;
  else if (k.h > AIR_H && !k.fly) { // flying from the moment it is clearly off the road until the wheels touch again
    k.fly = 1; k.jumpS0 = k.s; // where this flight began (the ski map measures each jump)
    if (tr.jumpKick) for (const j of tr.jumps) if (k.s > j - 20 && k.s < j + 6) { k.vy += k.v * tr.jumpKick; break; } // v1.66: leaving a jump: the steeper lip
    if (!tr.snow) k.attV += k.tuck ? -TAKEOFF_TUCK : TAKEOFF_UP * Math.min(1, k.v / 25); // v1.67.4: the posture you leave the lip in
  }
  if (k.fly) { // flying: the rider's weight tips it (a kart can't flip right over: it stops at about 55 degrees nose-down, 45 nose-up)
    if (tr.snow) k.attV += (pitchAcc(k.tuck, k.v) * SKI_RIDER + (!k.isBot && k.brake > 0.1 ? LEAN_BACK : 0) + SKI_ALIGN * (Math.atan2(k.vy, Math.max(1, k.v)) - k.att) - SKI_DAMP * k.attV) * dt; // v1.70.1: the rider tips it (sit up = nose back, tuck = nose down); the air only gently pulls the nose towards the flight path
    else k.attV += pitchAcc(k.tuck, k.v) * dt;
    k.att += k.attV * dt;
    if (k.att < -0.96) { k.att = -0.96; k.attV = Math.max(0, k.attV); } else if (k.att > 0.79) { k.att = 0.79; k.attV = Math.min(0, k.attV); }
  }
  else { // on the road: along the road, turning with it (what it takes off with)
    const gi = Math.max(1, Math.min(tr.n - 2, Math.round(k.s / DS))), dg = (tr.grade[gi + 1] - tr.grade[gi - 1]) / (2 * DS);
    k.att = -Math.atan(o.grade); k.attV = -dg / (1 + o.grade * o.grade) * sdot * PITCH_INHERIT;
  }
  if (k.h > AIR_H) { k.airTime += dt; if (k.h > k.maxAir) k.maxAir = k.h; } // awards
  if (k.wallHit > 0.3) k.scrapeT += dt;
  if (tr.ramps && tr.ramps.length) rideRamps(k, tr, sdot, vRoad, dt);
  const fin = finishS(tr);
  let rampSide = 0, onWall = 0; // on a launch map: the side whose edge is a bobsleigh wall here (0 = none), and whether the kart is riding it
  if (tr.launch && k.s < fin) {
    const w = wallAt(tr, k.s, k.d, WA);
    if (w.side && w.side === Math.sign(k.d)) {
      rampSide = w.side; const hw = tr.halfW || HALF_W, e = w.side * k.d, sn = k.v < 0 ? -1 : 1;
      // The wall is a real surface, like a bobsleigh run. Running wide, the kart meets it and the surface turns its sideways speed into
      // climbing (an inelastic contact: only the part going into the surface is lost). In a corner the road keeps turning, so the kart
      // keeps pressing outward; gravity pulls it back down the wall; it settles where tan(angle) = v^2 x bend / g, higher the faster it goes.
      // Nothing pushes it. Only a kart that brings more sideways energy than the wall is tall goes over the top.
      // Riding along the wall, the wheels point along the run, so moving up or down the wall is sideways slip: the tyres scrub and
      // friction (WALL_MU x the load pressing the kart into the wall) brakes that slip. That is what lets a bobsleigh settle on the wall
      // instead of swinging up and down it like a pendulum, and it costs a little speed, as scrubbing does.
      const kp = tr.kap[Math.max(0, Math.min(tr.n - 1, Math.round(k.s / DS)))], ac = -Math.sign(kp) === w.side ? k.v * k.v * Math.abs(kp) : -k.v * k.v * Math.abs(kp);
      if (e >= hw) { // beside the straight-up part
        if (!k.over && k.h < w.top) {
          k.d = w.side * hw; onWall = 1;
          const vf = k.v * Math.cos(k.psi), u = w.side * k.v * Math.sin(k.psi);
          if (u > 0) { k.psi = Math.atan2(0, sn * vf); k.v = sn * Math.abs(vf); } // the outward part stops against it; the rest carries on
          const wv = k.vy - vRoad, fr = WALL_MU * Math.max(0, ac) * dt;
          k.vy = vRoad + Math.sign(wv) * Math.max(0, Math.abs(wv) - fr);
        }
      } else if (w.sin > 0 && k.h <= w.fh + 0.02) {
        onWall = 1;
        if (k.h < w.fh) k.h = w.fh;
        const vf = k.v * Math.cos(k.psi); let eu = w.side * k.v * Math.sin(k.psi), wv = k.vy - vRoad;
        const vn = -w.sin * eu + w.cos * wv; // speed into the surface (negative = into it)
        if (vn < 0) { eu += vn * w.sin; wv -= vn * w.cos; }
        const q = eu * w.cos + wv * w.sin, N = Math.max(0, G * w.cos + ac * w.sin); // speed up (+) or down (-) the wall, and the load on it
        const q2 = Math.sign(q) * Math.max(0, Math.abs(q) - WALL_MU * N * dt);
        if (q !== q2) { eu += (q2 - q) * w.cos; wv += (q2 - q) * w.sin; }
        const u2 = w.side * eu;
        k.psi = Math.atan2(sn * u2, sn * vf); k.v = sn * Math.hypot(vf, u2); k.vy = vRoad + wv;
      }
    }
  }
  k.wall = onWall;
  if (tr.ramps?.length && k.s > fin + 3) { // past the line the barriers stop: the landing area is open
    k.over = false;
    if (Math.abs(k.d) > LAND_W) { k.d = Math.sign(k.d) * LAND_W; k.v *= 0.5; k.psi = 0; }
  } else {
    // lanes mode: each kart has its own lane walls; otherwise the road's
    const lane = k.laneC != null && k.s < fin, c = lane ? k.laneC : 0, wl = (lane ? k.laneW / 2 : tr.halfW || HALF_W) - 0.55;
    if (rampSide) { // no barrier here, only the ramp: past its lip the kart is over the edge and has to come down outside the road
      if (rampSide * k.d > (tr.halfW || HALF_W)) { if (!k.over) { k.over = true; k.launched = (k.launched || 0) + 1; } else if (k.h <= AIR_H) offTrack(k); }
      else k.over = false;
    } else if (Math.abs(k.d - c) > wl) {
      // Past the barrier. A kart that left the ground high enough goes over it (no invisible wall) and keeps flying on its
      // heading; when it comes down outside the road it has left the track. In lane mode the dividers always hold.
      if (k.over) { if (k.h <= AIR_H) offTrack(k); }
      else if (!lane && k.h > wallTopAt(tr, k.s)) k.over = true;
      else wallHit(k, c, wl, dt, tr);
    } else k.over = false;
  }
  if (k.s > tr.len - 1) { k.s = tr.len - 1; k.v = 0; }
  if (k.s < 0) { k.s = 0; k.v = 0; } // rolled back past the top of the hill
  if (k.v > k.maxV) k.maxV = k.v;
}
// Riding the finish ramp: the kart follows its surface. The curve pressing up into the kart (gravity + v^2 x bend) pushes it
// down the side face, so off-centre karts are steered outwards as they climb; over the lip they fly off with the surface's
// slope, the side face's throw added. Speed is kept (the surface only turns it). Nothing about which ramp: there is one.
function rideRamps(k, tr, sdot, vRoad, dt) {
  let r = tr.ramps[0]; for (const q of tr.kickers) if (k.s >= q.s0 && k.s <= q.s1 + 2) r = q; // the ramp at a jump, or the finish ramp
  if (k.s < r.s0 || k.s > r.s1 + 2) { k.ramp = -1; return; }
  const sn = k.v < 0 ? -1 : 1, vf = k.v * Math.cos(k.psi); let vs = k.v * Math.sin(k.psi);
  if (k.ramp >= 0 && k.s >= r.s1) { // over the lip
    k.ramp = -1; rampAt(r, r.s1 - 1e-6, Math.max(-r.w, Math.min(r.w, k.d)), RA);
    vs += -RA.hd * Math.abs(vf) * RAMP_THROW; // the side face throws you outwards
    k.psi = Math.atan2(sn * vs, sn * vf); k.v = sn * Math.hypot(vf, vs);
    k.vy = vRoad + Math.max(0, Math.min(RAMP_VY, RA.hs * vf + RA.hd * vs)); k.h = Math.max(k.h, RA.h);
    return;
  }
  if (k.s >= r.s1) return;
  rampAt(r, k.s, k.d, RA); if (!RA.on) { if (k.ramp >= 0 && !(k.h > AIR_H)) k.ramp = -1; return; }
  if (k.h <= RA.h + 0.05) {
    const N = G + Math.max(0, vf * vf * RA.hss); // how hard the surface presses up
    vs += -N * RA.hd * dt; const sp = Math.abs(k.v);
    k.psi = Math.atan2(sn * vs, sn * vf); k.v = sn * sp; // turned, not sped up
    k.h = RA.h; k.vy = vRoad + RA.hs * sdot + RA.hd * vs; k.ramp = 0;
  }
}
// Landed outside the road: the kart tumbles, then is put back on the road where it left it (tickStatus does the putting back)
function offTrack(k) { k.over = false; k.fallen = OFF_TIME; k.fallSide = Math.sign(k.d) || 1; k.falls++; k.tip = 0; k.out = 1; }
// Against a wall (road edge or lane divider) at centre c, half-width wl: scrape, lose speed, bounce off
// v1.48: the bounce is spread over about a tenth of a second (it used to happen in one step: speed and heading changed at once, which
// showed as a jerk and could cost 60% of the speed). Same total glance as before, only softer: the kart is turned along the wall and
// leaves it at about 3 degrees; the speed it loses is the same share, taken in a few ticks instead of one.
const WALL_LOSS = 0.5, WALL_LOSS_MAX = 0.35; // share of speed lost per unit of sin(angle into the wall), and its cap (v1.49.4)
const WALL_EASE = 25; // 1/s: how fast the heading and speed follow (about 40 ms to settle two thirds of the way)
function wallHit(k, c, wl, dt = 1 / 120, tr = null) {
  const side = Math.sign(k.d - c); k.d = c + side * wl; k.wallSide = side;
  const sp = Math.sin(k.psi);
  if ((k.v >= 0 ? sp : -sp) * side > 0) { // moving into the wall (forwards or backwards)
    if (tr && tr.snow && !k.crash && Math.abs(sp) * Math.abs(k.v) > WALL_TIP) { startCrash(k); k.fallSide = side; k.wallHit = Math.abs(sp) * Math.abs(k.v); k.v *= 0.8; return; } // v1.70.3: a hard hit: the skis stop, the body goes over
    const imp = Math.abs(sp), f = LEGACY.soft148 ? 1 - Math.exp(-dt * WALL_EASE) : 1;
    k.wallHit = Math.max(k.wallHit, imp * Math.abs(k.v));
    const loss = LEGACY.driftCap ? Math.min(WALL_LOSS_MAX, imp * WALL_LOSS) : Math.min(0.6, imp * 0.9); // v1.49.4: a glance costs about half what it did
    k.v *= f === 1 ? 1 - loss - 0.01 : 1 - (loss + 0.01) * f;
    let to = Math.abs(k.psi) <= Math.PI / 2 ? -k.psi * 0.35 : -Math.sign(k.psi) * (Math.PI - (Math.PI - Math.abs(k.psi)) * 0.35); // glance off: turned along the wall, the way it was going
    if (LEGACY.soft148 && Math.abs(k.psi) <= Math.PI / 2 && Math.abs(to) < 0.05) to = -Math.sign(k.psi) * 0.05; // always ends up leaving the wall
    k.psi = f === 1 ? to : k.psi + (to - k.psi) * f; // (f is 1 only in the old mode: exactly the old result)
  }
}

export function botControl(k, tr, tune, o, o2, dt = 0) {
  if (k.hot > 0) k.hot -= dt;
  else if (dt && !k.noMistake && k.rng() < dt * (1.05 - k.skill) * 0.6) k.hot = 3;
  const skill = k.hot > 0 ? k.skill * 1.22 : k.skill;
  sample(tr, k.s, o);
  const look = 8 + k.v * 0.6;
  sample(tr, k.s + look, o2);
  let target;
  if (k.laneC != null && k.s < finishS(tr)) { // lanes mode: the racing line inside its own lane
    const room = k.laneW / 2 - 0.6;
    target = k.laneC + Math.max(-room, Math.min(room, (k.line ?? 1) * o2.kap * 55));
  } else {
    const room = (tr.halfW || HALF_W) - 1.2; // 3 m on a normal road
    const amp = Math.min(2.6, room - 0.4);
    target = (k.line ?? 1) * Math.max(-amp, Math.min(amp, o2.kap * 55)) + k.offset * Math.min(1, room / 3);
    target = Math.max(-room, Math.min(room, target));
  }
  // Rival bots with a grudge (solo only: k.foe is the kart they hold it against, k.aggro 0..1): sit in its draft when behind,
  // then come alongside on the road side and lean it toward its nearer wall. No extra speed or grip, only the line.
  const f = k.foe;
  if (f && k.aggro > 0) k.huntT = ((k.huntT || 0) + dt) % 8; // hunting for aggro x 8 s of every 8 s, then racing its own line
  if (f && k.aggro > 0 && k.huntT < k.aggro * 8 && k.laneC == null && !f.finished && !(f.fallen > 0) && !(f.h > 0.3)) {
    const ds = f.s - k.s, room = (tr.halfW || HALF_W) - 0.7;
    if (ds > -4 && ds < 35) {
      const wallSide = Math.sign(f.d) || 1, side = Math.min(room, Math.max(-room, f.d - wallSide * (ds < 7 ? 0.95 : 0))); // alongside and inside it, or straight behind
      const w = ds < 7 ? 1 : Math.max(0.35, 1 - (ds - 7) / 28);
      target = target + (side - target) * w;
    }
  }
  // in a lane off the centre line a bend is tighter (inside) or wider (outside) than the centre line
  const inLane = k.laneC != null && k.s < finishS(tr), bend = (kap) => (inLane ? kap / Math.max(0.3, 1 - kap * k.laneC) : kap);
  // A kart in the air cannot steer and flies straight while the road may bend away beneath it. So a bot takes a jump in the middle
  // of the road, aimed a little against the bend, so that it lands about where it started instead of flying off the side.
  let psiAim = null, zone = false;
  if (tr.jumps && !(k.laneC != null && k.s < finishS(tr))) for (const j of tr.jumps) if (k.s > j - 70 && k.s < j + 12) { // (lane dividers hold in the air, so lanes mode keeps its old line)
    zone = true;
    const kj = tr.kap[Math.min(tr.n - 1, Math.round(j / DS) + 8)], F = Math.max(10, k.v * 0.9); // F: about how far the flight is
    target = (k.laneC != null && k.s < finishS(tr) ? k.laneC : 0) - kj * F * F / 12;
    if (k.s > j - 28) psiAim = kj * F / 2;
    break;
  }
  if (tr.ramps?.length && k.laneC == null && k.s > tr.fin - 35 && k.s < tr.fin) { // v1.67.6: each bot picks its own spot on the finish ramp, so they fly off different ways
    const room = (tr.halfW || HALF_W) - 0.8; target = (((k.id * 0.618) % 1) * 2 - 1) * room;
  }
  const psiDes = psiAim !== null ? psiAim : Math.atan2(target - k.d, zone ? look * 0.4 : look);
  const yawDes = bend(o.kap) * k.v + (psiDes - k.psi) * (zone ? 4 : 2.5);
  const v = Math.max(k.v, 1);
  const gs = tr.snow ? SNOW_GRIP : 1, lim = aLatMax(o, tune, Math.sign(yawDes) || 1) * gs;
  const sGeo = tr.snow ? Math.atan(yawDes * SIDECUT / v) / EDGE_MAX : Math.atan(yawDes * 1.15 / v) / 0.5, sGrip = yawDes * v / (lim * STEER_OVER);
  const smax = k.hot > 0 ? STEER_MAX : k.tip > 0.4 ? 1 : 1 + (1.05 - k.skill) * 3;
  k.steer = Math.max(-smax, Math.min(smax, Math.abs(sGeo) > Math.abs(sGrip) ? sGeo : sGrip));
  // a bot that went in too hot sometimes panics and yanks full lock for a moment
  if (k.panic > 0) { k.panic -= dt; k.steer = k.panicDir * STEER_MAX; }
  else if (k.hot > 0 && Math.abs(o.kap) > 0.025 && Math.abs(k.steer) > 0.9 && k.v > 12) { k.hot = 0; if (k.rng() < 0.2) { k.panic = 1.3; k.panicDir = Math.sign(k.steer); } }
  let brake = 0, minV = 99;
  for (let j = 5; j <= 75; j += 5) {
    sample(tr, k.s + j, o2);
    const ak = Math.max(Math.abs(bend(o2.kap)), 0.002);
    const vmax = Math.sqrt(aLatMax(o2, tune, Math.sign(o2.kap) || 1) * gs * skill / ak);
    if (vmax < minV) minV = vmax;
    if (k.v * k.v > vmax * vmax + 2 * 7 * tune.brake * 0.8 * j) brake = 1;
  }
  const ak0 = Math.max(Math.abs(bend(o.kap)), 0.002);
  const vNow = Math.sqrt(aLatMax(o, tune, Math.sign(o.kap) || 1) * gs * skill / ak0);
  if (k.v > vNow * 1.02) brake = 1;
  k.brake = brake;
  sample(tr, k.s + 25, o2);
  k.tuck = !k.noTuck && !brake && Math.abs(o.kap) < 0.015 && Math.abs(o2.kap) < 0.015 ? 1 : 0;
  if (k.fly) { // v1.66: in the air, tuck and sit up to come down parallel to the road it will land on
    sample(tr, k.s + Math.max(8, k.v * 0.6), o2);
    k.tuck = k.att + k.attV * 0.35 - -Math.atan(o2.grade) > 0 ? 1 : 0;
  }
}

// v1.47: where to draw a kart t seconds after its newest physics step (t < one step). The physics moves in steps of 1/120 s but a
// screen draws at its own rate, so without this the karts move by uneven amounts from frame to frame (a fine stutter, worst at 30 fps).
// It moves s, d, psi and (in the air) h on by the kart's own speed, heading and throw. For drawing only; the race is not changed by it.
export function moveOn(k, tr, t, o = {}) {
  if (!(t > 0) || k.fallen > 0 || !Number.isFinite(k.v)) return k;
  sample(tr, k.s, o);
  const fac = Math.max(0.3, 1 - k.d * o.kap), sdot = k.v * Math.cos(k.psi) / fac;
  k.s += sdot * t; k.d += k.v * Math.sin(k.psi) * t; k.psi += ((k.yaw || 0) - o.kap * sdot) * t;
  if (k.h > 0 && !k.wall) k.h = Math.max(0, k.h + ((k.vy || 0) + o.grade * sdot) * t - 0.5 * G * t * t); // in the air: on along its throw
  return k;
}

// Steering rate limiter and pedals for a human kart. The server and client prediction must both use this.
export function applyInput(k, input, dt) {
  // v1.47.1: back to the original feel: holding full steering ramps past 1 (up to STEER_MAX), the strong turn players are used to.
  // (v1.47 limited this to steer+brake; players found the steering far too weak. LEGACY.heldKeyDrift=false restores that rule.)
  let tgt = Math.abs(input.steer) > 0.95 && (input.brake > 0.5 || LEGACY.heldKeyDrift) ? Math.sign(input.steer) * STEER_MAX : Math.max(-1, Math.min(1, input.steer));
  if (k.daze > 0) tgt = Math.max(-STEER_MAX, Math.min(STEER_MAX, tgt * 0.7 + 0.45 * Math.min(1, k.daze / 0.6) * Math.sin(k.daze * 16))); // splashed: less authority and a wobble
  const ds = tgt - k.steer; let rate;
  if (Math.abs(tgt) < Math.abs(k.steer) || tgt * k.steer < 0) rate = 8; else rate = Math.abs(k.steer) < 1 ? 3.5 : 1.2;
  if (input.analog && Math.abs(tgt) <= 1) rate = 14; // tilt or a phone controller: already smooth, so the bar follows the hand (keys keep the gentle ramp)
  if (k.daze > 0) rate *= 0.45; // and the bar answers slowly
  k.steer += Math.sign(ds) * Math.min(Math.abs(ds), rate * dt);
  k.brake = input.brake; k.tuck = input.brake > 0.1 ? 0 : input.tuck; k.assist = input.assist;
  const push = input.boost ? 1 : 0; // a new press uses one boost, if there is one left and none is running
  if (push && !k.boostHeld && k.boosts > 0 && !(k.boostT > 0) && !(k.fallen > 0)) { k.boosts--; k.boostT = BOOST_TIME; }
  k.boostHeld = push;
  const rs = input.respawn ? 1 : 0; // R: fresh kart, no speed (only if a tyre has burst)
  if (rs && !k.respawnHeld && (k.crash || (k.burst && !(k.fallen > 0)))) respawnKart(k);
  k.respawnHeld = rs;
}

// Bots take the first ids (front of the grid), humans the last ones (back of the grid)
// shuffle: random grid order (players and bots mixed). abreast: karts per row (2 normally; 4 for a drag-race start).
// Lanes mode: every kart gets its own lane (the track must be built for that many lanes), staggered like athletics
// so that every lane is the same length from its start to the finish line.
export function laneStarts(tr, n, front = 32) {
  const fin = finishS(tr), iF = Math.round(fin / DS), hw = tr.halfW, out = [];
  const centres = Array.from({ length: n }, (_, i) => -hw + LANE_W * (i + 0.5));
  const lenFrom = (c) => { const a = new Float64Array(iF + 1); for (let i = iF - 1; i >= 0; i--) a[i] = a[i + 1] + (1 - tr.kap[i] * c) * DS; return a; };
  const tables = centres.map(lenFrom), i0 = Math.round(front / DS), target = Math.min(...tables.map((t) => t[i0]));
  for (let l = 0; l < n; l++) { let i = i0; while (i < iF && tables[l][i] > target) i++; out.push({ c: centres[l], s: i * DS }); }
  return out;
}
export function createRace(tr, tune, botCount, { humans = 1, seed = (Math.random() * 4294967296) >>> 0, shuffle = false, abreast = tr?.abreast || 2, lanes = false, ghost = false } = {}) {
  const rng = makeRng(seed);
  const total = humans + botCount; const karts = [];
  const hw = tr?.halfW || HALF_W, cols = Math.max(1, Math.min(abreast, Math.floor((2 * hw - 0.5) / 1.9)));
  const slot = [...Array(total).keys()];
  if (shuffle) { const r = makeRng(seed ^ 0x9e3779b9); for (let i = total - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slot[i], slot[j]] = [slot[j], slot[i]]; } } // own stream: bot skills stay the same
  const spread = cols === 2 ? Math.min(1.7, hw - 0.9) : Math.min(hw - 1.2, 3); // outermost kart's distance from the centre
  for (let i = 0; i < total; i++) {
    const row = Math.floor(slot[i] / cols), col = slot[i] % cols;
    const d = cols === 1 ? 0 : -spread + (2 * spread * col) / (cols - 1);
    const isBot = i < botCount;
    const k = makeKart(i, 32 - row * (cols > 2 ? 6 : 4.5), d, isBot, isBot ? tune.skill * (0.92 + rng() * 0.1) : 1, rng);
    karts.push(k);
  }
  if (lanes) { const L = laneStarts(tr, total); karts.forEach((k, i) => { const l = L[slot[i]]; Object.assign(k, { s: l.s, d: l.c, laneC: l.c, laneW: LANE_W, offset: 0 }); }); }
  return { karts, seed, tick: 0, time: -3, started: false, order: [], lanes: !!lanes, ghost: !!ghost }; // ghost: karts pass through each other
}

// Ghost and fall timers for one tick. Returns true if the kart was down on this tick.
function tickStatus(k, dt, tr) {
  if (k.ghost > 0) k.ghost = Math.max(0, k.ghost - dt);
  if (k.daze > 0) k.daze = Math.max(0, k.daze - dt);
  if (k.boostT > 0) k.boostT = Math.max(0, k.boostT - dt);
  if (k.oil > 0) k.oil = Math.max(0, k.oil - dt);
  if (k.crash) { // v1.70.0: crashed on snow: slides on down the slope with friction until it stops; R (or the timer) puts a fresh kart here
    k.crashT += dt; k.fallen = FALL_TIME; k.steer = 0; k.brake = 0; k.tuck = 0; k.h = 0; k.vy = 0; k.fly = 0;
    if (k.crashT >= (k.isBot ? BOT_RESET : CRASH_AUTO)) { respawnKart(k); return false; }
    sample(tr, k.s, CSO); k.v = Math.max(0, k.v + (G * CSO.grade * TUNE_DEFAULT.slope - SLIDE_MU * G - 0.003 * k.v * k.v) * dt);
    return true;
  }
  if (!(k.fallen > 0)) { k.out = 0; return false; }
  k.fallen -= dt; k.v *= Math.exp(-dt * 3); k.steer = 0; k.brake = 0; k.tuck = 0; k.h = 0; k.vy = 0; k.fly = 0;
  if (k.fallen <= 0) { k.fallen = 0; k.psi = 0; k.v = 2; k.ghost = GHOST_TIME; const c = k.laneC ?? 0, m = k.laneC != null ? k.laneW / 2 - 0.6 : Math.min(2.8, (tr?.halfW || HALF_W) - (tr?.launch ? RAMP_R + 0.1 : 0.9)); k.d = Math.max(c - m, Math.min(c + m, k.d)); }
  return true;
}
// After the line a kart brakes to a stop by itself
// v1.67.7: after the line the kart coasts and brakes, but in the air (the finish ramp) the rider still balances: a human's Shift (k.airTuck),
// a bot's own rule. So the biggest jump of the race can be landed flat too.
function coast(k, tr) {
  k.brake = 1; k.steer *= 0.9; k.tuck = 0;
  if (k.fly && !(k.fallen > 0)) {
    if (k.isBot) { sample(tr, k.s + Math.max(8, k.v * 0.6), CO); k.tuck = k.att + k.attV * 0.35 + Math.atan(CO.grade) > 0 ? 1 : 0; }
    else k.tuck = k.airTuck ? 1 : 0;
  }
}
const CO = {}, CSO = {};

// One tick of one kart alone, for client prediction. Slipstream stays as the server last sent it,
// bumps are left to the server, and only the server may start a fall or declare a finish.
// input null: somebody else's kart, whose controls we cannot see: it keeps the steer, brake and tuck it has.
export function predictKart(k, tr, tune, dt, input, o) {
  k.wallHit *= Math.exp(-dt * 6);
  const over = k.finished || k.s >= finishS(tr);
  if (!over && input) applyInput(k, input, dt);
  if (over && input) k.airTuck = input.brake > 0.1 ? 0 : input.tuck;
  if (!tickStatus(k, dt, tr) && over) coast(k, tr);
  if (k.fallen > 0) { k.s += k.v * Math.sign(Math.cos(k.psi) || 1) * dt; return; }
  const falls = k.falls, crash0 = k.crash;
  stepKart(k, tr, tune, dt, o);
  if (k.fallen > 0) { k.fallen = 0; k.tip = 0.99; k.falls = falls; if (k.crash && !crash0) { k.crash = 0; k.crashT = 0; } } // hold the balance meter at the edge
}

const SO = {}, SO2 = {}; // scratch track samples for stepRace

// inputs: Map of kart id -> { steer, brake, tuck, assist }. A human kart with no entry keeps its last controls.
export function stepRace(race, tr, tune, dt, inputs) {
  race.tick++;
  race.time += dt;
  const K = race.karts;
  for (const k of K) { k.wallHit *= Math.exp(-dt * 6); k.bump *= Math.exp(-dt * 6); }
  if (race.time < 0) return;
  if (!race.started) { race.started = true; for (const k of K) k.v = 3.5; }
  for (const k of K) {
    if (k.isBot) continue;
    const input = inputs && inputs.get(k.id);
    if (k.finished) { if (input) k.airTuck = input.brake > 0.1 ? 0 : input.tuck; continue; } // past the line only the balance in the air still counts
    if (input) applyInput(k, input, dt);
  }
  for (const k of K) {
    if (tickStatus(k, dt, tr)) continue;
    if (k.finished) { coast(k, tr); continue; }
    if (k.isBot) botControl(k, tr, tune, SO, SO2, dt);
  }
  for (const k of K) {
    k.slip = 0; if (race.lanes) continue; // lanes mode: no slipstream
    for (const q of K) {
      if (q === k || q.ghost > 0 || q.fallen > 0 || k.ghost > 0) continue;
      const gap = q.s - k.s;
      if (gap > DRAFT.MIN && gap < DRAFT.MAX && Math.abs(q.d - k.d) < DRAFT.SIDE) k.slip = Math.max(k.slip, draftSlip(gap));
    }
  }
  const tyK = tr.snow ? 0 : Math.max(0, Math.min(2, tune.tyre ?? TUNE_DEFAULT.tyre)); // no tyres on skis
  for (const k of K) {
    if (k.fallen > 0) { k.s += k.v * Math.sign(Math.cos(k.psi) || 1) * dt; continue; }
    stepKart(k, tr, tune, dt, SO);
    if (k.wallHit > 0.3 && k.wallSide && tyK > 0 && k.h < 0.3) tyreHeat(k, k.wallSide > 0 ? 5 : 10, TY_WALL_HEAT * tyK * dt * Math.min(1, Math.abs(k.v) / 8)); // scraping a wall heats that side
  }
  const rubK = Math.max(0, Math.min(1, tune.rub ?? TUNE_DEFAULT.rub));
  for (let i = 0; i < (race.lanes || race.ghost ? 0 : K.length); i++) for (let j = i + 1; j < K.length; j++) {
    const a = K[i], b = K[j]; if (a.ghost > 0 || b.ghost > 0 || a.fallen > 0 || b.fallen > 0 || Math.abs(a.h - b.h) > 0.6) continue; // one flying over the other: no bump
    const ds = b.s - a.s, dd = b.d - a.d;
    const bl = LEGACY.smallBox ? 1.7 : BUMP_LEN, bw = LEGACY.smallBox ? 1.0 : BUMP_WID; // smallBox: the pre-v1.68.1 box, tests only
    if (Math.abs(ds) < bl && Math.abs(dd) < bw) {
      const penS = bl - Math.abs(ds), penD = bw - Math.abs(dd);
      if (LEGACY.smallBox ? penD < penS * 0.6 : penD * (bl / bw) < penS) {
        const sg = dd >= 0 ? 1 : -1; const push = penD / 2;
        a.d -= push * sg; b.d += push * sg; a.psi -= 0.06 * sg; b.psi += 0.06 * sg;
        const m = penD * 4 + Math.abs(a.v - b.v) * 0.1; a.bump = Math.max(a.bump, m); b.bump = Math.max(b.bump, m);
        if (rubK > 0 && !LEGACY.smallBox) { const f = Math.min(1, penS / RUB_PATCH); a.rubNow = Math.max(a.rubNow || 0, f); b.rubNow = Math.max(b.rubNow || 0, f);
          // which tyres: the one whose nose overlaps the other's tail is the front tyre; side by side, both
          const sa2 = sg > 0 ? 1 : 2, sb2 = sg > 0 ? 2 : 1; // a's tyres on the side facing b (+d if b is on +d), and b's
          const fa = ds > 0.9 ? 1 : ds < -0.9 ? 4 : 5, fb = ds > 0.9 ? 4 : ds < -0.9 ? 1 : 5; // 1 = front, 4 = rear, 5 = both (shifted below)
          const mk = (side, w) => (w & 1 ? side : 0) | (w & 4 ? side << 2 : 0);
          const hr = TY_RUB_HEAT * tyK * f * dt;
          tyreHeat(a, mk(sa2, fa), hr * Math.min(1, Math.abs(a.v) / 8)); tyreHeat(b, mk(sb2, fb), hr * Math.min(1, Math.abs(b.v) / 8)); }
      } else {
        const front = ds > 0 ? b : a, rear = ds > 0 ? a : b; const sep = penS / 2;
        front.s += sep; rear.s -= sep;
        const rv = rear.v * Math.sign(Math.cos(rear.psi) || 1), fv = front.v * Math.sign(Math.cos(front.psi) || 1); // speeds down the road (a kart turned round counts its backwards roll)
        if (rv > fv) {
          const dv = rv - fv; rear.v -= dv * 0.6 * Math.sign(Math.cos(rear.psi) || 1); front.v += dv * 0.5 * Math.sign(Math.cos(front.psi) || 1);
          const m = dv * 0.5; a.bump = Math.max(a.bump, m); b.bump = Math.max(b.bump, m);
        }
      }
    }
  }
  if (rubK > 0) for (const k of K) { // v1.68.2: apply the rub: ramped in, capped per contact, never reverses the kart
    const f = k.rubNow || 0; k.rubNow = 0;
    if (f > 0 && k.fallen <= 0 && k.ghost <= 0 && (k.h || 0) < 0.3) {
      k.rubR = Math.min(1, (k.rubR || 0) + dt / RUB_RAMP); k.rubGap = 0;
      const left = RUB_CAP_REAL * rubK - (k.rubLoss || 0), dv = Math.min(Math.max(k.v, 0), left, RUB_REAL * rubK * f * k.rubR * dt);
      if (dv > 0) { k.v -= dv; k.rubLoss = (k.rubLoss || 0) + dv; }
    } else { k.rubR = Math.max(0, (k.rubR || 0) - dt / RUB_RAMP); k.rubGap = (k.rubGap || 0) + dt; if (k.rubGap > 0.3) k.rubLoss = 0; }
    k.rubShow = k.rubGap < 0.4 ? k.rubLoss || 0 : 0; // what the screen tag shows: this contact's loss so far, for a moment after it ends
  }
  for (const k of K) { // v1.69.0: tyres cool, wear and burst; a bot with three gone takes a fresh kart
    tyreStep(k, dt);
    if (k.isBot && popBits(k.burst) >= 3 && k.fallen <= 0) respawnKart(k);
  }
  for (const p of K) {
    if (p.isBot || p.finished) continue;
    for (const q of K) {
      if (q === p) continue; const gap = p.s - q.s; const prev = p.ahead.get(q.id);
      if (gap > 1 && prev === false && !q.finished) p.overtakes++;
      if (gap > 1) p.ahead.set(q.id, true); else if (gap < -1) p.ahead.set(q.id, false);
    }
  }
  for (const k of K) {
    if (!k.finished && k.s >= finishS(tr)) { k.finished = true; k.finishTime = race.time; race.order.push(k); }
  }
}

export function standings(race) {
  return race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1; if (b.finished) return 1;
    return b.s - a.s;
  });
}

// Compact kart state for network snapshots. unpackKart writes into an existing kart.
const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;

const nib = (a) => { let n = 0; for (let i = 0; i < 4; i++) n |= Math.min(15, Math.round(a[i] * 15)) << (i * 4); return n; };
const unnib = (n, a) => { for (let i = 0; i < 4; i++) a[i] = ((n >> (i * 4)) & 15) / 15; };
export function packKart(k) {
  const flags = (k.tuck ? 1 : 0) | (k.finished ? 2 : 0) | (k.fallSide > 0 ? 4 : 0) | (k.assist ? 8 : 0) | (k.balloon ? 16 : 0) | (k.boostHeld ? 32 : 0) | (k.out ? 64 : 0) | (k.wall ? 128 : 0) | (k.fly ? 256 : 0) | ((k.burst & 15) << 9) | (k.crash ? 8192 : 0);
  return [k.id, r2(k.s), r2(k.d), r3(k.psi), r2(k.v), r3(k.steer), r2(k.brake), r3(k.tip), r3(k.fallen), r2(k.ghost), r3(k.slip), r3(k.yaw), flags, r2(k.daze), k.boosts, r2(k.boostT), r2(k.h), r2(k.vy), r2(k.oil), k.oils, r3(k.att), r3(k.attV), r2(k.rubShow || 0), nib(k.tyT), nib(k.tyW)];
}

export function unpackKart(a, k) {
  const [id, s, d, psi, v, steer, brake, tip, fallen, ghost, slip, yaw, flags, daze = 0, boosts = 0, boostT = 0, h = 0, vy = 0, oil = 0, oils = 0, att = 0, attV = 0, rubShow = 0, tT = 0, tW = 0] = a;
  Object.assign(k, { id, s, d, psi, v, steer, brake, tip, fallen, ghost, slip, yaw, daze, boosts, boostT, h, vy, oil, oils, att, attV, rubShow, boostHeld: flags & 32 ? 1 : 0,
    tuck: flags & 1 ? 1 : 0, finished: !!(flags & 2), fallSide: flags & 4 ? 1 : -1, assist: !!(flags & 8), balloon: flags & 16 ? 1 : 0, out: flags & 64 ? 1 : 0, wall: flags & 128 ? 1 : 0, fly: flags & 256 ? 1 : 0, burst: (flags >> 9) & 15, crash: flags & 8192 ? 1 : 0 });
  if (!k.tyT) { k.tyT = [0, 0, 0, 0]; k.tyW = [0, 0, 0, 0]; }
  unnib(tT, k.tyT); unnib(tW, k.tyW);
  return k;
}
