// Track definitions: plain data, no rendering code (the server uses these too).
// A track is a list of control points (x, z), a grade function (slope at distance s along the track) and a few options.

// Build control points by "driving" a turtle: S = straight (metres), R / L = turn right / left by degrees at a given radius (metres).
// The turtle starts at the origin heading down the hill (-z), like the first track.
function turtle(cmds, step = 5) {
  const pts = [[0, 0]]; let x = 0, z = 0, h = 0;
  for (const [c, a, r] of cmds) {
    if (c === 'S') {
      const n = Math.max(1, Math.round(a / 20)), dx = Math.sin(h), dz = -Math.cos(h);
      for (let i = 1; i <= n; i++) pts.push([x + dx * a * i / n, z + dz * a * i / n]);
      x += dx * a; z += dz * a;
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
// Chain copies of a layout end to end; each copy is turned to carry on in the direction the last one finished
const heading = (a, b) => Math.atan2(b[0] - a[0], -(b[1] - a[1])); // 0 = down the hill (-z)
function chain(pts, times) {
  const out = pts.slice(), h0 = heading(pts[0], pts[1]);
  for (let c = 1; c < times; c++) {
    const r = heading(out[out.length - 2], out[out.length - 1]) - h0, [ex, ez] = out[out.length - 1], cr = Math.cos(r), sr = Math.sin(r);
    for (let i = 1; i < pts.length; i++) { const u = pts[i][0] - pts[0][0], w = pts[0][1] - pts[i][1]; out.push([ex + u * cr + w * sr, ez - (w * cr - u * sr)]); }
  }
  return out;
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

// Straight Drop: one dead-straight 1.5 km line; all the interest is in the slope
const STRAIGHT = [[0, 0], [0, -1800]];

// Slalom: long esses that tighten as you go down (radius 95 m down to 30 m)
const SLALOM = turtle([
  ['S', 90],
  ...[95, 88, 80, 72, 64, 56, 48, 42, 36, 30].flatMap((r, i) => [[i % 2 ? 'L' : 'R', 70, r], [i % 2 ? 'R' : 'L', 70, r]]),
  ['S', 60],
]);

const hill = (s) => (s < 40 ? 0.05 : 0.075 + 0.035 * Math.sin(s / 110) + 0.02 * Math.sin(s / 37));
// Straight Drop slope: steep drops and flat stretches joined by sudden changes, repeating every 160 m
const drop = (s) => { if (s < 60) return 0.05; const p = (s - 60) % 160; return p < 55 ? 0.15 : p < 85 ? 0.005 : p < 120 ? 0.1 : 0.03; };

export const TRACKS = [
  { name: 'Hillside', blurb: 'banked hairpins', ctrl: HILLSIDE, grade: hill, minGrade: 0.03, smooth: 8 },
  { name: 'Long Haul', blurb: 'a marathon of long wiggly lanes', ctrl: LONG_HAUL, grade: (s) => 0.055 + 0.02 * Math.sin(s / 170) + 0.012 * Math.sin(s / 53) + (s < 60 ? -0.01 : 0), minGrade: 0.03, smooth: 8 },
  { name: 'Razor', blurb: 'hairpins and tight chicanes', ctrl: RAZOR, grade: (s) => (s < 60 ? 0.05 : 0.085 + 0.015 * Math.sin(s / 70)), minGrade: 0.04, smooth: 8 },
  { name: 'Straight Drop', blurb: 'dead straight, with sudden drops and flats', ctrl: STRAIGHT, grade: drop, minGrade: 0.005, smooth: 2, abreast: 4 },
  { name: 'Slalom', blurb: 'fast esses that tighten', ctrl: SLALOM, grade: (s) => (s < 60 ? 0.05 : 0.09 + 0.012 * Math.sin(s / 90)), minGrade: 0.04, smooth: 8 },
  { name: 'Hillside 3x', blurb: 'the first track, three times over', ctrl: chain(HILLSIDE, 3), grade: hill, minGrade: 0.03, smooth: 8 },
];
export const TRACK_COUNT = TRACKS.length;
