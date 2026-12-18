# Chaos Club mascot: the character everyone plays in all three games (v1.57, replaces the Blob Buddy).
# A bean buddy in the player's colour wearing an open hibiscus shirt, a shell necklace, a star backpack, white gloves and
# sneakers; the head item is the player's pick (the default, Propeller, is the full mascot look: dark cap, goggles,
# star headphones and a propeller).
# Run:  python3 art/chaos_mascot.py   (Blender as a Python module, bpy)   or paste into Blender's Text Editor and run.
# Writes client/public/models/buddy.glb and art/chaos-mascot.blend.
#
# Node contract used by the games (same as the old Blob Buddy, keep these names):
#   Buddy (root, feet at 0)
#     Body      origin at the bottom of the body: squash/stretch scales from here
#       Belly, CheekL, CheekR, Mouth, Shirt..., Backpack...
#       EyeL, EyeR   (origin at the eye centre: blink = scale z)  -> PupilL / PupilR inside
#       ArmL, ArmR   (origin at the shoulder: swing / flail)
#       HatAnchor -> Hat0..Hat8 (only one is shown); Hat3 has a "Prop" child that spins
#     LegL, LegR    (origin at the hip)
# Materials: Paint is re-coloured per player. Everything is flat colour per material (the game bakes material colours
# into vertex colours), so the shirt's hibiscus print is made of small flower and leaf patches on the shirt.
import math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from bbb_common import *

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
OUT_GLB = os.environ.get('MASCOT_GLB', os.path.join(REPO, 'client/public/models/buddy.glb'))
reset(); rnd = random.Random(5)
M = dict(
    paint=mat('Paint', '#ffc31f', 0.45), belly=mat('Belly', '#fff3dc', 0.6), eye=mat('Eye', '#ffffff', 0.25), pupil=mat('Pupil', '#14161f', 0.2),
    shine=mat('Shine', '#ffffff', 0.1), cheek=mat('Cheek', '#ff7fb0', 0.6), mouth=mat('Mouth', '#9e1f2c', 0.5), tongue=mat('Tongue', '#ff6f86', 0.5),
    shoe=mat('Shoe', '#ffffff', 0.5), sole=mat('Sole', '#ff7a1f', 0.6), glove=mat('Glove', '#fbfbf8', 0.45),
    shirt=mat('Shirt', '#1f9be6', 0.6), petalP=mat('PetalPink', '#ff6fb5', 0.55), petalY=mat('PetalYellow', '#ffd13a', 0.55), heart=mat('FlowerHeart', '#e0307a', 0.5),
    leaf=mat('Leaf', '#2fcf86', 0.55), leaf2=mat('LeafLight', '#7ee0c0', 0.55), cord=mat('Cord', '#6b3d1f', 0.7), shell=mat('Shell', '#ffe38a', 0.4),
    pack=mat('Pack', '#ff7a1f', 0.5), packD=mat('PackDark', '#e05a0f', 0.55), star=mat('PackStar', '#fff3dc', 0.5),
)
BODY_Z = 0.28  # the body sits on the legs here

root = empty('Buddy')
# ---- body: a bean, fuller at the top than the old gumdrop so the face sits on the front ----
prof = smooth_profile([(0, 0), (0.30, 0.0), (0.41, 0.06), (0.445, 0.2), (0.445, 0.36), (0.43, 0.52), (0.395, 0.67), (0.33, 0.8), (0.23, 0.91), (0.12, 0.965), (0, 0.98)], 3)
body = obj('Body', bm_lathe(prof, 36), M['paint'], root, (0, 0, BODY_Z))
def rad_at(z):
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if z0 <= z <= z1 and z1 > z0: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return 0.0
def slope_at(z, h=0.01): return (rad_at(min(0.975, z + h)) - rad_at(max(0.0, z - h))) / (2 * h)
def at(u, z, out=0.0):  # point on the body at angle u round the body (0 = front, +Y) and height z, pushed out along the normal
    r = rad_at(z); n = Vector((math.sin(u), math.cos(u), -slope_at(z))).normalized()
    return Vector((r * math.sin(u), r * math.cos(u), z)) + n * out, n
def surf(x, z, out=0.0):  # point on the front at (x, z)
    r = max(1e-4, rad_at(z)); return at(math.asin(max(-1, min(1, x / r))), z, out)[0]
