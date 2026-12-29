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

// ---- Ski Flying (v1.70.0): snow, five ski jumps with a landing slope shaped like a real ski-flying hill ----
// Everything here is plain numbers. A jump unit is: link (twisty) -> in-run (steep, builds speed) -> take-off table (11 degrees) -> flight (5.5 s at the
// design speed, gravity in the air only 35%) -> landing slope (follows the flight path, steepens to 36 degrees) -> flat run-out -> short counter-slope.
// The landing slope is computed from the flight itself (the same drag and gravity the sim uses), so a kart at the design speed comes down parallel to it.
export const SKI = { airG: 0.35, rollSnow: 0.04, tableG: 0.19, capG: 0.73, designT: 5.2, vLink: 19, vTarget: 26.5, cross: 0.18, linkG: 0.07, pop: 0, vLip: 0, K: 0, jumps: [], zones: [] };
const POP = 1.8; // m/s pushed up off the end of the take-off table
const ENTRY = 70; // metres of curved entry from the link into the in-run: a crest, so it must be gentle or the kart leaves the road there
const SKI_G = 9.81, SKI_C = 0.0011, SKI_SLOPE = 1.3; // gravity, air drag, default Tuning slope (what the sim uses)
function skiFlight(v0, pop, T, dtF = 0.005, airG = SKI.airG) { // lip at (0,0): path of a kart leaving at v0 with the table's downward speed plus the pop; returns x(t), y(t), slope arrays up to T
  let x = 0, y = 0, vx = v0, vy = -SKI.tableG * v0 + pop; const X = [0], Y = [0], S = [SKI.tableG - pop / v0];
  for (let t = 0; t < T; t += dtF) { vx -= SKI_C * vx * vx * dtF; vy -= SKI_G * airG * dtF; x += vx * dtF; y += vy * dtF; X.push(x); Y.push(y); S.push(-vy / vx); }
  return { X, Y, S };
}
const ssm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function skiBuild() {
  // 1. lip speed: coast down the in-run from the link speed until the design speed is reached (1D version of the sim's own sums)
  const gIn = 0.5; let v = SKI.vLink, L = 0;
  const acc = (g, vv) => SKI_G * g * SKI_SLOPE - SKI.rollSnow * SKI_G - SKI_C * vv * vv;
  for (let s = 0; s < ENTRY; s += 0.5) { const g = SKI.linkG + (gIn - SKI.linkG) * ssm(s / ENTRY); v = Math.sqrt(Math.max(1, v * v + 2 * acc(g, v) * 0.5)); } // the curved entry
  while (v < SKI.vTarget && L < 200) { v = Math.sqrt(v * v + 2 * acc(gIn, v) * 0.5); L += 0.5; }
  const inRun = L, TABLE = 9, TRANS = 15; // the transition to the table is steep -> table, so it only adds a little
  for (let s = 0; s < TRANS + TABLE; s += 0.5) { const g = gIn + (SKI.tableG - gIn) * ssm(s / TRANS); v = Math.sqrt(Math.max(1, v * v + 2 * acc(g, v) * 0.5)); }
  SKI.vLip = v;
  // 2. the pop that makes the path as steep as the landing slope at the design time
  // 2. the push off the lip is fixed (POP); the air gravity is solved so that at the design time the path is as steep as the landing slope plus the crossing angle
  SKI.pop = POP; let lo = 0.15, hi = 1, f;
  for (let i = 0; i < 40; i++) { const gA = (lo + hi) / 2; f = skiFlight(v, POP, SKI.designT, 0.005, gA); if (f.S[f.S.length - 1] > SKI.capG + SKI.cross) hi = gA; else lo = gA; }
  SKI.airG = (lo + hi) / 2;
  f = skiFlight(v, SKI.pop, SKI.designT + 3); const iK = Math.round(SKI.designT / 0.005); SKI.K = f.X[iK];
  // clearance of the surface below the path: starts at 0 matching the table (slope pop/v), comes back to 0 at K crossing it at a small angle (cross)
  const K = SKI.K, a1 = K * SKI.pop / v, a3 = a1 - K * SKI.cross, a2 = -2 * a1 + K * SKI.cross;
  // 3. grade after the lip, 1 m apart: surface = path - clearance up to K, then hold the steepest slope, flatten, counter-slope, back to the link
  const HOLD = 90, FLAT = 100, g = [];
  const yAt = (x) => { const i = Math.min(f.X.length - 2, Math.max(0, f.X.findIndex((q) => q >= x))); const a = f.X[i], b = f.X[i + 1], w = b > a ? (x - a) / (b - a) : 0; return f.Y[i] + (f.Y[i + 1] - f.Y[i]) * w; };
  const surf = (x) => { const u = x / K; return yAt(x) - (a1 * u + a2 * u * u + a3 * u * u * u); };
  for (let x = 0; x < K; x++) g.push(-(surf(x + 1) - surf(x)));
  const gK = g[g.length - 1], cap = Math.min(SKI.capG, gK);
  for (let x = 0; x < HOLD; x++) g.push(cap + (gK - cap) * (1 - x / HOLD));
  for (let x = 0; x < FLAT; x++) g.push(SKI.linkG + (cap - SKI.linkG) * (1 - ssm(x / FLAT))); // never flat or uphill: a stopped kart can always roll on
  // 4. the take-off side: link -> in-run (curved entry) -> in-run -> table
  const pre = [];
  for (let s = 0; s < ENTRY; s++) pre.push(SKI.linkG + (gIn - SKI.linkG) * ssm((s + 0.5) / ENTRY));
  for (let s = 0; s < inRun; s++) pre.push(gIn);
  for (let s = 0; s < TRANS; s++) pre.push(gIn + (SKI.tableG - gIn) * ssm((s + 0.5) / TRANS));
  for (let s = 0; s < TABLE; s++) pre.push(SKI.tableG);
  return { pre, post: g, lipAt: pre.length };
}
const SKI_UNIT = skiBuild();
const SKI_LINKS = [ // twisty stretches between the jumps (net heading change zero), a little tighter each time
  [['S', 170], ['R', 60, 80], ['S', 60], ['L', 120, 70], ['S', 50], ['R', 60, 80], ['S', 140]],
  [['S', 170], ['L', 70, 70], ['S', 40], ['R', 140, 60], ['S', 40], ['L', 70, 70], ['S', 150]],
  [['S', 170], ['R', 90, 65], ['S', 40], ['L', 150, 60], ['S', 30], ['R', 60, 65], ['S', 160]],
  [['S', 170], ['L', 60, 70], ['R', 120, 60], ['L', 60, 70], ['S', 50], ['R', 90, 60], ['L', 90, 60], ['S', 150]],
];
function skiRoute() {
  const zone = SKI_UNIT.pre.length + SKI_UNIT.post.length, cmds = [['S', 200 + zone + 20]], jumps = [], zones = []; // 200 m of start (steeper, so the first jump is entered at the same speed as the others), then the first unit
  let at = 200; const grade = new Float32Array(6600).fill(0.07); for (let i = 0; i < 200; i++) grade[i] = 0.12 * (1 - ssm((i - 150) / 50) * 0.42);
  const put = (s0f) => { // lay one jump unit that starts at s0
    const s0 = Math.round(s0f);
    SKI_UNIT.pre.forEach((g, i) => { grade[s0 + i] = g; }); const lip = s0 + SKI_UNIT.lipAt; jumps.push(lip); zones.push([s0, s0 + zone]);
    SKI_UNIT.post.forEach((g, i) => { grade[lip + i] = g; });
  };
  put(at); at += zone;
  let s = at + 20;
  for (let u = 1; u < 5; u++) {
    const link = SKI_LINKS[u - 1]; cmds.push(...link); const L = link.reduce((a, [c, x, r]) => a + (c === 'S' ? x : r * x * Math.PI / 180), 0); s += L;
    cmds.push(['S', zone + 20]); put(s); s += zone + 20;
  }
  cmds.push(['S', 150]); // after the fifth run-out: the finish straight
  return { ctrl: turtle(cmds), grade, jumps, zones, length: s + 150 };
}
const SKI_ROUTE = skiRoute();
SKI.jumps = SKI_ROUTE.jumps; SKI.zones = SKI_ROUTE.zones;

