# Blob Buddy: the Bridge Basket Blast character (original Chaos Club design).
# Run:  python3 art/bbb_buddy.py   (Blender as a Python module, bpy)   or paste into Blender's Text Editor and run.
# Writes client/public/models/buddy.glb and art/bbb-buddy.blend.
#
# Node contract used by client/bridge.js (keep these names):
#   Buddy (root, feet at 0)
#     Body      origin at the bottom of the body: squash/stretch scales from here
#       Belly, CheekL, CheekR, Mouth
#       EyeL, EyeR   (origin at the eye centre: blink = scale z)  -> PupilL / PupilR inside
#       ArmL, ArmR   (origin at the shoulder: swing / flail)
#       HatAnchor -> Hat0..Hat7 (only one is shown); Hat3 has a "Prop" child that spins
#     LegL, LegR    (origin at the hip)
# Materials: Paint (re-coloured per player), Belly, Eye, Pupil, Shine, Cheek, Mouth, Shoe, Sole, plus hat materials.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from bbb_common import *

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
reset()
M = dict(
    paint=mat('Paint', '#2f8cff', 0.45), belly=mat('Belly', '#fff4e0', 0.6), eye=mat('Eye', '#ffffff', 0.25), pupil=mat('Pupil', '#14161f', 0.2),
    shine=mat('Shine', '#ffffff', 0.1), cheek=mat('Cheek', '#ff7d9c', 0.6), mouth=mat('Mouth', '#3a1420', 0.5),
    shoe=mat('Shoe', '#ffffff', 0.5), sole=mat('Sole', '#ff6a3d', 0.6),
)
BODY_Z = 0.28  # the body sits on the legs here

root = empty('Buddy')
# ---- body: a soft gumdrop, widest near the bottom ----
prof = smooth_profile([(0, 0), (0.30, 0.0), (0.41, 0.06), (0.445, 0.2), (0.435, 0.36), (0.40, 0.52), (0.35, 0.67), (0.29, 0.79), (0.21, 0.89), (0.11, 0.95), (0, 0.97)], 3)
body = obj('Body', bm_lathe(prof, 36), M['paint'], root, (0, 0, BODY_Z))
def rad_at(z):  # body radius at height z (body-local)
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if z0 <= z <= z1 and z1 > z0: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return 0.0
def surf(x, z, out=0.0):  # a point on the front of the body at (x, z), pushed out a little
    r = rad_at(z) + out; return (x, math.sqrt(max(0.0, r * r - x * x)), z)
# belly: an oval patch that follows the body surface (a thin shell just outside it)
def belly_patch(cz=0.34, hz=0.27, ha=math.radians(52), out=0.006, nr=10, nphi=48):
    # polar grid inside an oval (angle around the body x height): a smooth edge, no stair steps
    bm = bmesh.new(); pt = lambda u, v: (lambda r: (r * math.sin(u), r * math.cos(u), v))(rad_at(v) + out)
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
    obj('Cheek' + n, bm_sphere(0.065, 14, 8, surf(sx * 0.235, 0.64, -0.01), (1, 0.45, 0.75)), M['cheek'], body)
# mouth: a small smile, a bent tube lying on the surface
smile = []
for d in range(15, 166, 15):
    a = math.radians(d); x, z = 0.075 * math.cos(a), 0.70 - 0.035 * math.sin(a); smile.append(surf(x, z, 0.004))
obj('Mouth', bm_tube(smile, 0.014, 8), M['mouth'], body)
# eyes: big googly eyes sitting on top of the head
for sx, n in ((-1, 'L'), (1, 'R')):
    eye = obj('Eye' + n, bm_sphere(0.135, 24, 14), M['eye'], body, (sx * 0.135, 0.13, 0.9))
    pu = obj('Pupil' + n, bm_sphere(0.062, 18, 10, (0, 0, 0), (1, 0.55, 1)), M['pupil'], eye, (0, 0.105, 0.01))
    obj('Shine' + n, bm_sphere(0.02, 8, 6), M['shine'], pu, (-0.022, 0.03, 0.025))
# arms: noodle arms with mitten hands, origin at the shoulder
for sx, n in ((-1, 'L'), (1, 'R')):
    arm = empty('Arm' + n, body, (sx * 0.4, 0.0, 0.5))
    pts = [(0, 0, 0), (sx * 0.07, 0.01, -0.09), (sx * 0.12, 0.02, -0.19), (sx * 0.14, 0.03, -0.27)]
    obj('Arm' + n + 'Mesh', bm_tube(pts, lambda t: 0.06 - 0.012 * t, 10), M['paint'], arm)
    hand = merge(bm_sphere(0.085, 16, 10, (sx * 0.15, 0.035, -0.34), (0.85, 0.75, 1.0)), bm_sphere(0.04, 10, 6, (sx * 0.1, 0.08, -0.31)))
    obj('Hand' + n, hand, M['belly'], arm)