def frame(n):  # rotation taking local +Z onto the normal n
    return n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
def decal(bm, center, n, spin=0.0):  # place a bmesh built flat in XY onto the surface at center, facing n
    m = Matrix.Translation(center) @ frame(n) @ Matrix.Rotation(spin, 4, 'Z'); bmesh.ops.transform(bm, matrix=m, verts=bm.verts); return bm
def patch(fn, steps_u=24, steps_v=6):  # a curved patch on the body surface: fn(s, t) -> point for s, t in 0..1
    bm = bmesh.new(); V = [[bm.verts.new(fn(i / steps_u, j / steps_v)) for j in range(steps_v + 1)] for i in range(steps_u + 1)]
    for i in range(steps_u):
        for j in range(steps_v): bm.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]))
    return bm

# belly: a cream oval (polar grid, smooth edge), lower front
def belly_patch(cz=0.27, hz=0.2, ha=math.radians(40), out=0.006, nr=6, nphi=28):
    bm = bmesh.new(); pt = lambda u, v: at(u, v, out)[0]
    c = bm.verts.new(pt(0, cz)); rings = []
    for k in range(1, nr + 1):
        t = k / nr; rings.append([bm.verts.new(pt(ha * t * math.cos(2 * math.pi * i / nphi), cz + hz * t * math.sin(2 * math.pi * i / nphi))) for i in range(nphi)])
    for i in range(nphi): bm.faces.new((c, rings[0][i], rings[0][(i + 1) % nphi]))
    for A, B in zip(rings, rings[1:]):
        for i in range(nphi): bm.faces.new((A[i], B[i], B[(i + 1) % nphi], A[(i + 1) % nphi]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.y for f in bm.faces) < 0:
        for f in bm.faces: f.normal_flip()
    return bm
obj('Belly', belly_patch(), M['belly'], body)
for sx, n in ((-1, 'L'), (1, 'R')):
    obj('Cheek' + n, bm_sphere(0.058, 14, 8, surf(sx * 0.25, 0.555, -0.012), (1, 0.45, 0.8)), M['cheek'], body)
# mouth: an open D-shaped smile lying on the surface, with a pink tongue
def half_disc(cx, cz, rx, rz, out, n=16, rings=4):
    def fn(s, t):
        a = math.pi + s * math.pi; return surf(cx + rx * t * math.cos(a), cz + rz * t * math.sin(a), out)
    return patch(fn, n, rings)
obj('Mouth', half_disc(0, 0.535, 0.085, 0.075, 0.004), M['mouth'], body)
obj('Tongue', half_disc(0.012, 0.49, 0.045, 0.03, 0.007), M['tongue'], body)
# eyes: big glossy ovals on the front of the head
for sx, n in ((-1, 'L'), (1, 'R')):
    p = surf(sx * 0.11, 0.69, -0.035)
    eye = obj('Eye' + n, bm_sphere(0.1, 18, 10, (0, 0, 0), (0.95, 0.6, 1.2)), M['eye'], body, tuple(p))
    eye.rotation_euler = (0, 0, sx * -0.16)
    pu = obj('Pupil' + n, bm_sphere(0.05, 16, 10, (0, 0, 0), (1, 0.5, 1.15)), M['pupil'], eye, (sx * 0.006, 0.055, -0.004))
    obj('Shine' + n, bm_sphere(0.016, 8, 6), M['shine'], pu, (0.016, 0.022, 0.024))
    obj('Shine2' + n, bm_sphere(0.008, 6, 4), M['shine'], pu, (-0.02, 0.024, -0.02))

# ---- the hibiscus shirt: a shell over the torso, open at the front ----
SZ0, SZ1 = 0.07, 0.47
def open_half(z):  # half-angle of the front opening at height z (wider at the bottom and at the V of the collar)
    t = (z - SZ0) / (SZ1 - SZ0); return 0.36 + 0.14 * (1 - t) + 0.22 * max(0.0, t - 0.75) / 0.25
def shirt_pt(s, t, out=0.02):
    z = SZ0 + (SZ1 - SZ0) * t; a = open_half(z); u = a + (2 * math.pi - 2 * a) * s; return at(u, z, out)[0]
obj('Shirt', patch(lambda s, t: shirt_pt(s, t), 40, 8), M['shirt'], body)
# trims (rolled hem, opening edges, collar) hide the shell's edge
obj('ShirtHem', bm_tube([shirt_pt(i / 30, 0, 0.022) for i in range(31)], 0.016, 6), M['shirt'], body)
for side in (0, 1):
    edge = [shirt_pt(side, j / 10, 0.024) for j in range(11)]
    obj('ShirtEdge%d' % side, bm_tube(edge, 0.017, 6), M['shirt'], body)
    # collar flap: a flat triangle folded out at the V
    top = shirt_pt(side, 1.0, 0.03); low = shirt_pt(side, 0.7, 0.03); outp = shirt_pt(0.12 if side == 0 else 0.88, 1.0, 0.035)
    bm = bmesh.new(); v = [bm.verts.new(q) for q in (top, low, outp)]; bm.faces.new(v); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.012)
    obj('Collar%d' % side, bm, M['shirt'], body)
