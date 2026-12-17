// Track definitions: plain data, no rendering code (the server uses these too).
// A track is a list of control points (x, z), a grade function (slope at distance s along the track) and a few options.

// Build control points by "driving" a turtle: S = straight (metres), R / L = turn right / left by degrees at a given radius (metres).
// The turtle starts at the origin heading down the hill (-z), like the first track.
// ease (v1.48): turns of 90 degrees or more get a spiral lead-in and lead-out (curvature rises and falls in a straight line over up to 28 m)
// instead of jumping from straight to full curve. The tightest radius stays the same; the turn is a little longer and sweeps a little wider.
export const easeLen = (a, r) => Math.min(28, r, (a * Math.PI / 180) * 0.6 * r); // length of each spiral (0.6 of the arc at most)
function turtle(cmds, step = 5, ease = false, minA = 90) { // minA: the smallest turn (degrees) that gets a spiral lead-in
  const pts = [[0, 0]]; let x = 0, z = 0, h = 0;
  for (const [c, a, r] of cmds) {
    if (c === 'S') {
      const n = Math.max(1, Math.round(a / 20)), dx = Math.sin(h), dz = -Math.cos(h);
      for (let i = 1; i <= n; i++) pts.push([x + dx * a * i / n, z + dz * a * i / n]);
      x += dx * a; z += dz * a;
    } else if (ease && a >= minA) {
      const sg = c === 'R' ? 1 : -1, ang = a * Math.PI / 180, km = 1 / r, Lt = easeLen(a, r), La = ang * r - Lt; // La: the stretch at full curvature
      for (const [len, k0, k1] of [[Lt, 0, km], [La, km, km], [Lt, km, 0]]) {
        const n = Math.max(1, Math.ceil(len / 3));
        for (let i = 0; i < n; i++) {
          const dl = len / n, kk = k0 + (k1 - k0) * (i + 0.5) / n, hm = h + sg * kk * dl / 2;
          x += Math.sin(hm) * dl; z -= Math.cos(hm) * dl; h += sg * kk * dl; pts.push([x, z]);
        }
      }
    } else {
      const sg = c === 'R' ? 1 : -1, ang = a * Math.PI / 180, n = Math.max(2, Math.ceil(r * ang / step));
      const cx = x + sg * r * Math.cos(h), cz = z + sg * r * Math.sin(h);
      for (let i = 1; i <= n; i++) { const h2 = h + sg * ang * i / n; pts.push([cx - sg * r * Math.cos(h2), cz - sg * r * Math.sin(h2)]); }
      h += sg * ang; x = pts[pts.length - 1][0]; z = pts[pts.length - 1][1];
    }
  }
  return pts;
}
const rep = (n, seq) => Array.from({ length: n }, () => seq).flat();
// Closest the road comes to itself (ignoring stretches less than 150 m apart along it), from the control polygon
export function minSeparation(pts, step = 4, cell = 30) {
  const d = []; let along = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); for (let k = 0; k < n; k++) d.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, along + L * k / n]); along += L; }
  const grid = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < d.length; i++) { const k = key(d[i][0], d[i][1]); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  let best = Infinity;
  for (let i = 0; i < d.length; i++) {
    const cx = Math.floor(d[i][0] / cell), cz = Math.floor(d[i][1] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get(`${cx + dx},${cz + dz}`) || []) {
      if (Math.abs(d[j][2] - d[i][2]) < 150) continue;
      best = Math.min(best, Math.hypot(d[i][0] - d[j][0], d[i][1] - d[j][1]));
    }
  }
  return best;
}
// Track 1 (the original): hand-placed points
const HILLSIDE = [[0,0],[0,-60],[5,-130],[30,-190],[75,-220],[120,-215],[150,-190],[155,-155],[135,-130],[95,-125],[55,-110],[30,-80],[35,-45],[65,-30],[110,-35],[160,-40],[200,-20],[215,20],[195,55],[150,60],[100,70],[60,100],[55,150],[75,190],[120,205],[180,200],[230,190]];