# legs: stubby, origin at the hip, round sneakers
for sx, n in ((-1, 'L'), (1, 'R')):
    leg = empty('Leg' + n, root, (sx * 0.17, 0.0, 0.34))
    obj('Leg' + n + 'Mesh', bm_tube([(0, 0, 0.02), (0, 0, -0.12), (0, 0.01, -0.22)], 0.08, 10), M['paint'], leg)
    obj('Shoe' + n, bm_sphere(1, 18, 10, (0, 0.05, -0.27), (0.12, 0.18, 0.085)), M['shoe'], leg)
    obj('Sole' + n, bm_cyl(1, 1, 1, 18, (0, 0, 0)), M['sole'], leg, (0, 0.05, -0.33)).scale = (0.125, 0.185, 0.03)

# ---- hats (one shown at a time) ----
anchor = empty('HatAnchor', body, (0, -0.06, 0.9))
H = dict(blue=mat('HatBlue', '#2f6fd6', 0.5), white=mat('HatWhite', '#f4f4f4', 0.6), orange=mat('HatOrange', '#ff8a2a', 0.7), gold=mat('Gold', '#ffc93a', 0.3, 0.7),
         ruby=mat('Ruby', '#e0234a', 0.2), yellow=mat('HatYellow', '#ffd23a', 0.45), red=mat('HatRed', '#e8413c', 0.45), teal=mat('HatTeal', '#24c2b0', 0.45),
         pink=mat('HatPink', '#ff9cc0', 0.6), steel=mat('Steel', '#9aa3b5', 0.35, 0.6), horn=mat('Horn', '#f2e3c4', 0.6), black=mat('HatBlack', '#22242e', 0.4), lime=mat('HatLime', '#7cff5a', 0.4))
def hat(i, name): h = empty('Hat%d' % i, anchor); h['hatName'] = name; return h
# 0 cap (worn backwards so it never hides the eyes)
h = hat(0, 'Cap')
obj('CapDome', bm_lathe(smooth_profile([(0.0, 0.2), (0.14, 0.18), (0.23, 0.1), (0.26, 0.0)], 3) + [(0.0, 0.0)], 28), H['blue'], h, (0, -0.02, 0))
obj('CapBrim', bm_cyl(0.16, 0.16, 0.02, 20, (0, 0, 0)), H['blue'], h, (0, -0.26, 0.02)).scale = (1.0, 0.75, 1)
obj('CapButton', bm_sphere(0.03, 10, 6), H['white'], h, (0, -0.02, 0.2))
# 1 beanie with a pompom
h = hat(1, 'Beanie')
obj('BeanieDome', bm_lathe(smooth_profile([(0.0, 0.26), (0.15, 0.24), (0.24, 0.14), (0.27, 0.02)], 3) + [(0.0, 0.02)], 28), H['orange'], h)
obj('BeanieBand', bm_cyl(0.285, 0.285, 0.08, 28, (0, 0, 0.02)), H['white'], h)
obj('Pompom', bm_sphere(0.075, 14, 8), H['white'], h, (0, 0, 0.32))
# 2 crown
h = hat(2, 'Crown')
obj('CrownRing', bm_cyl(0.21, 0.23, 0.1, 24, (0, 0, 0.03), cap=False), H['gold'], h)
for k in range(5):
    a = 2 * math.pi * k / 5 + math.pi / 2
    obj('CrownPt%d' % k, bm_cyl(0.045, 0.0, 0.12, 8, (0, 0, 0)), H['gold'], h, (0.2 * math.cos(a), 0.2 * math.sin(a), 0.14))
    obj('Gem%d' % k, bm_sphere(0.025, 8, 6), H['ruby'], h, (0.225 * math.cos(a), 0.225 * math.sin(a), 0.04))