obj('ShirtCollarBack', bm_tube([shirt_pt(0.12 + 0.76 * i / 20, 1.0, 0.028) for i in range(21)], 0.022, 6), M['shirt'], body)
# print: hibiscus flowers (5 petals and a dark heart) and leaves, spread round the shirt, kept off the opening
def fan(rfn, k=30):  # a flat fan polygon in XY (centre + outline), one-sided, facing +Z
    bm = bmesh.new(); c = bm.verts.new((0, 0, 0)); ring = [bm.verts.new((rfn(a) * math.cos(a), rfn(a) * math.sin(a), 0)) for a in [i / k * 2 * math.pi for i in range(k)]]
    for i in range(k): bm.faces.new((c, ring[i], ring[(i + 1) % k]))
    return bm
def flower(center, n, size, petal, spin):  # five round petals
    return decal(fan(lambda a: size * (0.62 + 0.38 * abs(math.cos(2.5 * (a + spin)))), 30), center, n)
def leaf(center, n, size, spin):
    return decal(fan(lambda a: size / math.sqrt(math.cos(a) ** 2 + (math.sin(a) / 0.32) ** 2), 12), center, n, spin)
flowers_p, flowers_y, hearts, leaves, leaves2 = [], [], [], [], []
spots = [(0.04, 0.3, 0.085), (0.1, 0.78, 0.07), (0.2, 0.35, 0.085), (0.3, 0.75, 0.08), (0.4, 0.3, 0.085), (0.5, 0.72, 0.08), (0.6, 0.28, 0.085), (0.7, 0.74, 0.08), (0.8, 0.33, 0.085), (0.9, 0.78, 0.07), (0.96, 0.3, 0.085), (0.15, 0.08, 0.06), (0.85, 0.1, 0.06)]
for i, (s, t, sz) in enumerate(spots):
    z = SZ0 + (SZ1 - SZ0) * t; a = open_half(z); u = a + (2 * math.pi - 2 * a) * s; c, n = at(u, z, 0.026)
    (flowers_p if i % 3 != 1 else flowers_y).append(flower(c, n, sz, None, rnd.uniform(0, 1)))
    c2, n2 = at(u, z, 0.029); hearts.append(decal(fan(lambda a: sz * 0.28, 10), c2, n2))
for i in range(14):
    s, t = rnd.uniform(0.03, 0.97), rnd.uniform(0.1, 0.9); z = SZ0 + (SZ1 - SZ0) * t; a = open_half(z); u = a + (2 * math.pi - 2 * a) * s
    c, n = at(u, z, 0.0245); (leaves if i % 2 else leaves2).append(leaf(c, n, rnd.uniform(0.06, 0.085), rnd.uniform(0, math.pi)))