// Long Haul: four long lanes joined by wide turns, with gentle wiggles on the straights (about 3.4 km)
const LONG_HAUL = turtle([
  ['S', 90],
  ...rep(2, [['R', 25, 140], ['L', 50, 140], ['R', 25, 140], ['S', 80]]),
  ['R', 180, 55],
  ...rep(2, [['L', 25, 140], ['R', 50, 140], ['L', 25, 140], ['S', 80]]),
  ['L', 180, 55],
  ...rep(2, [['R', 25, 140], ['L', 50, 140], ['R', 25, 140], ['S', 80]]),
  ['R', 180, 55],
  ...rep(2, [['L', 25, 140], ['R', 50, 140], ['L', 25, 140], ['S', 80]]),
  ['S', 60],
]);

// Razor: about the same length as the first track, but built from hairpins and tight chicanes (radius 16 to 22 m)
const RAZOR = turtle([
  ['S', 80],
  ['R', 180, 16], ['S', 50], ['L', 70, 22], ['R', 70, 22], ['S', 40],
  ['L', 180, 16], ['S', 40], ['R', 70, 20], ['L', 70, 20], ['S', 70],
  ['R', 180, 16], ['S', 60], ['L', 90, 18], ['R', 90, 18], ['S', 40],
  ['L', 180, 16], ['S', 50], ['R', 70, 22], ['L', 70, 22], ['S', 50],
  ['R', 180, 16], ['S', 60], ['L', 70, 20], ['R', 70, 20], ['S', 60],
  ['L', 180, 16], ['S', 90],
]);

// Slalom: long esses that tighten as you go down (radius 95 m down to 30 m)
const SLALOM = turtle([
  ['S', 90],
  ...[95, 88, 80, 72, 64, 56, 48, 42, 36, 30].flatMap((r, i) => [[i % 2 ? 'L' : 'R', 70, r], [i % 2 ? 'R' : 'L', 70, r]]),
  ['S', 60],
]);

// ---- Hillside, longer versions: each one is its own drawn route (not a stitched copy), so the slope and corners are designed end to end ----
const ess = (a, r) => [['R', a, r], ['L', 2 * a, r], ['R', a, r]];
const essL = (a, r) => [['L', a, r], ['R', 2 * a, r], ['L', a, r]];
// Switchback builder. Hairpins always alternate right / left, so the road keeps stepping sideways and never doubles back onto itself.
// Each lane is [hairpin radius before it, straight metres, optional wiggle [angle, radius]]. A wiggle always bends toward the previous lane
// (so it is only given where the hairpin radius leaves room) and the lane before a wiggly lane stays straight.
const SWING = { 25: 0.183, 30: 0.268, 35: 0.361, 40: 0.468 }; // sideways swing of a wiggle, per metre of its radius
const SCALE_4K = 0.6747, SCALE_7K = 0.5665; // lane lengths: tuned so the finish lines are at 4,000 m and 7,000 m
function switchbacks(lanes, first = 90, scale = 1) {
  const cmds = [['S', first]]; let down = true, right = true;
  for (const [r, len0, a] of lanes) {
    const len = len0 * scale;
    cmds.push([right ? 'R' : 'L', 180, r]); right = !right; down = !down;
    if (a) { const rr = Math.min(120, (2 * r - 28) / SWING[a]); cmds.push(['S', len / 2], ...(down ? essL : ess)(a, rr), ['S', len / 2]); } else cmds.push(['S', len]);
  }
  return turtle(cmds, 5, true); // hairpins (90 degrees and more) get their spiral lead-in; the small wiggles stay plain arcs (easing them swings the lanes too close together)
}
// Switchback Ridge (4 km): three acts. Flowing lanes, then tighter hairpins, then a chicane-heavy finish.
const HILL4K = switchbacks([
  [34, 200], [30, 120, 25], [30, 190], [28, 100, 30], [26, 170], [24, 100, 35], [24, 160],
  [22, 100, 40], [22, 150], [20, 100, 40], [20, 140], [19, 100, 40], [19, 130], [18, 90, 40], [18, 120], [18, 80, 40], [18, 120],
], 90, SCALE_4K);
// Grand Descent (7 km): five acts, wide at the top and tightest near the bottom
const HILL7K = switchbacks([
  [40, 220], [36, 120, 25], [36, 210], [34, 110, 30], [32, 200], [30, 110, 35], [30, 190], [28, 100, 35], [28, 180],
  [26, 100, 40], [26, 170], [24, 100, 40], [24, 160], [22, 90, 40], [22, 150], [22, 90, 40], [22, 140],
  [20, 90, 40], [20, 140], [20, 80, 40], [20, 130], [19, 80, 40], [19, 120], [19, 80, 40], [19, 120],
  [18, 80, 40], [18, 110], [18, 80, 40], [18, 110], [18, 80, 40], [18, 110],
], 90, SCALE_7K);
const hill = (s) => (s < 40 ? 0.05 : 0.075 + 0.035 * Math.sin(s / 110) + 0.02 * Math.sin(s / 37));
// longer versions get a little steeper act by act (never flattened: no constant terminal speed)
const hillAct = (act) => (s) => hill(s) + 0.012 * Math.min(3, Math.floor(s / act));

