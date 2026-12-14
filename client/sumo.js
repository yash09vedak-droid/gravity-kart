// Bumper Sumo on screen: the arena, the bumper cars, the camera and the HUD. The rules and physics live in shared/arena.js.
import * as THREE from 'three';
import { SUMO, createArena, stepArena } from '../shared/arena.js';
import * as AR from './arena-art.js';
import { crazy } from './crazy.js';

const H = 1 / 120;
export function floorTex(icy) { // the painted arena floor (also used by the home screen's little rink)
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), m = 512;
  g.fillStyle = icy ? '#8fdcff' : '#e6edff'; g.fillRect(0, 0, 1024, 1024);
  if (icy) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; for (let i = 0; i < 140; i++) { const x = Math.random() * 1024, y = Math.random() * 1024, a = Math.random() * 6.28, l = 20 + Math.random() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } // frost scratches: you can see it's ice
  for (let r = 480; r > 0; r -= 60) { g.strokeStyle = r % 120 ? 'rgba(40,120,255,.35)' : 'rgba(255,70,120,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(m, m, r, 0, 7); g.stroke(); }
  g.fillStyle = '#f5c400'; g.beginPath(); g.arc(m, m, 70, 0, 7); g.fill();
  g.fillStyle = '#16191c'; g.font = '700 46px Bungee, Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BUMP!', m, m + 2);
  g.fillStyle = 'rgba(22,25,28,.55)'; g.font = '700 54px Bungee, Barlow, sans-serif'; g.fillText('CHAOS CLUB', m, m - 260); g.save(); g.translate(m, m + 260); g.rotate(Math.PI); g.fillText('BUMPY KARTS', 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ctx: { scene, camera, $, toast, input(), racers(n) -> [{ name, color, char, me }], riderFor(char, color) -> Object3D|null, sfx(name, ...args) (client/sfx.js), showWorld(on), quality() -> 'lite'|'low'|'medium'|'high', look(on) (indoor light and fog), onExit() }
export function createSumo(ctx) {
  const { scene, camera, $ } = ctx;
  let demo = false, demoT = 0, lastOpts = {}, net = null, A = null, R0 = SUMO.R0, me = -1, acc = 0, group = null, cars = [], info = [], zoneR = -1, stadium = null, zoneMesh = null, lineMesh = null, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camInit = false, shake = 0, bannerT = 0, said = { shrink: false }, lastHud = 0;

  // ---------- the arena ----------
  function buildArena() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R0 + 0.5, R0 - 1, 2.4, 72), new THREE.MeshLambertMaterial({ color: '#4a525a' })); base.position.y = -1.2; base.receiveShadow = true; g.add(base);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R0, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorTex(A.cfg.ICY), roughness: A.cfg.ICY ? 0.1 : 0.2, metalness: 0.05 })); floor.position.y = 0.01; floor.receiveShadow = true; g.add(floor);
    const edge = new THREE.Mesh(new THREE.RingGeometry(R0, R0 + 0.5, 72).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffb81c' })); edge.position.y = 0.012; edge.receiveShadow = true; g.add(edge); // one flat gold edge, flush with the platform (no raised kerb)
    if (AR.ready()) { stadium = AR.build({ R0, quality: ctx.quality?.() || 'low' }); g.add(stadium.group); } // the indoor stadium with the pool
    else { // props missing: the old field and pillars
      const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4f7a3a' })); ground.position.y = -26; g.add(ground);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 26, 8), new THREE.MeshLambertMaterial({ color: '#59616a' })); p.position.set(Math.sin(a) * (R0 - 3), -14, Math.cos(a) * (R0 - 3)); g.add(p); }
    }
    zoneMesh = new THREE.Mesh(new THREE.RingGeometry(R0 - 0.01, R0, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.42, depthWrite: false }));
    zoneMesh.position.y = 0.03; g.add(zoneMesh);
    lineMesh = new THREE.Mesh(new THREE.RingGeometry(R0 - 0.18, R0, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    lineMesh.position.y = 0.04; g.add(lineMesh);
    return g;
  }
  function setZone(R) { // the danger zone outside the shrinking ring, rebuilt only when it has moved enough to see
    if (Math.abs(R - zoneR) < 0.03) return; zoneR = R;
    zoneMesh.geometry.dispose(); zoneMesh.geometry = new THREE.RingGeometry(R, R0 + 0.01, 72).rotateX(-Math.PI / 2); zoneMesh.visible = R < R0 - 0.02;
    lineMesh.geometry.dispose(); lineMesh.geometry = new THREE.RingGeometry(Math.max(0.1, R - 0.18), R, 72).rotateX(-Math.PI / 2);
  }

  // ---------- a bumper car (faces -z, like the karts) ----------
  function roundRect(w, l, r) { const s = new THREE.Shape(), x = -w / 2, y = -l / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + l - r); s.quadraticCurveTo(x + w, y + l, x + w - r, y + l); s.lineTo(x + r, y + l); s.quadraticCurveTo(x, y + l, x, y + l - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
  const ext = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 }).rotateX(Math.PI / 2);
  const G = {
    bumper: (() => { const s = roundRect(1.75, 2.2, 0.75); s.holes.push(roundRect(1.35, 1.8, 0.55)); return ext(s, 0.2, 0.08); })(),
    body: ext(roundRect(1.4, 1.9, 0.55), 0.42, 0.1),
    back: new THREE.BoxGeometry(1.1, 0.6, 0.22), seat: new THREE.BoxGeometry(0.8, 0.12, 0.6), nose: new THREE.BoxGeometry(1.0, 0.28, 0.5),
    pole: new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), cap: new THREE.SphereGeometry(0.09, 8, 6), wheel: new THREE.TorusGeometry(0.17, 0.03, 6, 16), lamp: new THREE.BoxGeometry(0.22, 0.09, 0.04),
    blob: new THREE.CircleGeometry(1.2, 20).rotateX(-Math.PI / 2), head: new THREE.SphereGeometry(0.2, 12, 10), torso: new THREE.CylinderGeometry(0.18, 0.22, 0.45, 10),
  };
  const M = { rubber: new THREE.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.85 }), dark: new THREE.MeshLambertMaterial({ color: '#25282c' }), chrome: new THREE.MeshStandardMaterial({ color: '#cfd3d8', metalness: 0.9, roughness: 0.25 }),
    lamp: new THREE.MeshBasicMaterial({ color: '#fff2b0' }), blob: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }), spark: new THREE.MeshBasicMaterial({ color: '#ffd84d' }) };
  function carMesh(r) {
    const bm = ctx.bumper?.(r.color);
    if (bm) { // the Blender bumper car
      const g = new THREE.Group(); g.add(bm.group); bm.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      const rider = ctx.buddyFor?.(r.color, (r.char ?? 3) % 8) || ctx.riderFor(r.char, r.color), seat = bm.seat ? bm.seat.position.clone() : new THREE.Vector3(0, 0.96, 0.3);
      const body = new THREE.Group(); body.position.copy(seat); g.add(body); if (rider) { rider.position.set(0, 0, 0); body.add(rider); }
      const blob = new THREE.Mesh(G.blob, M.blob); blob.position.y = 0.02; g.add(blob);
      const label = nameTag(r.name, r.color); label.position.set(0, 3.0, 0); g.add(label);
      g.userData = { cap: bm.cap, capMat: bm.cap?.material, blob, label, rider: body, shell: bm.group, wob: { px: 0, pz: 0, vx: 0, vz: 0, sq: 0, vs: 0, lvx: 0, lvz: 0 } };
      scene.add(g); return g;
    }
    const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: r.color, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
    add(G.bumper, M.rubber, 0, 0.38, 0); add(G.body, paint, 0, 0.82, 0); add(G.nose, paint, 0, 0.78, -0.75, -0.25);
    add(G.back, paint, 0, 1.0, 0.72, 0.15); add(G.seat, M.dark, 0, 0.6, 0.35);
    add(G.wheel, M.dark, 0, 0.98, -0.3, -0.9); add(G.lamp, M.lamp, -0.38, 0.6, -1.04); add(G.lamp, M.lamp, 0.38, 0.6, -1.04);
    add(G.pole, M.chrome, 0, 1.6, 0.86); const cap = add(G.cap, M.spark, 0, 2.36, 0.86);
    const rider = ctx.buddyFor?.(r.color, (r.char ?? 3) % 8) || ctx.riderFor?.(r.char, r.color);
    const body = new THREE.Group(); body.position.set(0, 0.42, 0.42); g.add(body);
    if (rider) { rider.position.set(0, 0, 0); rider.scale.setScalar(0.95); body.add(rider); }
    else { add(G.torso, paint, 0, 0.88, 0.35); add(G.head, new THREE.MeshLambertMaterial({ color: '#e0b08a' }), 0, 1.25, 0.32); }
    const blob = new THREE.Mesh(G.blob, M.blob); blob.position.y = 0.02; g.add(blob);
    const label = nameTag(r.name, r.color); label.position.set(0, 2.8, 0); g.add(label);
    g.userData = { cap, blob, label, rider: body, shell: null, wob: { px: 0, pz: 0, vx: 0, vz: 0, sq: 0, vs: 0, lvx: 0, lvz: 0 } }; scene.add(g); return g;
  }
  function nameTag(name, color) { // names come from players: drawn as text on a canvas, never as HTML
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.font = '700 34px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = Math.min(244, g.measureText(name).width + 28);
    g.fillStyle = 'rgba(15,20,22,.72)'; g.beginPath(); if (g.roundRect) g.roundRect(128 - w / 2, 8, w, 48, 14); else g.rect(128 - w / 2, 8, w, 48); g.fill();
    g.fillStyle = color; g.fillRect(128 - w / 2 + 8, 22, 6, 20); g.fillStyle = '#fff'; g.fillText(name, 134, 33, 216);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(2.4, 0.6, 1); return s;
  }

  // ---------- HUD ----------
  const banner = (text, sec = 1.6, big = true) => { const el = $('suBanner'); el.textContent = text; el.className = big ? 'big' : ''; el.style.opacity = 1; bannerT = sec; };
  function hudList() {
    const rows = A.cars.map((c, i) => {
      const li = document.createElement('li'); if (i === me) li.className = 'me'; if (c.out) li.classList.add('out');
      const dot = document.createElement('i'); dot.style.background = info[i].color;
      const nm = document.createElement('span'); nm.textContent = i === me ? 'You' : info[i].name;
      const w = document.createElement('em'); w.textContent = '●'.repeat(c.wins) + '○'.repeat(Math.max(0, A.cfg.WIN_ROUNDS - c.wins));
      li.append(dot, nm, w); return li;
    });
    $('suList').replaceChildren(...rows);
    $('suRound').textContent = `Round ${A.round} · first to ${A.cfg.WIN_ROUNDS} win${A.cfg.WIN_ROUNDS > 1 ? 's' : ''} · ${A.cars.filter((c) => !c.out).length} left`;
  }
  const who = (i) => (i === me ? 'You' : info[i].name);

  // ---------- running a match ----------
  function start(opts = {}) {
    stop(); demo = false; ctx.showWorld(false);
    info = ctx.racers((opts.bots ?? 5) + 1); me = info.findIndex((r) => r.me);
    A = createArena({ humans: 1, bots: info.length - 1, seed: (Math.random() * 1e9) | 0, options: opts.options || {} }); R0 = A.cfg.R0; lastOpts = opts;
    // the arena puts bots first; line our names up the same way (player is the last car)
    const bots = info.filter((r) => !r.me), mine = info.find((r) => r.me); info = [...bots, mine]; me = info.length - 1;
    show('Play again', 'Menu');
  }
  // Menu backdrop: a bots-only match behind the Bumpy Karts menu (no HUD, no sounds but the crowd, a slow orbiting camera). Restarts when it ends.
  function startDemo() {
    stop(); ctx.showWorld(false); demo = true; demoT = 0;
    info = ctx.racers(6).map((r) => ({ ...r, me: false })); me = -1;
    A = createArena({ humans: 0, bots: info.length, seed: (Math.random() * 1e9) | 0, options: { rounds: 3 } }); R0 = A.cfg.R0;
    ctx.look?.(true); group = buildArena(); scene.add(group); zoneR = -1; setZone(R0);
    cars = info.map((r) => carMesh(r)); acc = 0; camInit = false; said = { shrink: true };
    $('suHud').hidden = true; $('suEnd').hidden = true;
  }
  // Online: the server runs the match, `o` (client/sumo-net.js) keeps its copy of the arena up to date. people: one per car, in car order.
  function startOnline(o, people) {
    stop(); demo = false; ctx.showWorld(false);
    net = o; A = o.A; R0 = A.cfg.R0; me = o.myId; info = people;
    show('Back to the room', 'Leave room');
  }
  function show(again, menu) {
    ctx.look?.(true); group = buildArena(); scene.add(group); zoneR = -1; setZone(R0);
    cars = info.map((r) => carMesh(r));
    acc = 0; camInit = false; said = { shrink: false };
    $('suAgain').textContent = again; $('suMenu').textContent = menu;
    $('suHud').hidden = false; $('suEnd').hidden = true; hudList(); banner('Round 1', 2.4);
  }
  function stop() {
    if (!A) return;
    for (const g of cars) scene.remove(g); cars = []; if (group) scene.remove(group); group = null; stadium?.dispose(); stadium = null; ctx.look?.(false); A = null; net = null; if (demo && camera.view?.enabled) camera.clearViewOffset(); demo = false;
    $('suHud').hidden = true; $('suEnd').hidden = true; ctx.showWorld(true); ctx.sfx('crowd', 0); ctx.sfx('motor', 0, false);
  }
  function onEvents(ev) {
    if (demo) { for (const e of ev) { if (e.type === 'bump' && e.power > 4) stadium?.cheer(0.5); else if (e.type === 'out') stadium?.cheer(0.9); } return; }
    for (const e of ev) {
      if (e.type === 'go') { banner('GO!', 0.9); ctx.sfx('bell', 3); } // ding ding ding: like a wrestling match
      else if (e.type === 'round') { banner(`Round ${A.round}`, 2.2); camInit = false; said.shrink = false; }
      else if (e.type === 'bump') { const mag = Math.min(1, e.power / 8), mine = e.a === me || e.b === me; if (mine) shake = Math.max(shake, 0.25 * mag + 0.05); ctx.sfx('bump', mag, mine); if (mag > 0.45) stadium?.cheer(0.35 + mag * 0.4); }
      else if (e.type === 'dash') { if (e.id === me) ctx.sfx('dash'); }
      else if (e.type === 'out') {
        const txt = e.id === me ? (e.by >= 0 ? `${who(e.by)} pushed you out!` : 'You fell out!') : e.by === me ? `You pushed ${info[e.id].name} out! 💪` : e.by >= 0 ? `${who(e.by)} pushed ${info[e.id].name} out` : `${info[e.id].name} fell out`;
        ctx.toast(txt, e.id === me); ctx.sfx('fall', e.id === me); stadium?.cheer(0.9); if (e.by >= 0) ctx.sfx('cheer', e.by === me ? 0.8 : 0.45, 0.3);
      } else if (e.type === 'roundEnd') {
        ctx.sfx('bell', 1); stadium?.cheer(1); ctx.sfx('cheer', e.champion !== null && e.champion !== undefined ? 1 : 0.6, 0.2);
        if (!demo && e.champion === me) crazy.happy();
        if (e.champion !== null && e.champion !== undefined) banner(e.champion === me ? 'You win the match! 🏆' : `${info[e.champion].name} wins the match`, 3.4);
        else banner(e.winner === null ? 'Nobody left: no winner' : e.winner === me ? 'You win the round!' : `${info[e.winner].name} wins round ${e.round}`, 3);
      }
    }
  }
  function frame(dt) {
    if (!A) return;
    const inp = ctx.input();
    if (net) { net.update(dt, inp); onEvents(net.takeEvents()); } // online: the server's match, your car predicted
    else { acc += dt; const inputs = demo ? new Map() : new Map([[me, inp]]); while (acc >= H) { acc -= H; onEvents(stepArena(A, H, inputs)); } }
    if (A.phase === 'play' && A.R < R0 - 0.05 && !said.shrink) { said.shrink = true; banner('The ring is shrinking!', 1.8, false); }
    if (A.phase === 'count' && !demo) { const n = Math.ceil(-A.t); if (n >= 1 && n <= 3) { $('suBanner').textContent = String(n); $('suBanner').className = 'big'; $('suBanner').style.opacity = 1; bannerT = 0.3; } }
    if ((A.phase === 'done' || net?.results) && $('suEnd').hidden && !demo) showEnd();
    setZone(A.R); stadium?.update(dt);
    const mc = A.cars[me]; if (demo) ctx.sfx('crowd', 0.3); else ctx.sfx('crowd', A.phase === 'done' ? 0.4 : 1); if (mc) ctx.sfx('motor', Math.min(1, Math.hypot(mc.vx, mc.vz) / 7.5), A.phase === 'play' && !mc.out); // crowd and your motor
    // place the cars
    const t = performance.now() / 1000;
    A.cars.forEach((c, i) => {
      const g = cars[i]; const drop = c.out ? 0.5 * 9.8 * c.fall * c.fall : 0;
      g.position.set(c.x, -drop, c.z); g.rotation.set(c.out ? Math.min(1.2, c.fall * 2) : 0, c.h + Math.PI, c.out ? Math.min(0.8, c.fall) : (c.slide > 0 ? Math.sin(t * 40) * 0.05 : 0));
      g.visible = drop < (stadium ? 7.5 : 30); g.userData.blob.visible = !c.out; // in the stadium a car that has gone into the pool is hidden under the water
      if (stadium) { if (!c.out) g.userData.splashed = false; else if (!g.userData.splashed && -drop < AR.WATER_Y + 0.4) { g.userData.splashed = true; stadium.splash(c.x, c.z, Math.min(1.5, Math.hypot(c.vx, c.vz) / 6 + 0.4)); } }
      const cap = g.userData.cap; if (cap) { cap.material = c.dash > 0 || c.cool <= 0 ? (g.userData.capMat || M.spark) : M.dark; cap.scale.setScalar(c.dash > 0 ? 2.4 : 1); }
      wobble(g.userData, c, dt);
      g.userData.label.visible = i !== me;
    });
    if (demo) { // menu backdrop: a slow, low orbit round the ring; a new match a moment after this one ends
      const a = t * 0.09, tall = camera.aspect < 1, r = R0 * (tall ? 2.3 : 1.55); camera.position.set(Math.sin(a) * r, R0 * (tall ? 1.25 : 0.62), Math.cos(a) * r); camera.up.set(0, 1, 0); camera.lookAt(0, 0.6, 0);
      if (tall) { const W = innerWidth, Hh = innerHeight; camera.setViewOffset(W, Hh, 0, Hh * 0.3, W, Hh); } else if (camera.view?.enabled) camera.clearViewOffset(); // phones: the ring sits under the title, above the panels
      if (Math.abs(camera.fov - 55) > 0.5) { camera.fov = 55; camera.updateProjectionMatrix(); }
      if (A.phase === 'done' && (demoT += dt) > 2.5) startDemo();
      return;
    }
    // camera: behind your car; once you are out, a high view of the ring
    const c = A.cars[me], f = new THREE.Vector3(Math.sin(c.h), 0, Math.cos(c.h)), ml = ctx.mouse?.() || { yaw: 0, pitch: 0, moving: () => false };
    if (ml.yaw) f.applyAxisAngle(new THREE.Vector3(0, 1, 0), -ml.yaw); // v1.59: the mouse swings the camera round your car (GTA style)
    let want, look;
    if (!c.out || c.fall < 0.6) { want = new THREE.Vector3(c.x, 0, c.z).addScaledVector(f, -7.5).add(new THREE.Vector3(0, 5.2 - ml.pitch * 4, 0)); look = new THREE.Vector3(c.x, 0.8 + ml.pitch * 3, c.z).addScaledVector(f, 3); }
    else { const a = t * 0.15; want = new THREE.Vector3(Math.sin(a) * R0 * 1.25, R0 * 1.5, Math.cos(a) * R0 * 1.25); look = new THREE.Vector3(0, 0, 0); }
    const k = camInit ? 1 - Math.exp(-dt * (ml.moving() ? 12 : 5)) : 1; camPos.lerp(want, k); camLook.lerp(look, camInit ? 1 - Math.exp(-dt * 8) : 1); camInit = true;
    shake = Math.max(0, shake - dt * 1.2);
    camera.position.copy(camPos).add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)); camera.up.set(0, 1, 0); camera.lookAt(camLook);
    if (Math.abs(camera.fov - 62) > 0.5) { camera.fov = 62; camera.updateProjectionMatrix(); }
    // HUD
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('suBanner').style.opacity = 0; }
    $('suDashF').style.width = `${(1 - c.cool / A.cfg.DASH_COOL) * 100}%`; $('suDash').classList.toggle('ready', c.cool <= 0 && !c.out);
    if ((lastHud -= dt) <= 0) { lastHud = 0.2; hudList(); }
  }
  // Cartoon physics: the rider is on a spring. Acceleration in the car's own frame tips the body back or forward, sideways in a turn
  // or a hit, and a hard bump squashes it for a moment, then it all wobbles back. The car shell bounces a little too.
  function wobble(u, c, dt) {
    const w = u.wob, b = u.rider; if (!b || dt <= 0) return;
    const ax = (c.vx - w.lvx) / dt, az = (c.vz - w.lvz) / dt; w.lvx = c.vx; w.lvz = c.vz;
    const fx = Math.sin(c.h), fz = Math.cos(c.h), along = ax * fx + az * fz, side = ax * fz - az * fx; // accel forward, and to the right
    const K = 90, D = 7, tp = Math.max(-0.5, Math.min(0.5, along * 0.035)), tr = Math.max(-0.5, Math.min(0.5, side * 0.035));
    w.vx += (-K * (w.px - tp) - D * w.vx) * dt; w.px += w.vx * dt; w.vz += (-K * (w.pz - tr) - D * w.vz) * dt; w.pz += w.vz * dt;
    const jolt = Math.min(1, Math.hypot(ax, az) / 120); if (jolt > 0.25) w.vs -= jolt * 6;
    w.vs += (-140 * w.sq - 9 * w.vs) * dt; w.sq += w.vs * dt;
    b.rotation.x = w.px; b.rotation.z = -w.pz; b.scale.set(1 - w.sq * 0.5, 1 + w.sq, 1 - w.sq * 0.5); // speeding up tips the rider back, a hit squashes
    if (u.shell) { u.shell.rotation.x = w.px * 0.12; u.shell.rotation.z = -w.pz * 0.15; u.shell.position.y = Math.max(-0.05, w.sq * 0.3); }
  }
  function showEnd() {
    const order = A.cars.map((c, i) => ({ i, wins: c.wins, pushes: c.pushes })).sort((a, b) => b.wins - a.wins || b.pushes - a.pushes);
    $('suTable').replaceChildren(...order.map((r, n) => { const tr = document.createElement('tr'); for (const v of [n + 1, who(r.i), '●'.repeat(r.wins) || '-', `${r.pushes} push-out${r.pushes === 1 ? '' : 's'}`]) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); } if (r.i === me) tr.className = 'me'; return tr; }));
    $('suWinner').textContent = A.champion === null ? 'Time up: no champion' : A.champion === me ? 'You are the Sumo champion! 🏆' : `${info[A.champion].name} is the Sumo champion`;
    $('suEnd').hidden = false;
  }
  return { start, startDemo, demoing: () => demo, startOnline, stop, frame, active: () => !!A, online: () => net, again: () => start(lastOpts) };
}