obj('ShirtFlowersPink', merge(*flowers_p), M['petalP'], body); obj('ShirtFlowersYellow', merge(*flowers_y), M['petalY'], body)
obj('ShirtFlowerHearts', merge(*hearts), M['heart'], body); obj('ShirtLeaves', merge(*leaves), M['leaf'], body); obj('ShirtLeavesLight', merge(*leaves2), M['leaf2'], body)
# shell necklace: a cord on the chest and a scallop shell
cord = [surf(0.2 * math.cos(math.radians(d)), 0.455 - 0.1 * math.sin(math.radians(d)), 0.03) for d in range(0, 181, 15)]
obj('NecklaceCord', bm_tube(cord, 0.007, 6), M['cord'], body)
pc = surf(0, 0.33, 0.04); ribs = []
for k in range(5):
    a = math.radians(-50 + k * 25); ribs.append(bm_sphere(1, 8, 5, (math.sin(a) * 0.02, 0, -math.cos(a) * 0.02), (0.014, 0.01, 0.034)))
sh = merge(*ribs); bmesh.ops.translate(sh, vec=pc, verts=sh.verts); obj('NecklaceShell', sh, M['shell'], body)
# backpack: orange, rounded, on the back; a pocket with a star; straps over the shoulders to the front
bpz = 0.34; bp = at(math.pi, bpz, 0.09)[0]
obj('Backpack', bm_box(0.42, 0.18, 0.4, tuple(bp), bevel=0.07), M['pack'], body)
obj('BackpackPocket', bm_box(0.28, 0.07, 0.18, tuple(bp + Vector((0, -0.11, -0.07))), bevel=0.04), M['packD'], body)
st = bmesh.new(); pts = [((0.055 if i % 2 == 0 else 0.024) * math.sin(i * math.pi / 5), 0, (0.055 if i % 2 == 0 else 0.024) * math.cos(i * math.pi / 5)) for i in range(10)]
sv = [st.verts.new(p) for p in pts]; st.faces.new(sv); bmesh.ops.solidify(st, geom=st.faces[:], thickness=0.012); bmesh.ops.translate(st, vec=bp + Vector((0, -0.15, -0.06)), verts=st.verts)
obj('BackpackStar', st, M['star'], body)
for sx in (-1, 1):
    a = at(math.pi - sx * 0.55, 0.5, 0.03)[0]; top = at(sx * math.pi / 2, 0.5, 0.035)[0]; b = surf(sx * 0.3, 0.2, 0.03)
    obj('Strap', bm_tube([a, top + Vector((0, 0, 0.02)), surf(sx * 0.34, 0.42, 0.03), b], 0.022, 6), M['packD'], body)

# ---- arms: short chunky arms in the player's colour, a hibiscus sleeve, white cartoon gloves ----
for sx, n in ((-1, 'L'), (1, 'R')):
    arm = empty('Arm' + n, body, (sx * 0.41, 0.0, 0.42))
    pts = [(0, 0, 0), (sx * 0.06, 0.01, -0.08), (sx * 0.11, 0.02, -0.17), (sx * 0.13, 0.03, -0.25)]
    obj('Arm' + n + 'Mesh', bm_tube(pts, lambda t: 0.07 - 0.01 * t, 10), M['paint'], arm)
    obj('Sleeve' + n, bm_tube([(0, 0, 0.02), (sx * 0.03, 0.005, -0.04), (sx * 0.06, 0.01, -0.09)], lambda t: 0.092 + 0.01 * t, 10), M['shirt'], arm)
    obj('SleeveFlower' + n, flower(Vector((sx * 0.07, 0.07, -0.05)), Vector((sx * 0.4, 1, 0)).normalized(), 0.035, None, 0.3), M['petalP'], arm)
    hand = merge(bm_sphere(0.085, 16, 10, (sx * 0.145, 0.035, -0.33), (0.9, 0.8, 1.0)), bm_sphere(0.036, 10, 6, (sx * 0.09, 0.085, -0.3)))
    obj('Hand' + n, hand, M['glove'], arm)
    obj('Cuff' + n, bm_tube([(sx * 0.13 + 0.07 * math.cos(a), 0.03 + 0.07 * math.sin(a), -0.255) for a in [k / 12 * 2 * math.pi for k in range(13)]], 0.022, 6, cap=False), M['glove'], arm)