// ---- Straight Drop: one dead-straight line, all the interest is in the slope ----
// Misty Pass (v1.50): modelled on a real hillside gravity-kart run. Forest straights and sweepers, a long banked bend over a steel-railed bridge,
// a hairpin round a pole with a warning sign, and a last run down to the finish gate. The wiggle of the road is the same everywhere; only the look changes.
const MISTY = turtle([
  ['S', 140], ['R', 60, 70], ['S', 80], ['L', 100, 55], ['S', 60],
  ['R', 150, 42],
  ['S', 90], ['L', 70, 60], ['R', 70, 60], ['S', 120],
  ['L', 170, 34],
  ['S', 110], ['R', 80, 55], ['L', 40, 90], ['S', 150], ['R', 120, 48], ['S', 100], ['L', 60, 70], ['S', 160],
], 5, true);
const STRAIGHT = [[0, 0], [0, -1800]];
// 1x slope: steep drops and flats joined by sudden changes, repeating every 160 m
const drop = (s) => { if (s < 60) return 0.05; const p = (s - 60) % 160; return p < 55 ? 0.15 : p < 85 ? 0.005 : p < 120 ? 0.1 : 0.03; };
// Long Straight Drops (v1.50): each is its own designed run of slope "chapters", ending in one steady plunge (no stitching, no length toggle)
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SEAM = 0.07; // every chapter blends through this medium slope at its seams
const CH = {
  steps: (p) => drop(p + 60),                                                         // the original drops and flats
  chute: (p) => 0.12 + 0.025 * Math.sin(p / 150),                                     // fast and steady
  wash: (p) => 0.085 + 0.05 * Math.sin((p * 2 * Math.PI) / 70),                       // washboard: quick ripples
  cliff: (p, L) => 0.05 + 0.13 * sstep(0.5 * L, 0.5 * L + 100, p) * (1 - sstep(0.64 * L, 0.64 * L + 100, p)), // a long easy run, then a plunge
  rollers: (p) => 0.09 + 0.06 * Math.sin(p / 120) + 0.015 * Math.sin(p / 31),         // big swells
  plunge: (p) => 0.07 + 0.1 * sstep(0, 300, p),                                       // the last stretch: one steady fall to the line
};
const chapters = (parts) => { // parts: [name, metres] after the 60 m start; they must add up to the route length minus 60
  const at = []; let a = 60; for (const [c, len] of parts) { at.push([a, a + len, c]); a += len; }
  return (s) => {
    if (s < 60) return 0.05;
    for (const [a0, b0, c] of at) if (s < b0) {
      const p = s - a0, L = b0 - a0, g = CH[c](p, L), w = Math.min(sstep(0, 90, p), c === 'plunge' ? 1 : 1 - sstep(L - 90, L, p));
      return SEAM + (g - SEAM) * w;
    }
    return 0.17;
  };
};
const line = (m) => [[0, 0], [0, -(m + 45)]]; // the finish line sits 45 m before the end of the drawn road
const DROP_5K = chapters([['steps', 900], ['chute', 1000], ['wash', 800], ['cliff', 1300], ['plunge', 940]]);
const DROP_8K = chapters([['steps', 900], ['chute', 1100], ['wash', 800], ['cliff', 1400], ['rollers', 1400], ['wash', 600], ['steps', 800], ['plunge', 940]]);
const DROP_12K = chapters([['steps', 900], ['chute', 1100], ['wash', 800], ['cliff', 1400], ['rollers', 1400], ['steps', 700], ['chute', 900], ['wash', 800], ['cliff', 1500], ['rollers', 1200], ['wash', 600], ['plunge', 640]]);