export const TRACKS = [
  // v1.82.0: karts reach Hillside's jump at 50-60 km/h, after two bends, and it needs about 66 to leave the ground, so nobody ever flew. A low ramp
  // (kicker: metres long, metres high) now stands at the take-off point. The road itself is unchanged. landMax: a bad landing costs at most a quarter of the speed here.
  { name: 'Hillside', blurb: 'banked hairpins', ctrl: HILLSIDE, grade: hill, minGrade: 0.03, smooth: 8, jumpKick: 0, kicker: { L: 5, H: 0.45 }, landMax: 0.25 },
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
  { name: 'Ski Flying', blurb: 'five ski jumps on snow: fly 5 seconds, land on the slope', ctrl: SKI_ROUTE.ctrl, grade: (s) => SKI_ROUTE.grade[Math.round(s)] ?? 0.05, minGrade: -0.3, smooth: 0, exact: true, halfW: 7, abreast: 4, jumps: 0, jumpKick: 0, snow: true, airG: SKI.airG, lipPop: 0, skiJumps: SKI_ROUTE.jumps },
];
export const TRACK_COUNT = TRACKS.length;
export const ALL_LENGTHS = [1]; // (v1.50: no more length buttons; the plumbing stays so old saves and rooms still load)
export const lengthsOf = () => [1];
export const defFor = (id) => TRACKS[id] || TRACKS[0];
