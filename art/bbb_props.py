# Bridge Basket Blast scene props. Run: python3 art/bbb_props.py  -> client/public/models/bbb-props.glb + art/bbb-props.blend
# Every prop is its own root at the origin; the client clones and places them (Blender +Y = along the bridge, toward the finish).
#   BridgeSeg   one 10 m girder segment, deck top at z = 0, from y = 0 to y = 10, with a pier at y = 0 reaching 5.5 m down
#   Cannon      ground at z = 0, faces +Y. CannonYaw (turns) > CannonPitch (tilts, at the trunnion) > barrel; Muzzle empty at the tip.
#               Material "Band" is re-coloured to the gunner's colour.
#   PoolEdge    10 m of pool walkway (one side): wall face at x = 0 going down to -2.5, walkway top at z = 1.0 from x = 0 to 5,
#               yellow railing at x = 4.7, wall lamps facing the water (-X). Water level is z = 0. Runs from y = 0 to 10.
#   Slingshot   the shooters' slingshot (1.5 x a buddy): stand + Y frame, faces +Y; TipL / TipR empties hold the rubber band. "Band" = shooter colour.
#   LifeRing    red and white life ring, lying flat, centred
#   Tent        orange canopy tent, 3.2 m square
#   BannerTower scaffold tower pair with a top beam and lamps; the client hangs a banner between the legs (BannerSpot)
#   Tree        round cartoon tree;  Pine  a cone tree;  Flag  a pole with an orange pennant
#   FinishGate  posts and crossbar, deck level at z = 0, centred; the client adds the FINISH text on "Board"
#   Tower       floodlight tower, lamps facing +Y
#   Pad         round cannon spot on the ground
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from bbb_common import *
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
reset()
M = dict(deck=mat('Deck', '#3b3f4e', 0.85), stripe=mat('Stripe', '#ffc21a', 0.6), girder=mat('Girder', '#2b2f3e', 0.5, 0.5), girder2=mat('GirderLight', '#4a5068', 0.5, 0.5),
         lamp=mat('Lamp', '#ff2a3a', 0.3, emit='#ff2a3a'), white=mat('LampWhite', '#fff4c8', 0.3, emit='#fff4c8'), barrel=mat('Barrel', '#ffc21a', 0.35, 0.2),
         dark=mat('CannonDark', '#23252f', 0.5, 0.3), band=mat('Band', '#2f8cff', 0.4), tyre=mat('Tyre', '#1a1b22', 0.8), hub=mat('Hub', '#ff7a1a', 0.4),
         mat=mat('Mat', '#e23a52', 0.75), seam=mat('MatSeam', '#9e1f34', 0.8), board=mat('Board', '#1c1e28', 0.5), gold=mat('Gold', '#ffc93a', 0.3, 0.7),
         check=mat('CheckWhite', '#ffffff', 0.5), pad=mat('PadYellow', '#ffc21a', 0.6), padin=mat('PadDark', '#2d3040', 0.7),
         concrete=mat('Concrete', '#b9bcc4', 0.85), concrete2=mat('ConcreteDark', '#8e929c', 0.9), tile=mat('PoolTile', '#7fd8f0', 0.4), coping=mat('Coping', '#f2f2ee', 0.6),
         hazY=mat('HazardYellow', '#ffc21a', 0.6), hazK=mat('HazardBlack', '#202228', 0.7), rail=mat('Rail', '#ffcc22', 0.4, 0.3),
         wood=mat('Wood', '#b8743a', 0.7), wood2=mat('WoodDark', '#7d4a22', 0.75), rubberRed=mat('RingRed', '#e8413c', 0.5), ringWhite=mat('RingWhite', '#f6f6f6', 0.5),
         canvas=mat('TentOrange', '#ff8a2a', 0.8), canvasW=mat('TentWhite', '#fff3e0', 0.8), leaf=mat('Leaf', '#4fae4a', 0.8), leaf2=mat('Leaf2', '#3d8f3f', 0.8), trunk=mat('Trunk', '#7a5230', 0.9),
         steel=mat('Scaffold', '#c9ced8', 0.4, 0.6), flag=mat('FlagOrange', '#ff6a1a', 0.7))