// ---- Launch maps: fast straights into tight corners. Brake hard and early, or the outside of the corner throws you into the air ----
// A route builder that also reports which stretches are corners, so the slope can be steep on the straights and easy in the corners.
function route(cmds) {
  const marks = []; let s = 0;
  for (const [c, a, r] of cmds) { const L = c === 'S' ? a : r * a * Math.PI / 180; marks.push([s, s + L, c !== 'S']); s += L; }
  return { ctrl: turtle(cmds), marks, length: s };
}
const launchGrade = (marks, steep, easy) => (s) => {
  if (s < 60) return 0.05;
  for (const [a, b, corner] of marks) if (s >= a && s < b) {
    if (corner) return easy;
    return Math.min(steep, easy + (steep - easy) * Math.min(1, (s - a) / 25)); // each straight steepens quickly after its corner
  }
  return easy;
};
const LAUNCH_A = route([
  ['S', 220], ['R', 90, 26], ['S', 240], ['L', 110, 26], ['S', 230], ['R', 180, 24], ['S', 240], ['L', 90, 24],
  ['S', 260], ['R', 140, 24], ['S', 220], ['L', 180, 22], ['S', 200],
]);
const LAUNCH_B = route([
  ['S', 200], ['L', 100, 22], ['S', 210], ['R', 160, 20], ['S', 230], ['L', 90, 20], ['S', 190], ['R', 120, 19],
  ['S', 240], ['L', 180, 18], ['S', 200], ['R', 90, 18], ['S', 220], ['L', 140, 17], ['S', 180],
]);