# ---- legs: stubby, origin at the hip; white sneakers with orange soles and stripes ----
for sx, n in ((-1, 'L'), (1, 'R')):
    leg = empty('Leg' + n, root, (sx * 0.17, 0.0, 0.34))
    obj('Leg' + n + 'Mesh', bm_tube([(0, 0, 0.02), (0, 0, -0.12), (0, 0.01, -0.22)], 0.08, 10), M['paint'], leg)
    obj('Sock' + n, bm_tube([(0.085 * math.cos(a), 0.085 * math.sin(a), -0.2) for a in [k / 12 * 2 * math.pi for k in range(13)]], 0.022, 6, cap=False), M['shoe'], leg)
    obj('Shoe' + n, bm_sphere(1, 18, 10, (0, 0.05, -0.27), (0.12, 0.18, 0.085)), M['shoe'], leg)
    obj('Stripe' + n, bm_sphere(1, 18, 6, (0, 0.04, -0.285), (0.123, 0.15, 0.03)), M['sole'], leg)
    obj('Sole' + n, bm_cyl(1, 1, 1, 18, (0, 0, 0)), M['sole'], leg, (0, 0.05, -0.33)).scale = (0.125, 0.185, 0.03)

# ---- head items (one shown at a time) ----
AZ = 0.84
anchor = empty('HatAnchor', body, (0, 0, AZ))
H = dict(blue=mat('HatBlue', '#2f6fd6', 0.5), white=mat('HatWhite', '#f4f4f4', 0.6), orange=mat('HatOrange', '#ff8a2a', 0.7), gold=mat('Gold', '#ffc93a', 0.3, 0.7),
         ruby=mat('Ruby', '#e0234a', 0.2), red=mat('HatRed', '#ff3a2e', 0.4), teal=mat('HatTeal', '#3cc8e6', 0.4), pink=mat('HatPink', '#ff9cc0', 0.6),
         black=mat('HatBlack', '#22232b', 0.45), lime=mat('HatLime', '#8fd83a', 0.4), dgreen=mat('HatDarkGreen', '#1f8a4a', 0.45), star=mat('HatStar', '#ffd21a', 0.35),
         lens=mat('Lens', '#1a4fd6', 0.1), dark=mat('CapDark', '#2a1d16', 0.6), curl=mat('WigPink', '#ff7fbf', 0.7), pig=mat('WigBlue', '#4fb8ff', 0.7),
         afro=mat('WigOrange', '#ff8a3c', 0.75), bow=mat('Bow', '#ff3f8e', 0.5))
def hat(i, name): h = empty('Hat%d' % i, anchor); h['hatName'] = name; return h
def L(p): return tuple(Vector(p) - Vector((0, 0, AZ)))  # body-local point -> anchor-local
def head_dome(z0, out=0.012, seg=22):  # a cap that hugs the head from height z0 up
    pr = [(rad_at(z) + out, z - AZ) for z in [z0 + (0.975 - z0) * k / 10 for k in range(11)]] + [(0.0, 0.98 + out - AZ)]
    return bm_lathe(pr, seg)
# 0 cap (worn backwards so it never hides the eyes)
h = hat(0, 'Cap')
obj('CapDome', head_dome(0.8, 0.02), H['blue'], h)
obj('CapBrim', bm_cyl(0.15, 0.15, 0.02, 20, (0, 0, 0)), H['blue'], h, L((0, -0.3, 0.83))).scale = (1.0, 0.75, 1)
obj('CapButton', bm_sphere(0.03, 10, 6), H['white'], h, L((0, 0, 1.0)))
# 1 beanie with a pompom
h = hat(1, 'Beanie')
obj('BeanieDome', head_dome(0.76, 0.03), H['orange'], h)
obj('BeanieBand', bm_tube([at(k / 20 * 2 * math.pi, 0.78, 0.035)[0] - Vector((0, 0, AZ)) for k in range(21)], 0.04, 6, cap=False), H['white'], h)
obj('Pompom', bm_sphere(0.07, 14, 8), H['white'], h, L((0, 0, 1.06)))
# 2 crown
h = hat(2, 'Crown')
obj('CrownRing', bm_cyl(0.2, 0.22, 0.1, 24, L((0, 0, 0.93)), cap=False), H['gold'], h)
for k in range(5):
    a = 2 * math.pi * k / 5 + math.pi / 2
    obj('CrownPt%d' % k, bm_cyl(0.045, 0.0, 0.12, 8, (0, 0, 0)), H['gold'], h, L((0.2 * math.cos(a), 0.2 * math.sin(a), 1.04)))
    obj('Gem%d' % k, bm_sphere(0.025, 8, 6), H['ruby'], h, L((0.215 * math.cos(a), 0.215 * math.sin(a), 0.94)))