roots = []

# ---------- bridge segment ----------
seg = empty('BridgeSeg'); roots.append(seg); L, W = 10.0, 1.4
obj('DeckSlab', bm_box(W, L, 0.3, (0, L / 2, -0.15), bevel=0.03), M['deck'], seg, smooth=False)
for sx in (-1, 1): obj('Edge%d' % sx, bm_box(0.09, L, 0.012, (sx * (W / 2 - 0.05), L / 2, 0.006)), M['stripe'], seg, smooth=False)
chev = bmesh.new()  # two chevrons per segment pointing toward the finish (+Y)
for cy in (2.5, 7.5):
    for sx in (-1, 1):
        a, b = (sx * 0.42, cy - 0.32, 0.008), (0, cy + 0.1, 0.008); d = 0.13
        v = [chev.verts.new(p) for p in (a, b, (b[0], b[1] - d * 1.4, 0.008), (a[0], a[1] - d, 0.008))]
        chev.faces.new(v if sx > 0 else v[::-1])
obj('Chevrons', chev, M['stripe'], seg, smooth=False)
for sx in (-1, 1):  # side trusses: top chord, bottom chord, verticals and diagonals
    x = sx * (W / 2 + 0.06)
    obj('TopChord%d' % sx, bm_box(0.14, L, 0.22, (x, L / 2, -0.26)), M['girder'], seg, smooth=False)
    obj('BotChord%d' % sx, bm_box(0.12, L, 0.14, (x, L / 2, -1.25)), M['girder'], seg, smooth=False)
    tr = bmesh.new()
    for k in range(5):
        y0, y1 = k * 2.5, (k + 1) * 2.5
        tr = merge(tr, bm_box(0.08, 0.1, 0.9, (x, y0, -0.76)), bm_tube([(x, y0, -0.35), (x, y1, -1.18)], 0.045, 6, cap=False))
    obj('Truss%d' % sx, tr, M['girder2'], seg)
    lamps = merge(*[bm_box(0.06, 0.14, 0.1, (sx * (W / 2 + 0.15), y, -0.22)) for y in [0.5 + 2 * i for i in range(5)]])
    obj('Lamps%d' % sx, lamps, M['lamp'], seg, smooth=False)
for k in range(4):  # cross ties under the deck
    obj('Tie%d' % k, bm_box(W + 0.1, 0.1, 0.1, (0, 1.25 + k * 2.5, -1.25)), M['girder'], seg, smooth=False)
# pier: two legs down to the mat with X braces
pier = bmesh.new()
for sx in (-1, 1): pier = merge(pier, bm_box(0.26, 0.26, 5.6, (sx * 0.82, 0, -2.95)))
for z0 in (-1.6, -3.4):
    pier = merge(pier, bm_tube([(-0.82, 0, z0), (0.82, 0, z0 - 1.6)], 0.05, 6, cap=False), bm_tube([(0.82, 0, z0), (-0.82, 0, z0 - 1.6)], 0.05, 6, cap=False))
obj('Pier', pier, M['girder'], seg)
# footing in the pool: concrete block from below the water to 0.7 m above it, wrapped in yellow/black hazard stripes
D_ = 6.0
obj('Footing', bm_box(2.4, 1.1, 2.2, (0, 0, -D_ - 0.4), bevel=0.04), M['concrete'], seg)
hz = [bmesh.new(), bmesh.new()]
for i in range(12):
    x0 = -1.2 + i * 0.2 + 0.1
    for side in (-1, 1): hz[i % 2] = merge(hz[i % 2], bm_box(0.2, 0.02, 0.32, (x0, side * 0.56, -D_ + 0.45)))