# 3 propeller beanie (the Prop spins)
h = hat(3, 'Propeller')
dome = bm_lathe(smooth_profile([(0.0, 0.2), (0.14, 0.18), (0.23, 0.1), (0.26, 0.0)], 3) + [(0.0, 0.0)], 24)
obj('PropDome', dome, H['yellow'], h)
obj('PropStem', bm_cyl(0.02, 0.02, 0.1, 8, (0, 0, 0.25)), H['red'], h)
prop = empty('Prop', h, (0, 0, 0.3))
obj('PropBlades', merge(bm_box(0.38, 0.07, 0.015, (0.19, 0, 0)), bm_box(0.38, 0.07, 0.015, (-0.19, 0, 0))), H['teal'], prop, smooth=False).rotation_euler = (0, 0, 0)
obj('PropCap', bm_sphere(0.035, 10, 6), H['red'], prop)
# 4 bunny ears on a headband
h = hat(4, 'Bunny')
obj('Headband', bm_tube([(0.26 * math.cos(a), 0, 0.26 * math.sin(a) - 0.12) for a in [math.radians(d) for d in range(0, 181, 15)]], 0.022, 8), H['pink'], h)
for sx in (-1, 1):
    e = obj('Ear%s' % ('L' if sx < 0 else 'R'), bm_sphere(1, 16, 10, (0, 0, 0), (0.07, 0.035, 0.2)), H['white'], h, (sx * 0.1, 0, 0.3))
    e.rotation_euler = (0, sx * math.radians(14), 0)
    obj('EarIn%s' % ('L' if sx < 0 else 'R'), bm_sphere(1, 12, 8, (0, 0.022, 0), (0.04, 0.02, 0.15)), H['pink'], e)
# 5 chef hat
h = hat(5, 'Chef')
obj('ChefBand', bm_cyl(0.2, 0.21, 0.14, 24, (0, 0, 0.06)), H['white'], h)
obj('ChefPuff', merge(bm_sphere(0.17, 16, 10, (0, 0, 0.24)), bm_sphere(0.13, 14, 8, (0.12, 0, 0.21)), bm_sphere(0.13, 14, 8, (-0.12, 0, 0.21)), bm_sphere(0.12, 14, 8, (0, 0.1, 0.2)), bm_sphere(0.12, 14, 8, (0, -0.1, 0.2))), H['white'], h)
# 6 viking helmet with horns
h = hat(6, 'Viking')
obj('Helmet', bm_lathe(smooth_profile([(0.0, 0.22), (0.15, 0.2), (0.25, 0.1), (0.28, 0.0)], 3) + [(0.0, 0.0)], 28), H['steel'], h)
obj('HelmetBand', bm_cyl(0.285, 0.285, 0.05, 28, (0, 0, 0.02)), H['gold'], h)
for sx in (-1, 1):
    pts = [(sx * (0.24 + 0.1 * t), 0, 0.08 + 0.18 * t * t + 0.05 * t) for t in [i / 6 for i in range(7)]]
    pts = [(sx * (0.24 + 0.12 * t), 0, 0.06 + 0.22 * t ** 1.6) for t in [i / 6 for i in range(7)]]
    obj('Horn%s' % ('L' if sx < 0 else 'R'), bm_tube(pts, lambda t: 0.055 * (1 - t) + 0.008, 10), H['horn'], h)
# 7 headphones
h = hat(7, 'Headphones')
obj('PhoneBand', bm_tube([(0.36 * math.cos(a), -0.02, 0.32 * math.sin(a) - 0.2) for a in [math.radians(d) for d in range(0, 181, 12)]], 0.03, 8), H['black'], h)
for sx in (-1, 1):
    c = obj('Cup%s' % ('L' if sx < 0 else 'R'), bm_cyl(0.1, 0.1, 0.08, 18, (0, 0, 0)), H['black'], h, (sx * 0.38, -0.02, -0.22))
    c.rotation_euler = (0, math.radians(90), 0)
    obj('Pad%s' % ('L' if sx < 0 else 'R'), bm_cyl(0.075, 0.075, 0.02, 16, (0, 0, 0.05 * sx)), H['lime'], c)

# 8 racing helmet (Bumpy Karts): racer-coloured shell, white stripe, dark visor
h = hat(8, 'Racer')
obj('RaceShell', bm_lathe(smooth_profile([(0.0, 0.3), (0.2, 0.28), (0.34, 0.14), (0.4, -0.04), (0.41, -0.22), (0.4, -0.3)], 3) + [(0.0, -0.3)], 32), M['paint'], h)
obj('RaceStripe', bm_tube([(0, 0.41 * math.sin(math.radians(a)), 0.31 * math.cos(math.radians(a)) + 0.012) for a in range(-80, 81, 10)], 0.04, 8), H['white'], h)
obj('RaceVisor', bm_sphere(1, 18, 10, (0, 0.33, -0.02), (0.27, 0.12, 0.12)), H['black'], h)
obj('RaceRim', bm_cyl(0.405, 0.405, 0.045, 32, (0, 0, -0.3)), H['white'], h)

# report and export
total = sum(tris(o) for o in bpy.data.objects); print('Buddy triangles:', total)
os.makedirs(os.path.join(REPO, 'client/public/models'), exist_ok=True)
export_glb(os.path.join(REPO, 'client/public/models/buddy.glb'), root)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'bbb-buddy.blend'))
print('wrote buddy.glb', os.path.getsize(os.path.join(REPO, 'client/public/models/buddy.glb')) // 1024, 'KB')
