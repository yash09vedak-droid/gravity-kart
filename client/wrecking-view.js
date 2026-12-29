// Wrecking Run on screen (course 2 of the Hexagon Gauntlet): gantries over the path, foam wrecking balls on ropes,
// the attackers' narrow ramps and platforms over the big pool (metal frames wrapped in multicolour foam), and the attackers.
// The rules live in shared/wrecking.js; client/bridge.js runs the match and the runner.
import * as THREE from 'three';
import { midAt, halfAt } from '../shared/bridge.js';
import { station, ballPos, crossing, stationSide, walkways } from '../shared/wrecking.js';

const FOAM = ['#ff4fa3', '#29d3ff', '#ffd23a', '#7cff5a', '#ff8a2a', '#a66bff']; // bright foam colours

let OFF = 0; // v1.55.1: in the Dunk Dash lap this course is built straight after the bridge, OFF metres further on
const W = (s, x, y) => new THREE.Vector3(x, y, -(s + OFF)); // same mapping as client/bridge.js

function stripeTex() { // red and white foam stripes
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff3b4e'; g.fillRect(0, i * 16, 64, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const TEASE_T = 1.8;
function deckTex() { // dark deck with yellow arrows toward the finish, 2 m per picture
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#3a4468'; g.fillRect(0, 0, 64, 96); g.fillStyle = '#454f77'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 48, 64, 3);
  g.strokeStyle = '#ffd23a'; g.lineWidth = 7; g.beginPath(); g.moveTo(18, 60); g.lineTo(32, 42); g.lineTo(46, 60); g.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ctx: { scene, makePerson, animPerson, nameTag, kick, low, players(), me() }
export function createWreckView(ctx) {
  const mats = {
    foam: new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.85 }), steel: new THREE.MeshLambertMaterial({ color: '#59607a' }),
    yellow: new THREE.MeshLambertMaterial({ color: '#ffc21a' }), rope: new THREE.MeshLambertMaterial({ color: '#e8d9b0' }),
    used: new THREE.MeshLambertMaterial({ color: '#7a7f93' }), mark: new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.75, depthWrite: false }),
  };
  const geo = { ball: null, rope: new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, -0.5, 0), mark: new THREE.RingGeometry(0.45, 0.62, 24).rotateX(-Math.PI / 2) };
  let v = null;
  function clear() {
    if (!v) return;
    ctx.scene.remove(v.group); for (const a of v.att.values()) ctx.scene.remove(a.who.group);
    v.group.traverse((o) => { if (o.geometry && !Object.values(geo).includes(o.geometry)) o.geometry.dispose(); }); v = null;
  }
  // off: where this course starts in the world; people: false draws the course only (seen ahead from the bridge)
  function build(B, off = 0, people = true) {
    clear(); OFF = off;
    const S = B.cfg, g = new THREE.Group(), low = ctx.low(), Y = S.PLAT_Y;
    geo.ball = geo.ball || new THREE.SphereGeometry(S.BALL_RW, low ? 12 : 22, low ? 8 : 14);
    // foam pieces are instanced (one draw call per shape), each with its own colour
    const pieces = { box: [], roll: [], ring: [] }; let ci = 0; const col = () => FOAM[ci++ % FOAM.length];
    const T = (s0, x, y, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(W(s0, x, y), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    const steel = (w, h, d, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.steel); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = !low; g.add(o); return o; };
    // a metal leg standing in the pool, wrapped in a stack of foam sleeves
    const leg = (s0, x, top) => { steel(0.16, top, 0.16, x, top / 2, -(s0 + OFF)); for (let y = 0.4; y < top - 0.3; y += 0.7) pieces.ring.push([T(s0, x, y + 0.3, 0, 1, 1, 1), col()]); };
    const w = walkways(S);
    // platforms: a metal frame with a thick foam mat and foam rolls round the edge
    for (const p of w.pads) {
      const z = -(p.s + OFF), h = p.h;
      steel(2 * h + 0.1, 0.12, 2 * h + 0.1, p.x, Y - 0.32, z);
      pieces.box.push([T(p.s, p.x, Y - 0.13, 0, 2 * h, 0.26, 2 * h), p.kind === 'start' ? '#ffffff' : col()]);
      for (const [ds, dx, ry] of [[h, 0, Math.PI / 2], [-h, 0, Math.PI / 2], [0, h, 0], [0, -h, 0]]) pieces.roll.push([T(p.s + ds, p.x + dx, Y + 0.02, ry, 1, 1, 2 * h), col()]);
      for (const [ds, dx] of [[h - 0.2, h - 0.2], [-h + 0.2, h - 0.2], [h - 0.2, -h + 0.2], [-h + 0.2, -h + 0.2]]) leg(p.s + ds, p.x + dx, Y - 0.38);
    }
    // ramps: a narrow metal beam, a foam deck in short coloured blocks, thin foam rolls along both edges, a leg every few metres
    for (const r of w.strips) {
      const ds = r.b.s - r.a.s, dx = r.b.x - r.a.x, len = Math.hypot(ds, dx), yaw = Math.atan2(dx, ds), n = Math.max(1, Math.round(len / 1.2));
      const midS = (r.a.s + r.b.s) / 2, midX = (r.a.x + r.b.x) / 2, ry = -yaw; // three.js turn for a sim heading
      steel(0.3, 0.22, len, midX, Y - 0.38, -(midS + OFF), ry);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, ss = r.a.s + ds * u, xx = r.a.x + dx * u, c = col();
        pieces.box.push([T(ss, xx, Y - 0.12, ry, S.RAMP_W, 0.22, len / n - 0.04), c]);
        for (const e of [-1, 1]) pieces.roll.push([T(ss - e * (dx / len) * S.RAMP_W / 2, xx + e * (ds / len) * S.RAMP_W / 2, Y + 0.0, ry, 0.6, 0.6, len / n - 0.05), FOAM[(ci + 2 + e) % FOAM.length]]); // thin rolls on both edges
      }
      for (let d = 2.5; d < len - 1; d += 3.5) { const u = d / len; leg(r.a.s + ds * u, r.a.x + dx * u, Y - 0.48); }
    }
    zigzag(g, S, low, leg);
    // gantries over the path: foam-wrapped posts in the pool, a striped foam beam, the anchor in the middle
    const balls = B.wballs.map((b) => {
      const st = station(S, b.k), postX = Math.abs(st.hx) + 3.3;
      for (const sx of [-1, 1]) leg(st.s + 0.9, sx * postX, st.ay + 0.4);
      for (let x = -postX; x < postX; x += 1.1) pieces.box.push([T(st.s + 0.9, x + 0.55, st.ay + 0.3, 0, 1.06, 0.45, 0.45), col()]);
      steel(0.12, 0.9, 0.12, 0, st.ay - 0.05, -(st.s + 0.45 + OFF));
      const ball = new THREE.Mesh(geo.ball, mats.foam); ball.castShadow = !low; g.add(ball);
      const rope = new THREE.Mesh(geo.rope, mats.rope); g.add(rope);
      return { ball, rope, anchor: W(st.s, 0, st.ay), spin: 0, sq: 0 };
    });
    const shapes = { box: new THREE.BoxGeometry(1, 1, 1), roll: new THREE.CylinderGeometry(0.16, 0.16, 1, low ? 6 : 10).rotateX(Math.PI / 2), ring: new THREE.CylinderGeometry(0.2, 0.2, 0.62, low ? 6 : 10) };
    const foamMat = new THREE.MeshLambertMaterial({ color: '#ffffff' }), c = new THREE.Color();
    for (const [k, list] of Object.entries(pieces)) {
      const im = new THREE.InstancedMesh(shapes[k], foamMat, list.length); im.castShadow = !low; im.receiveShadow = !low;
      list.forEach(([m, hex], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c.set(hex)); }); g.add(im);
    }
    const mark = new THREE.Mesh(geo.mark, mats.mark); mark.visible = false; g.add(mark);
    ctx.scene.add(g);
    const att = new Map();
    for (const a of people ? B.attackers : []) {
      const p = ctx.players()[a.id], who = ctx.makePerson(p.char, p.color), tag = ctx.nameTag(p.name, p.color);
      tag.position.set(0, 2.25, 0); tag.visible = a.id !== ctx.me(); who.group.add(tag); ctx.scene.add(who.group);
      att.set(a.id, { who, tag, lastS: a.s, face: 0, tz: 0, n: 0 });
    }
    v = { group: g, balls, mark, att, cross: new Map() };
  }
  // v1.83.0: the runner's zigzag path: one strip that slides left and right, a dark deck with bright edges and arrows, on foam-wrapped legs
  function zigzag(g, S, low, leg) {
    const s0 = OFF > 0 ? -4 : 0, cuts = [s0, ...S.ZIG.map(([s]) => s), S.L + (OFF > 0 ? 6 : 0)], hw = halfAt(S), D = S.DECK, sh = !low;
    const strip = (xa, xb, ya, yb, mat, cast) => { // a bar of the path from sideways xa to xb (from its middle), heights ya (bottom) to yb (top)
      const pos = [], uv = [], q = (a, b, c, d, u) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...[a, b, c, d][i]); uv.push(...u[i]); } };
      for (let i = 1; i < cuts.length; i++) { const a = cuts[i - 1], b = cuts[i], ma = midAt(S, a), mb = midAt(S, b), P = (s, m, x, y) => [m + x, y, -(s + OFF)], U = [[0, a / 2], [1, a / 2], [1, b / 2], [0, b / 2]];
        q(P(a, ma, xa, yb), P(a, ma, xb, yb), P(b, mb, xb, yb), P(b, mb, xa, yb), U); q(P(b, mb, xa, ya), P(b, mb, xb, ya), P(a, ma, xb, ya), P(a, ma, xa, ya), U);
        q(P(b, mb, xa, ya), P(a, ma, xa, ya), P(a, ma, xa, yb), P(b, mb, xa, yb), U); q(P(a, ma, xb, ya), P(b, mb, xb, ya), P(b, mb, xb, yb), P(a, ma, xb, yb), U); }
      const geo2 = new THREE.BufferGeometry(); geo2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo2.computeVertexNormals(); const m = new THREE.Mesh(geo2, mat); m.castShadow = cast && sh; m.receiveShadow = sh; g.add(m);
    };
    mats.deck ||= new THREE.MeshLambertMaterial({ map: deckTex() }); mats.edge ||= new THREE.MeshLambertMaterial({ color: '#ffd23a' });
    strip(-hw, hw, D - 0.3, D, mats.deck, true); for (const e of [-1, 1]) strip(e * hw - 0.06, e * hw + 0.06, D - 0.34, D + 0.05, mats.edge, false);
    for (const [s] of S.ZIG) leg(s, midAt(S, s), D - 0.3);
  }
  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function crossFor(S, aim, k) { const key = Math.round(aim * 20) + ':' + (k % 2); if (!v.cross.has(key)) v.cross.set(key, crossing(S, Math.round(aim * 20) / 20, k)); return v.cross.get(key); }
  function draw(B, dt, myAim) {
    if (!v) return;
    const S = B.cfg;
    B.wballs.forEach((b, i) => {
      const m = v.balls[i], st = station(S, b.k); let p = ballPos(S, b);
      if (b.state === 'up') { const u = Math.min(1, b.t / S.WINCH), e = u * u * (3 - 2 * u); p = { s: p.s + (st.s - p.s) * e, x: p.x * (1 - e), y: p.y + (st.ay - 0.9 - p.y) * e }; }
      m.ball.position.copy(W(p.s, p.x, p.y)); m.sq = Math.max(0, m.sq - dt * 5); m.ball.scale.setScalar(1 + 0.12 * m.sq);
      m.ball.material = b.state === 'up' ? mats.used : mats.foam;
      if (b.state === 'swing') { m.spin += dt * Math.hypot(...b.v) * 0.6; m.ball.rotation.set(m.spin * 0.3, 0, m.spin); }
      tmp.subVectors(m.ball.position, m.anchor); const l = tmp.length();
      m.rope.position.copy(m.anchor); m.rope.scale.set(1, Math.max(0.05, l - S.BALL_RW * 0.9), 1); m.rope.quaternion.setFromUnitVectors(up.clone().negate(), tmp.normalize());
    });
    // attackers: running on their ramps (or swimming after a slip), holding the ball with both hands on their platform
    for (const a of B.attackers) {
      const av = v.att.get(a.id); if (!av) continue; const who = av.who;
      who.group.position.copy(W(a.s, a.x, a.y));
      let d = -a.face - who.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); who.group.rotation.y += d * Math.min(1, dt * 12);
      const swim = a.state === 'swim';
      ctx.animPerson(who, dt, { speed: swim ? 0 : Math.hypot(a.vs, a.vx), air: a.air && !swim, vy: a.vy, steer: 0, falling: swim && a.y > 0.2 });
      av.tag.visible = a.id !== ctx.me() && (!ctx.camPos || ctx.camPos().distanceTo(who.group.position) > 3.5);
      who.group.visible = !(a.grace > 0 && Math.floor(a.grace * 10) % 2 === 1);
      if (a.state === 'hold' || a.state === 'grab') who.m.arms.forEach((arm, j) => { arm.rotation.x = -2.6; arm.rotation.z = (j ? -1 : 1) * 0.25; }); // both hands up on the ball
      else if (av.tz > 0 && !swim) teasePose(av, a, B, dt); else av.tz = 0;
    }
    // my aim: where my ball will cross the path (only I see it)
    const mine = B.attackers.find((a) => a.id === ctx.me());
    v.mark.visible = !!mine && mine.state === 'hold' && (B.phase === 'play' || B.phase === 'count');
    if (v.mark.visible) { const c = crossFor(S, myAim, mine.k); if (c) v.mark.position.copy(W(station(S, mine.k).s + c.ds, c.x, S.DECK + 0.03)); else v.mark.visible = false; }
  }
  // v1.83.0 the four teases, always done to the runner's face: 1 wave, 2 dance, 3 laugh, 4 turn round and wiggle. Slow enough not to flash (under 3 beats a second).
  function teasePose(av, a, B, dt) {
    av.tz = Math.max(0, av.tz - dt); const m = av.who.m, G = av.who.group, t = TEASE_T - av.tz, r = B.runner, k = Math.min(1, t * 6, av.tz * 6), beat = Math.sin(t * Math.PI * 2 * 2.2), [L, R] = m.arms;
    const face = -Math.atan2(r.x - a.x, r.s - a.s) + (av.n === 4 ? Math.PI : 0); let d = face - G.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); G.rotation.y += d * Math.min(1, dt * 20);
    if (av.n === 1) { R.rotation.set(0, 0, (2.5 + 0.45 * beat) * k); m.body.rotation.z += 0.08 * beat * k; }
    else if (av.n === 2) { m.body.rotation.z += 0.32 * beat * k; m.body.rotation.y += 0.45 * beat * k; L.rotation.z = (-1.6 - 1.1 * beat) * k; R.rotation.z = (1.6 - 1.1 * beat) * k; m.legs.forEach((l, i) => (l.rotation.x = (i ? 1 : -1) * 0.7 * beat * k)); G.position.y += 0.14 * Math.abs(beat) * k; }
    else if (av.n === 3) { m.body.rotation.x += (-0.28 + 0.16 * beat) * k; m.body.scale.y *= 1 + 0.07 * beat * k; L.rotation.set(-0.9 * k, 0, 0.5 * k); R.rotation.set(-0.9 * k, 0, -0.5 * k); }
    else { m.body.rotation.x += 0.5 * k; m.body.rotation.z += 0.42 * beat * k; L.rotation.z = -0.9 * k; R.rotation.z = 0.9 * k; }
  }
  function tease(id, n) { const av = v?.att.get(id); if (av) { av.tz = TEASE_T; av.n = n; } }
  function clack(...ks) { for (const k of ks) if (v?.balls[k]) v.balls[k].sq = 1; } // two balls met: both puff up for a moment
  // camera for an attacker: behind my ball while I hold it; otherwise a follow camera behind me, turned with the mouse (cam.yaw, cam.pitch)
  function camera(B, myAim, cam) {
    const S = B.cfg, a = B.attackers.find((q) => q.id === ctx.me()); if (!a) return null;
    // v1.55.1: the mouse turns the camera all the time, also while holding the ball (then it stands further back, to see the whole course)
    const hold = a.state === 'hold' || a.state === 'grab', dist = (v.dist = (v.dist ?? 6.5) + ((hold ? 6.5 : 4.6) - (v.dist ?? 6.5)) * 0.12);
    const y = a.state === 'swim' ? Math.max(a.y, 0.5) : a.y, f = [Math.cos(cam.yaw), Math.sin(cam.yaw)], back = dist * Math.cos(cam.pitch), up = 1.6 + dist * Math.sin(cam.pitch);
    return { want: W(a.s - f[0] * back, a.x - f[1] * back, y + up), look: W(a.s + f[0] * 3, a.x + f[1] * 3, y + 0.9) };
  }
  // which free ball is mine to run to next (for the hint)
  function nextFree(B) {
    const S = B.cfg, a = B.attackers.find((q) => q.id === ctx.me()); if (!a || a.state !== 'walk') return null;
    let best = null; for (const b of B.wballs) { if (b.state !== 'free' || stationSide(b.k) !== a.side) continue; const st = station(S, b.k); if (st.s < B.runner.s) continue; if (!best || Math.abs(st.s - a.s) < Math.abs(best.s - a.s)) best = st; }
    if (!best) return { d: null };
    const px = best.hx + best.side * 0.8; return { d: best.s - a.s, here: Math.hypot(best.s - a.s, px - a.x) < 1.3 };
  }
  function kickAttacker(id, kind) { const av = v?.att.get(id); if (av) ctx.kick(av.who.rig, kind); }
  return { build, clear, draw, camera, nextFree, kickAttacker, tease, clack };
}