# 3 the mascot look: dark cap, goggles, star headphones, propeller (the Prop spins)
h = hat(3, 'Propeller')
obj('PropCapDark', head_dome(0.8, 0.008), H['dark'], h)
for sx in (-1, 1):
    c, nn = at(sx * 0.33, 0.86, 0.03)
    obj('GoggleRing%d' % (sx > 0), decal(bm_tube([(0.065 * math.cos(a) * 1.1, 0.06 * math.sin(a), 0) for a in [k / 16 * 2 * math.pi for k in range(17)]], 0.02, 6, cap=False), c - Vector((0, 0, AZ)), nn), H['teal'], h)
    obj('GoggleLens%d' % (sx > 0), decal(bm_sphere(1, 14, 8, (0, 0, 0), (0.068, 0.062, 0.018)), c - Vector((0, 0, AZ)), nn), H['lens'], h)
obj('GoggleStrap', bm_tube([at(k / 20 * 2 * math.pi, 0.86, 0.018)[0] - Vector((0, 0, AZ)) for k in range(21)], 0.012, 6, cap=False), H['black'], h)
band = [(0.47 * math.cos(math.radians(d)), -0.02, 0.62 + 0.4 * math.sin(math.radians(d))) for d in range(0, 181, 10)]
obj('PhoneBand', bm_tube([L(p) for p in band], 0.028, 8), H['black'], h)
for sx in (-1, 1):
    cx = sx * 0.46
    c = obj('Cup%s' % ('L' if sx < 0 else 'R'), bm_cyl(0.1, 0.1, 0.08, 20, (0, 0, 0)), H['black'], h, L((cx, -0.02, 0.62))); c.rotation_euler = (0, math.radians(90), 0)
    obj('CupRing%s' % ('L' if sx < 0 else 'R'), bm_tube([(0.08 * math.cos(a), 0.08 * math.sin(a), 0.045 * sx) for a in [k / 20 * 2 * math.pi for k in range(21)]], 0.028, 8, cap=False), H['lime'], c)
    obj('CupFace%s' % ('L' if sx < 0 else 'R'), bm_cyl(0.065, 0.065, 0.02, 18, (0, 0, 0.05 * sx)), H['dgreen'], c)
    st = bmesh.new(); pts = [((0.045 if i % 2 == 0 else 0.02) * math.sin(i * math.pi / 5), (0.045 if i % 2 == 0 else 0.02) * math.cos(i * math.pi / 5), 0.065 * sx) for i in range(10)]
    sv = [st.verts.new(p) for p in pts]; st.faces.new(sv); bmesh.ops.solidify(st, geom=st.faces[:], thickness=0.01)
    obj('CupStar%s' % ('L' if sx < 0 else 'R'), st, H['star'], c)
obj('PropStem', bm_cyl(0.02, 0.02, 0.12, 8, L((0, 0, 1.03))), H['red'], h)
obj('PropBase', bm_cyl(0.05, 0.04, 0.04, 14, L((0, 0, 0.985))), H['red'], h)
prop = empty('Prop', h, L((0, 0, 1.1)))
blades = merge(bm_sphere(1, 14, 6, (0.17, 0, 0), (0.17, 0.05, 0.014)), bm_sphere(1, 14, 6, (-0.17, 0, 0), (0.17, 0.05, 0.014)))
obj('PropBlades', blades, H['teal'], prop)
obj('PropCap', bm_sphere(0.035, 10, 6), H['red'], prop)
# 4 bunny ears on a headband
h = hat(4, 'Bunny')
obj('Headband', bm_tube([L((0.31 * math.cos(a), 0, 0.72 + 0.27 * math.sin(a))) for a in [math.radians(d) for d in range(0, 181, 15)]], 0.022, 8), H['pink'], h)
for sx in (-1, 1):
    e = obj('Ear%s' % ('L' if sx < 0 else 'R'), bm_sphere(1, 16, 10, (0, 0, 0), (0.07, 0.035, 0.2)), H['white'], h, L((sx * 0.1, 0, 1.12)))
    e.rotation_euler = (0, sx * math.radians(14), 0)
    obj('EarIn%s' % ('L' if sx < 0 else 'R'), bm_sphere(1, 12, 8, (0, 0.022, 0), (0.04, 0.02, 0.15)), H['pink'], e)