export const TRACKS = [
  { name: 'Hillside', blurb: 'banked hairpins', ctrl: HILLSIDE, grade: hill, minGrade: 0.03, smooth: 8 },
  { name: 'Long Haul', blurb: 'a marathon of long wiggly lanes', ctrl: LONG_HAUL, grade: (s) => 0.055 + 0.02 * Math.sin(s / 170) + 0.012 * Math.sin(s / 53) + (s < 60 ? -0.01 : 0), minGrade: 0.03, smooth: 8 },
  { name: 'Razor', blurb: 'hairpins and tight chicanes', ctrl: RAZOR, jumps: 0, grade: (s) => (s < 60 ? 0.05 : 0.085 + 0.015 * Math.sin(s / 70)), minGrade: 0.04, smooth: 8 },
  { name: 'Straight Drop', blurb: 'dead straight, with sudden drops and flats', ctrl: STRAIGHT, grade: drop, minGrade: 0.005, smooth: 5, abreast: 4 }, // v1.67.4: launches like the other maps now (Yash wants the air); v1.66 had kept its old jumps
  { name: 'Slalom', blurb: 'fast esses that tighten', ctrl: SLALOM, grade: (s) => (s < 60 ? 0.05 : 0.09 + 0.012 * Math.sin(s / 90)), minGrade: 0.04, smooth: 8 },
  { name: 'Launch Pad', blurb: 'brake late and you fly off the outside', ctrl: LAUNCH_A.ctrl, grade: launchGrade(LAUNCH_A.marks, 0.14, 0.05), minGrade: 0.04, smooth: 10, launch: true, jumps: 0 },
  { name: 'Skyfall', blurb: 'faster, tighter, higher', ctrl: LAUNCH_B.ctrl, grade: launchGrade(LAUNCH_B.marks, 0.17, 0.05), minGrade: 0.04, smooth: 10, launch: true, jumps: 0 },
  // v1.50: the long routes are their own maps (they used to be 3x / 5x / 10x buttons). Ids 7 to 11, so saved settings and progress keep working.
  { name: 'Switchback Ridge', blurb: 'four kilometres of banked hairpins, tighter act by act', ctrl: HILL4K, grade: hillAct(1300), minGrade: 0.03, smooth: 8, jumps: 8 },
  { name: 'Grand Descent', blurb: 'seven kilometres of switchbacks in five acts', ctrl: HILL7K, grade: hillAct(1600), minGrade: 0.03, smooth: 8, jumps: 12 },
  { name: 'Sheer Drop', blurb: '5 km dead straight: steps, chutes, washboard and a cliff', ctrl: line(5000), grade: DROP_5K, minGrade: 0.005, smooth: 5, abreast: 4, jumps: 6 , jumpKick: 0 },
  { name: 'Free Fall', blurb: '8 km dead straight, nine kinds of slope', ctrl: line(8000), grade: DROP_8K, minGrade: 0.005, smooth: 5, abreast: 4, jumps: 9 , jumpKick: 0 },
  { name: 'Terminal Velocity', blurb: '12 km dead straight: the longest fall', ctrl: line(12000), grade: DROP_12K, minGrade: 0.005, smooth: 5, abreast: 4, jumps: 13 , jumpKick: 0 },
  { name: 'Misty Pass', blurb: 'forest run with a steel bridge, warning poles and a hairpin', ctrl: MISTY, grade: (s) => (s < 50 ? 0.05 : 0.082 + 0.018 * Math.sin(s / 120) + 0.01 * Math.sin(s / 41)), minGrade: 0.04, smooth: 8, jumps: 0,
    bridge: [[470, 650]], // the steel-railed bridge: green deck, cable railing instead of the green boards (drawn by the client; the road and walls underneath are the same)
    scenery: [ // [kind, metres along the road, side: 1 / -1, or 'out' / 'in' for outside / inside of the bend there, text]; all of it stands beside the road, outside the walls
      ['tree', 150, 'out'], ['sign', 215, -1, 'SLOW DOWN'], ['tree', 345, 'out'], ['diamond', 405, 1, 'No TREEsome'], ['tree', 440, -1],
      ['post', 705, 'out', "DON'T GET HURT"], ['planter', 760, 1], ['tree', 905, -1], ['post', 975, 'out', "DON'T GET HURT"], ['tree', 1040, 'out'], ['planter', 1130, 'out'],
      ['diamond', 1370, -1, 'No TREEsome'], ['tree', 1230, 'out'], ['post', 1525, 'out', "DON'T GET HURT"], ['tree', 1700, 'out'], ['planter', 1810, -1],
    ] },
  { name: 'Endless Slope', blurb: '10 km dead straight on one constant slope: no bumps, no flats, the speed just keeps building', ctrl: line(10000), grade: () => 0.09, minGrade: 0.05, smooth: 5, abreast: 4, jumps: 0 },
  { name: 'Endless Plunge', blurb: '10 km dead straight on one constant steep slope: a 2,000 m fall, speed building all the way', ctrl: line(10000), grade: () => 0.2, minGrade: 0.05, smooth: 5, abreast: 4, jumps: 0 },
  { name: 'Cliff Run', blurb: '8 km dead straight on one constant 50% slope: a 4,000 m fall', ctrl: line(8000), grade: () => 0.5, minGrade: 0.05, smooth: 5, abreast: 4, jumps: 0 },
];
export const TRACK_COUNT = TRACKS.length;
export const ALL_LENGTHS = [1]; // (v1.50: no more length buttons; the plumbing stays so old saves and rooms still load)
export const lengthsOf = () => [1];
export const defFor = (id) => TRACKS[id] || TRACKS[0];