for i in range(6):
    y0 = -0.55 + i * 0.1833 + 0.0917
    for side in (-1, 1): hz[i % 2] = merge(hz[i % 2], bm_box(0.02, 0.1833, 0.32, (side * 1.21, y0, -D_ + 0.45)))
obj('HazardY', hz[0], M['hazY'], seg, smooth=False); obj('HazardK', hz[1], M['hazK'], seg, smooth=False)

# ---------- finish gate ----------
gate = empty('FinishGate'); roots.append(gate)
for sx in (-1, 1):
    post = merge(bm_box(0.5, 0.5, 4.3, (sx * 2.0, 0, 2.15 - 0.3), bevel=0.05), bm_box(0.7, 0.7, 0.2, (sx * 2.0, 0, -0.3)))
    obj('Post%d' % sx, post, M['girder'], gate)
    lights = merge(*[bm_box(0.12, 0.12, 0.28, (sx * 1.72, 0, 0.4 + k * 0.55)) for k in range(6)])
    obj('PostLights%d' % sx, lights, M['white'], gate, smooth=False)
obj('Board', bm_box(4.7, 0.45, 0.95, (0, 0, 3.9), bevel=0.05), M['board'], gate)
obj('ScreenFrame', bm_box(4.0, 0.35, 2.0, (0, 0, 5.55), bevel=0.05), M['dark'], gate)
for sx in (-1, 1): obj('ScreenPost%d' % sx, bm_box(0.18, 0.18, 1.0, (sx * 1.6, 0, 4.6)), M['girder'], gate)
chk = bmesh.new()
for i in range(16):
    for j in range(2):
        if (i + j) % 2 == 0: chk = merge(chk, bm_box(0.29, 0.47, 0.12, (-2.32 + i * 0.29 + 0.145, 0, 3.36 + j * 0.12 - 0.0)))
obj('Checker', chk, M['check'], gate, smooth=False)
crown = bm_lathe([(0.0, 0.0), (0.5, 0.0), (0.55, 0.12), (0.5, 0.35), (0.0, 0.3)], 5)
obj('Crown', crown, M['gold'], gate, (0, 0, 6.55), smooth=False)
for k in range(5):
    a = 2 * math.pi * k / 5
    obj('CrownGem%d' % k, bm_sphere(0.09, 10, 6), M['lamp'], gate, (0.55 * math.cos(a), 0.55 * math.sin(a), 6.95))

# ---------- floodlight tower ----------
tw = empty('Tower'); roots.append(tw); hgt = 15.5
mast = bmesh.new()
for sx in (-1, 1):
    for sy in (-1, 1): mast = merge(mast, bm_box(0.14, 0.14, hgt, (sx * 0.4, sy * 0.4, hgt / 2)))
for k in range(8):
    z = 1 + k * 1.9
    for (a, b) in (((-0.4, -0.4), (0.4, 0.4)), ((0.4, -0.4), (-0.4, 0.4))):
        mast = merge(mast, bm_tube([(a[0], a[1], z), (b[0], b[1], z + 1.9)], 0.035, 5, cap=False))
obj('Mast', mast, M['girder'], tw)
obj('LampHead', bm_box(2.8, 0.5, 1.3, (0, 0, hgt + 0.6), bevel=0.05), M['dark'], tw)
lamps = merge(*[bm_box(0.6, 0.06, 0.45, (-0.9 + i * 0.9, 0.26, hgt + 0.33 + j * 0.55)) for i in range(3) for j in range(2)])
obj('Lamps', lamps, M['white'], tw, smooth=False)