# wigs: curls cover the top, sides and back; the face stays clear
def curls(z0, front_clear, r, out, count, jitter=0.0, ztop=0.99):
    parts = []
    for k in range(count):
        z = z0 + (ztop - z0) * ((k * 0.618) % 1.0); u = (k * 2.399) % (2 * math.pi) - math.pi
        if abs(u) < front_clear and z < 0.9: continue
        c, nn = at(u, min(z, 0.97), out); parts.append(bm_sphere(r * (0.85 + 0.3 * rnd.random()), 7, 5, tuple(c - Vector((0, 0, AZ)))))
    return merge(*parts)
# 5 curly wig (pink)
h = hat(5, 'Curly wig')
obj('CurlyCap', head_dome(0.74, 0.01), H['curl'], h); obj('Curls', curls(0.62, 1.0, 0.085, 0.035, 36), H['curl'], h)
# 6 pigtails (blue) with pink bows
h = hat(6, 'Pigtails')
obj('PigCap', head_dome(0.72, 0.012), H['pig'], h); obj('PigFringe', curls(0.86, 0.0, 0.065, 0.025, 14, ztop=0.98), H['pig'], h)
for sx in (-1, 1):
    base = Vector((sx * 0.4, -0.05, 0.74)); tails = [bm_sphere(0.075 - 0.008 * k, 10, 6, tuple(base + Vector((sx * (0.05 + 0.04 * k), -0.02 * k, -0.08 * k)) - Vector((0, 0, AZ)))) for k in range(5)]
    obj('Pigtail%d' % (sx > 0), merge(*tails), H['pig'], h)
    bw = merge(bm_sphere(1, 10, 6, (sx * 0.05, 0, 0.03), (0.06, 0.03, 0.04)), bm_sphere(1, 10, 6, (sx * 0.05, 0, -0.03), (0.06, 0.03, 0.04)), bm_sphere(0.025, 8, 6))
    bmesh.ops.translate(bw, vec=base + Vector((sx * 0.01, 0.02, 0.06)) - Vector((0, 0, AZ)), verts=bw.verts); obj('Bow%d' % (sx > 0), bw, H['bow'], h)
# 7 afro (orange): one big fluffy round cloud of curls
h = hat(7, 'Afro')
puffs = []
for k in range(34):
    th = math.acos(1 - 2 * ((k + 0.5) / 34)); ph = k * 2.399; d = Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)))
    c = Vector((0, -0.04, 0.98)) + Vector((d.x * 0.38, d.y * 0.36, d.z * 0.26))
    if c.z < 0.82 or (d.y > 0.55 and c.z < 0.94): continue
    puffs.append(bm_sphere(0.125, 7, 5, tuple(c - Vector((0, 0, AZ)))))
obj('AfroCap', head_dome(0.78, 0.015), H['afro'], h); obj('AfroPuffs', merge(*puffs), H['afro'], h)
# 8 racing helmet (karts): racer-coloured shell over the top of the head, white stripe, flip-up visor; the face stays clear
h = hat(8, 'Racer')
obj('RaceShell', head_dome(0.72, 0.04), H['white'], h)
vis = patch(lambda s, t: at(-0.75 + 1.5 * s, 0.8 + 0.09 * t, 0.065)[0] - Vector((0, 0, AZ)), 16, 3)
obj('RaceVisor', vis, H['black'], h)
obj('RaceRim', bm_tube([at(k / 20 * 2 * math.pi, 0.72, 0.045)[0] - Vector((0, 0, AZ)) for k in range(21)], 0.03, 8, cap=False), M['paint'], h)

# report and export
total = sum(tris(o) for o in bpy.data.objects); print('Mascot triangles:', total)
hats = {c.name: sum(tris(o) for o in c.children_recursive) for c in anchor.children}; print('per head item:', hats)
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
export_glb(OUT_GLB, root)
if not os.environ.get('MASCOT_NO_BLEND'): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'chaos-mascot.blend'))  # the character script builds on this scene without saving it
print('wrote', OUT_GLB, os.path.getsize(OUT_GLB) // 1024, 'KB')