# ---------- pool walkway (right side; the client turns it around for the left side and the ends) ----------
pe = empty('PoolEdge'); roots.append(pe); LL = 10.0
obj('Walk', bm_box(5.0, LL, 0.5, (2.5, LL / 2, 0.75)), M['concrete'], pe, smooth=False)
obj('Wall', bm_box(0.5, LL, 3.0, (0.25, LL / 2, -1.0)), M['concrete2'], pe, smooth=False)
obj('WallTile', bm_box(0.02, LL, 2.4, (-0.01, LL / 2, -1.3)), M['tile'], pe, smooth=False)
obj('Coping', bm_box(0.6, LL, 0.16, (0.25, LL / 2, 1.06), bevel=0.05), M['coping'], pe)
rl = bmesh.new()
for k in range(6): rl = merge(rl, bm_cyl(0.035, 0.035, 1.0, 8, (4.7, k * 2.0, 1.5)))
rl = merge(rl, bm_tube([(4.7, 0, 2.0), (4.7, LL, 2.0)], 0.045, 8, cap=False), bm_tube([(4.7, 0, 1.5), (4.7, LL, 1.5)], 0.03, 6, cap=False))
obj('Railing', rl, M['rail'], pe)
wl = merge(*[bm_box(0.05, 0.6, 0.18, (-0.03, 1.25 + k * 2.5, 0.55)) for k in range(4)])
obj('WallLamps', wl, M['white'], pe, smooth=False)

# ---------- slingshot ----------
sl = empty('Slingshot'); roots.append(sl)
obj('SlingBase', merge(bm_cyl(0.42, 0.5, 0.16, 18, (0, 0, 0.08)), bm_cyl(0.16, 0.2, 0.2, 12, (0, 0, 0.26))), M['dark'], sl)
obj('Trunk', bm_tube([(0, 0, 0.3), (0, 0, 0.75), (0, 0.02, 1.0)], lambda t: 0.09 - 0.015 * t, 12), M['wood'], sl)
for sx, n in ((-1, 'L'), (1, 'R')):
    pts = [(0, 0.02, 0.98), (sx * 0.12, 0.02, 1.12), (sx * 0.26, 0.02, 1.3), (sx * 0.33, 0.02, 1.48), (sx * 0.35, 0.02, 1.62)]
    obj('Prong' + n, bm_tube(pts, lambda t: 0.07 - 0.02 * t, 10), M['wood'], sl)
    obj('ProngCap' + n, bm_sphere(0.06, 10, 6), M['wood2'], sl, (sx * 0.35, 0.02, 1.66))
    empty('Tip' + n, sl, (sx * 0.35, 0.02, 1.6))
obj('Grip', bm_cyl(0.11, 0.11, 0.26, 14, (0, 0, 0)), M['band'], sl, (0, 0.0, 0.62))
for z in (0.5, 0.74): obj('GripRing%.2f' % z, bm_cyl(0.118, 0.118, 0.03, 14, (0, 0, 0)), M['wood2'], sl, (0, 0, z))

# ---------- life ring ----------
lr = empty('LifeRing'); roots.append(lr)
for k in range(8):
    a0, a1 = 2 * math.pi * k / 8, 2 * math.pi * (k + 1) / 8
    pts = [(0.42 * math.cos(a0 + (a1 - a0) * t), 0.42 * math.sin(a0 + (a1 - a0) * t), 0) for t in [i / 4 for i in range(5)]]
    obj('RingSeg%d' % k, bm_tube(pts, 0.11, 10, cap=False), M['rubberRed'] if k % 2 == 0 else M['ringWhite'], lr)

# ---------- tent ----------
tn = empty('Tent'); roots.append(tn)
for sx in (-1, 1):
    for sy in (-1, 1): obj('TentPost%d%d' % (sx, sy), bm_cyl(0.05, 0.05, 2.2, 8, (sx * 1.5, sy * 1.5, 1.1)), M['steel'], tn)
roof = bmesh.new(); top = roof.verts.new((0, 0, 3.1)); c4 = [roof.verts.new((x * 1.7, y * 1.7, 2.2)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
for i in range(4): roof.faces.new((c4[i], c4[(i + 1) % 4], top))
obj('TentRoof', roof, M['canvas'], tn, smooth=False)
val = merge(*[bm_box(3.4 if i < 2 else 0.04, 0.04 if i < 2 else 3.4, 0.3, ((0, (-1.7 if i == 0 else 1.7), 2.05) if i < 2 else ((-1.7 if i == 2 else 1.7), 0, 2.05))) for i in range(4)])
obj('TentValance', val, M['canvasW'], tn, smooth=False)

# ---------- banner tower (two scaffold legs, top beam, lamps) ----------
bt = empty('BannerTower'); roots.append(bt); HT = 8.0
def truss_col(cx):
    b = bmesh.new()
    for dx in (-0.25, 0.25):
        for dy in (-0.25, 0.25): b = merge(b, bm_cyl(0.035, 0.035, HT, 6, (cx + dx, dy, HT / 2)))
    for k in range(8):
        z = 0.2 + k * 0.98
        b = merge(b, bm_tube([(cx - 0.25, -0.25, z), (cx + 0.25, -0.25, z + 0.98)], 0.02, 4, cap=False), bm_tube([(cx - 0.25, 0.25, z + 0.98), (cx + 0.25, 0.25, z)], 0.02, 4, cap=False))
    return b
obj('Columns', merge(truss_col(-1.7), truss_col(1.7)), M['steel'], bt)
beam = bmesh.new()
for dz in (0, 0.5):
    for dy in (-0.25, 0.25): beam = merge(beam, bm_cyl(0.035, 0.035, 3.9, 6, (0, 0, 0)))
beam = bmesh.new()
for dz in (HT - 0.5, HT):
    for dy in (-0.25, 0.25): beam = merge(beam, bm_tube([(-1.95, dy, dz), (1.95, dy, dz)], 0.035, 6, cap=False))
obj('Beam', beam, M['steel'], bt)
obj('LampBar', bm_box(3.0, 0.4, 0.5, (0, 0, HT + 0.45)), M['dark'], bt)
obj('BarLamps', merge(*[bm_box(0.5, 0.05, 0.36, (-1.05 + i * 0.7, 0.22, HT + 0.45)) for i in range(4)]), M['white'], bt, smooth=False)
empty('BannerSpot', bt, (0, 0, 4.4))

# ---------- trees and a flag ----------
tr = empty('Tree'); roots.append(tr)
obj('TreeTrunk', bm_cyl(0.18, 0.25, 2.0, 8, (0, 0, 1.0)), M['trunk'], tr)
obj('TreeTop', merge(bm_sphere(1.3, 12, 8, (0, 0, 2.9)), bm_sphere(0.95, 10, 7, (0.8, 0.3, 2.4)), bm_sphere(0.9, 10, 7, (-0.7, -0.4, 2.5))), M['leaf'], tr)
pn = empty('Pine'); roots.append(pn)
obj('PineTrunk', bm_cyl(0.15, 0.2, 1.2, 8, (0, 0, 0.6)), M['trunk'], pn)
obj('PineTop', merge(bm_cyl(1.3, 0.0, 2.4, 10, (0, 0, 2.1)), bm_cyl(1.0, 0.0, 2.0, 10, (0, 0, 3.2))), M['leaf2'], pn)
fl = empty('Flag'); roots.append(fl)
obj('FlagPole', bm_cyl(0.04, 0.04, 3.2, 8, (0, 0, 1.6)), M['steel'], fl)
fb = bmesh.new(); v = [fb.verts.new(p) for p in ((0.04, 0, 3.15), (1.1, 0, 2.85), (0.04, 0, 2.5))]; fb.faces.new(v)
obj('Pennant', fb, M['flag'], fl, smooth=False)

# layout for the .blend preview only (the export puts every root back at the origin)
for o in bpy.data.objects: o.select_set(False)
print('triangles:', {r.name: sum(tris(o) for o in r.children_recursive) for r in roots})
bpy.ops.object.select_all(action='DESELECT')
for r in roots:
    r.select_set(True)
    for c in r.children_recursive: c.select_set(True)
path = os.path.join(REPO, 'client/public/models/bbb-props.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_texcoords=False, export_normals=True, export_materials='EXPORT', export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'bbb-props.blend'))
print('wrote bbb-props.glb', os.path.getsize(path) // 1024, 'KB')
