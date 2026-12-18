# Chaos Club playable characters (v1.68 work, Yash's "Playable Characters" sheet, 18 Dec 2026).
# Every character is the SAME mascot (art/chaos_mascot.py: body, face, gloves, skeleton and node names unchanged). A character adds:
#   CharHead  (under HatAnchor)  hair / headwear / goggles
#   CharBody  (under Body)       jacket or hoodie, the tee and its badge
#   CharArmL/R (under ArmL/ArmR) sleeves and cuffs
#   CharLegL/R (under LegL/LegR) trousers and the character's own sneakers
# and hides the base mascot's shirt, necklace, backpack, sleeves and shoes. The body keeps the Paint material (player colour).
# Run:  python3 art/chaos_characters.py [ids] [--preview out.png]   (bpy). Writes client/public/models/char-<id>.glb.
import math, os, sys, runpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
os.environ['MASCOT_NO_BLEND'] = '1'; os.environ['MASCOT_GLB'] = '/tmp/_mascot_base.glb'
G = runpy.run_path(os.path.join(HERE, 'chaos_mascot.py'))  # the base mascot scene, and its helpers (at, surf, patch, decal, head_dome ...)
at, surf, patch, decal, frame, head_dome, rad_at, AZ = G['at'], G['surf'], G['patch'], G['decal'], G['frame'], G['head_dome'], G['rad_at'], G['AZ']
mat, obj, empty, bm_sphere, bm_cyl, bm_tube, merge, tris, export_glb = G['mat'], G['obj'], G['empty'], G['bm_sphere'], G['bm_cyl'], G['bm_tube'], G['merge'], G['tris'], G['export_glb']
body, anchor, root = G['body'], G['anchor'], G['root']
O = bpy.data.objects
ARM = {'L': O['ArmL'], 'R': O['ArmR']}; LEG = {'L': O['LegL'], 'R': O['LegR']}
BASE_HIDE = ('Shirt', 'Collar', 'Necklace', 'Backpack', 'Strap', 'Sleeve', 'Shoe', 'Stripe', 'Sole', 'Sock')

def A(p): return Vector(p) - Vector((0, 0, AZ))  # body-local point -> HatAnchor-local
def cone_at(c, d, r, length, seg=8):  # a cone standing on point c, pointing along d
    bm = bm_cyl(r, 0.0, length, seg, (0, 0, length / 2)); bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ frame(d.normalized()), verts=bm.verts); return bm
def flat(points, thick=0.01):  # a flat polygon (XY outline) with thickness, facing +Z
    bm = bmesh.new(); v = [bm.verts.new((x, y, 0)) for x, y in points]; bm.faces.new(v)
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick); return bm
BOLT = [(-0.02, 0.07), (0.035, 0.07), (0.008, 0.015), (0.04, 0.015), (-0.03, -0.075), (-0.005, -0.01), (-0.038, -0.01)]

# ---- shared outfit pieces ----
def jacket(P, name, col, trim, trim2, tee, z0=0.06, z1=0.5, open_a=0.42):
    """An open varsity jacket over a tee. Returns the jacket's point function for badges."""
    def oh(z): t = (z - z0) / (z1 - z0); return open_a + 0.08 * (1 - t) + 0.2 * max(0.0, t - 0.8) / 0.2
    def jp(s, t, out=0.034): z = z0 + (z1 - z0) * t; a = oh(z); return at(a + (2 * math.pi - 2 * a) * s, z, out)[0]
    def tp(s, t, out=0.016): z = z0 + 0.02 + (z1 - z0 - 0.03) * t; a = oh(z) + 0.05; return at(-a + 2 * a * s, z, out)[0]
    obj(name + 'Tee', patch(lambda s, t: tp(s, t), 12, 8), tee, P)
    obj(name + 'Shell', patch(lambda s, t: jp(s, t), 44, 9), col, P)
    obj(name + 'Hem', bm_tube([jp(i / 36, 0, 0.036) for i in range(37)], 0.03, 6), trim, P)
    obj(name + 'HemStripe', bm_tube([jp(i / 36, 0.08, 0.046) for i in range(37)], 0.011, 5), trim2, P)
    for side in (0, 1):
        obj(name + 'Edge%d' % side, bm_tube([jp(side, j / 12, 0.04) for j in range(13)], 0.026, 6), trim, P)
    obj(name + 'Collar', bm_tube([jp(0.02 + 0.96 * i / 30, 1.0, 0.04) for i in range(31)], 0.034, 7), trim, P)
    return jp, tp
def sleeves(P_by_side, col, cuff, stripe=None):
    for n, P in P_by_side.items():
        sx = -1 if n == 'L' else 1
        obj('Sleeve' + n + 'C', bm_tube([(0, 0, 0.03), (sx * 0.05, 0.01, -0.08), (sx * 0.1, 0.02, -0.17), (sx * 0.12, 0.025, -0.215)], lambda t: 0.1 + 0.004 * t, 12), col, P)
        obj('Cuff' + n + 'C', bm_tube([(sx * 0.122 + 0.09 * math.cos(a), 0.027 + 0.09 * math.sin(a), -0.222) for a in [k / 14 * 2 * math.pi for k in range(15)]], 0.026, 6, cap=False), cuff, P)
        if stripe: obj('SleeveStripe' + n + 'C', bm_tube([(sx * 0.108 + 0.104 * math.cos(a), 0.024 + 0.104 * math.sin(a), -0.175) for a in [k / 14 * 2 * math.pi for k in range(15)]], 0.012, 5, cap=False), stripe, P)
def trousers_and_shoes(P_by_side, pants, shoe, toe, sole, stripe, waist_parent=None):
    if waist_parent:  # waistband round the bottom of the body
        obj('Shorts', head_band_low(), pants, waist_parent)
    for n, P in P_by_side.items():
        obj('Trouser' + n, bm_tube([(0, 0, 0.04), (0, 0, -0.1), (0, 0.008, -0.17)], lambda t: 0.1 - 0.012 * t, 12), pants, P)
        obj('Shoe' + n + 'C', bm_sphere(1, 18, 10, (0, 0.05, -0.27), (0.125, 0.185, 0.088)), shoe, P)
        obj('ShoeToe' + n, bm_sphere(1, 14, 8, (0, 0.13, -0.285), (0.1, 0.09, 0.06)), toe, P)
        obj('ShoeStripe' + n, bm_tube([(0.126 * math.cos(a), 0.05 + 0.15 * math.sin(a), -0.27) for a in [math.radians(d) for d in range(-60, 61, 10)]], 0.014, 5, cap=False), stripe, P)
        obj('ShoeLace' + n, bm_sphere(1, 10, 6, (0, 0.06, -0.205), (0.07, 0.08, 0.03)), toe, P)
        s = obj('ShoeSole' + n, bm_cyl(1, 1, 1, 18, (0, 0, 0)), sole, P, (0, 0.05, -0.335)); s.scale = (0.13, 0.19, 0.035)
def head_band_low():
    pr = [(G['rad_at'](z) + 0.022, z) for z in [0.0 + 0.11 * k / 6 for k in range(7)]]
    return G['bm_lathe']([(0.2, -0.004)] + pr, 30)

# ---- characters ----
def spike(c, d, r, length, bend, seg=10, steps=7):  # a fat tapered spike that curls along `bend`
    pts = [c + d * length * (k / steps) + bend * length * (k / steps) ** 2 for k in range(steps + 1)]
    return bm_tube(pts, lambda t: r * (1 - t) ** 0.85 + 0.004, seg)
def spiky_hair(P, col, front=True):
    obj('HairCap', head_dome(0.7, 0.02), col, P)
    sp = []
    # big swept-back spikes round the top and back of the head (u = angle round the head, 0 = front)
    for u, z, r, ln, lift in ((0.0, 0.95, 0.17, 0.3, 0.55), (-0.75, 0.9, 0.16, 0.28, 0.45), (0.75, 0.9, 0.16, 0.28, 0.45), (-1.6, 0.82, 0.15, 0.26, 0.25),
                              (1.6, 0.82, 0.15, 0.26, 0.25), (-2.4, 0.8, 0.15, 0.25, 0.1), (2.4, 0.8, 0.15, 0.25, 0.1), (math.pi, 0.84, 0.16, 0.26, 0.15)):
        c, nn = at(u, z, -0.02); out = Vector((nn.x, nn.y, 0)).normalized() if abs(u) > 0.05 else Vector((0, -0.3, 0))
        d = (out * 0.6 + Vector((0, -0.7, lift))).normalized(); bend = Vector((0, -0.3, -0.12)) + out * 0.12
        sp.append(spike(A(c), d, r, ln, bend))
    for u in ((-0.32, 0.32) if front else ()):  # two front tufts sweeping up and back over the goggles
        c, nn = at(u, 0.93, -0.01); sp.append(spike(A(c), Vector((u * 0.6, 0.35, 0.8)).normalized(), 0.14, 0.24, Vector((0, -0.5, -0.05))))
    obj('HairSpikes', merge(*sp), col, P)
def goggles(P, frame_col, lens_col, strap_col, z=0.84, up=0.12, k=1.3):
    shine = mat('GogShine', '#ffffff', 0.1)
    for sx in (-1, 1):
        c, nn = at(sx * 0.4, z, 0.07); nn = (nn + Vector((sx * 0.05, 0, up))).normalized()
        ring = bm_tube([(0.115 * k * math.cos(a), 0.088 * k * math.sin(a), 0) for a in [i / 22 * 2 * math.pi for i in range(23)]], 0.036, 8, cap=False)
        obj('GogRim%d' % (sx > 0), decal(ring, A(c), nn), frame_col, P)
        obj('GogLens%d' % (sx > 0), decal(bm_sphere(1, 18, 10, (0, 0, 0.012), (0.108 * k, 0.082 * k, 0.035)), A(c), nn), lens_col, P)
        obj('GogShine%d' % (sx > 0), decal(bm_sphere(1, 10, 6, (0.045, 0.04, 0.045), (0.04, 0.02, 0.01)), A(c), nn), shine, P)
    obj('GogBridge', bm_tube([A(at(u, z + 0.012, 0.1)[0]) for u in (-0.1, 0, 0.1)], 0.026, 6), frame_col, P)
    obj('GogStrap', bm_tube([A(at(k / 28 * 2 * math.pi, z, 0.035)[0]) for k in range(29)], 0.045, 8, cap=False), strap_col, P)
def bolt(P):  # spiky blue hair, yellow goggles up on the forehead, blue varsity jacket with yellow trim, a lightning tee
    C = dict(hair=mat('BoltHair', '#1f55d8', 0.55), jacket=mat('BoltJacket', '#2350c8', 0.55), trim=mat('BoltTrim', '#ffcf2a', 0.5), trim2=mat('BoltTrim2', '#ffffff', 0.5),
             tee=mat('BoltTee', '#ffffff', 0.6), boltc=mat('BoltBolt', '#ffc21a', 0.4), gog=mat('BoltGoggle', '#ffb21a', 0.35), lens=mat('BoltLens', '#24406e', 0.05),
             strap=mat('BoltStrap', '#1d2230', 0.6), pants=mat('BoltPants', '#1c2c66', 0.6), shoe=mat('BoltShoe', '#2a64e0', 0.5), toe=mat('BoltToe', '#ffffff', 0.5),
             sole=mat('BoltSole', '#ffffff', 0.6), stripe=mat('BoltStripe', '#ffcf2a', 0.5))
    spiky_hair(P['head'], C['hair']); goggles(P['head'], C['gog'], C['lens'], C['strap'])
    jp, tp = jacket(P['body'], 'Jacket', C['jacket'], C['trim'], C['trim2'], C['tee'])
    c, n = at(0, 0.3, 0.02); obj('TeeBolt', decal(flat(BOLT, 0.008), c, n), C['boltc'], P['body'])
    for side in (0, 1):  # yellow front panels along the opening
        obj('JacketPanel%d' % side, patch(lambda s_, t: jp(side + (0.09 * s_ if side == 0 else -0.09 * s_), 0.04 + 0.92 * t, 0.037), 4, 9), C['trim'], P['body'])
    c, n = at(-0.62, 0.36, 0.04); obj('JacketPatch', decal(bm_cyl(0.06, 0.06, 0.01, 18), c, n), C['trim'], P['body'])
    obj('JacketPatchBolt', decal(flat([(x * 0.6, y * 0.6) for x, y in BOLT], 0.006), *at(-0.62, 0.36, 0.05)), C['jacket'], P['body'])
    sleeves(P['arm'], C['jacket'], C['trim'], C['trim2'])
    trousers_and_shoes(P['leg'], C['pants'], C['shoe'], C['toe'], C['sole'], C['stripe'], waist_parent=P['body'])

# ---- more shapes ----
def star_pts(r1, r2, n=5): return [((r1 if i % 2 == 0 else r2) * math.sin(i * math.pi / n), (r1 if i % 2 == 0 else r2) * math.cos(i * math.pi / n)) for i in range(2 * n)]
HEART = [(0.5 * (16 * math.sin(t) ** 3) / 17 * 0.12, 0.5 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 * 0.12) for t in [k / 28 * 2 * math.pi for k in range(28)]]
FLAME = [(0, 0.085), (0.02, 0.04), (0.045, 0.055), (0.05, 0.0), (0.035, -0.05), (0, -0.07), (-0.035, -0.05), (-0.05, 0.0), (-0.03, 0.03), (-0.025, 0.06), (-0.01, 0.03)]
def badge(P, name, pts, col, u=0.0, z=0.3, out=0.022, scale=1.0, thick=0.008):
    c, n = at(u, z, out); obj(name, decal(flat([(x * scale, y * scale) for x, y in pts], thick), c, n), col, P)
def head_ring(z, out, r, seg=8, u0=0.0, u1=2 * math.pi, n=28): return bm_tube([A(at(u0 + (u1 - u0) * k / n, z, out)[0]) for k in range(n + 1)], r, seg, cap=(u1 - u0) < 6)
def checker_band(P, c1, c2, z=0.86, out=0.03, rows=2, n=26):  # a chequered headband: short segments, alternating colours
    a1, a2 = [], []
    for row in range(rows):
        zz = z + row * 0.05
        for k in range(n):
            seg = bm_tube([A(at((k + f) / n * 2 * math.pi, zz, out)[0]) for f in (0, 0.5, 1.0)], 0.027, 6, cap=False); (a1 if (k + row) % 2 == 0 else a2).append(seg)
    obj('Checks1', merge(*a1), c1, P); obj('Checks2', merge(*a2), c2, P)
def cap(P, col, brim_col, back=True, logo=None, logo_col=None):
    obj('CapDome', head_dome(0.8, 0.024), col, P)
    y = -0.3 if back else 0.3; br = obj('CapBrim', bm_cyl(0.17, 0.17, 0.025, 22, (0, 0, 0)), brim_col, P, A((0, y, 0.83))); br.scale = (1.0, 0.8, 1); br.rotation_euler = (math.radians(-12 if back else 12), 0, 0)
    obj('CapBtn', bm_sphere(0.03, 10, 6), brim_col, P, A((0, 0, 1.0)))
    if logo and not back:
        c, n = at(0, 0.9, 0.03); obj('CapLogo', decal(flat(logo, 0.01), A(c), n), logo_col, P)
def headphones_neck(P, band, cup, ring):  # resting round the neck, cups on the chest
    obj('NeckBand', bm_tube([at(math.pi + 0.0 + (2 * math.pi) * k / 30, 0.5, 0.07)[0] for k in range(31)], 0.026, 7, cap=False), band, P)
    for sx in (-1, 1):
        c, n = at(sx * 0.7, 0.46, 0.08); obj('NeckCup%d' % (sx > 0), decal(bm_cyl(0.085, 0.085, 0.07, 20), c, n), cup, P)
        obj('NeckCupRing%d' % (sx > 0), decal(bm_tube([(0.075 * math.cos(a), 0.075 * math.sin(a), 0.04) for a in [k / 18 * 2 * math.pi for k in range(19)]], 0.018, 6, cap=False), c, n), ring, P)
def headphones_head(P, band, cup, ring, ears=None, ear_in=None):  # over the head, big cups on the sides; optional cat ears on the band
    obj('PhoneBand', bm_tube([A((0.47 * math.cos(math.radians(d)), -0.02, 0.62 + 0.42 * math.sin(math.radians(d)))) for d in range(0, 181, 10)], 0.034, 8), band, P)
    for sx in (-1, 1):
        cc = obj('PhoneCup%d' % (sx > 0), bm_cyl(0.13, 0.13, 0.09, 22, (0, 0, 0)), cup, P, A((sx * 0.47, -0.02, 0.62))); cc.rotation_euler = (0, math.radians(90), 0)
        obj('PhoneRing%d' % (sx > 0), bm_tube([(0.11 * math.cos(a), 0.11 * math.sin(a), 0.05 * sx) for a in [k / 22 * 2 * math.pi for k in range(23)]], 0.03, 8, cap=False), ring, cc)
        obj('PhoneFace%d' % (sx > 0), bm_cyl(0.075, 0.075, 0.02, 18, (0, 0, 0.055 * sx)), ear_in or ring, cc)
        if ears:
            base = A((sx * 0.3, -0.02, 0.62 + 0.42 * math.sin(math.radians(50))))
            e = obj('CatEar%d' % (sx > 0), bm_cyl(0.15, 0.0, 0.12, 3, (0, 0, 0.05)), ears, P, base); e.rotation_euler = (0, sx * math.radians(18), math.radians(90)); e.scale = (1, 0.45, 1)
            obj('CatEarIn%d' % (sx > 0), bm_cyl(0.075, 0.0, 0.14, 3, (0.03, 0, 0.07)), ear_in, e)
def long_hair(P, col, z_end=0.42, strands=11):
    obj('HairCap', head_dome(0.72, 0.02), col, P); st = []
    for k in range(strands):
        u = math.pi + (k - (strands - 1) / 2) * (2 * math.pi * 0.62 / strands)  # back and sides
        pts = [A(at(u, z, 0.03 + 0.05 * (0.95 - z))[0]) for z in [0.92 - (0.92 - z_end) * j / 8 for j in range(9)]]
        st.append(bm_tube(pts, lambda t: 0.075 - 0.02 * t, 8))
    for u in (-0.55, 0.55):  # front locks framing the face
        pts = [A(at(u * (1 + 0.25 * j / 6), z, 0.03)[0]) for j, z in enumerate([0.92 - 0.42 * j / 6 for j in range(7)])]
        st.append(bm_tube(pts, lambda t: 0.06 - 0.02 * t, 8))
    obj('HairLong', merge(*st), col, P)
    obj('HairFringe', merge(*[bm_sphere(0.075, 8, 6, tuple(A(at(u, 0.92, 0.02)[0]))) for u in (-0.4, -0.2, 0.0, 0.2, 0.4)]), col, P)
def big_bow(P, col, knot, at_u=0.35, z=1.0, size=1.0):
    c = A(at(at_u, min(z, 0.96), 0.04)[0]) + Vector((0, 0, 0.06)); lobes = []
    for sx in (-1, 1):
        lobes.append(bm_sphere(1, 14, 8, (sx * 0.11 * size, 0, 0.0), (0.11 * size, 0.05 * size, 0.08 * size)))
        lobes.append(bm_cyl(0.035 * size, 0.06 * size, 0.12 * size, 8, (sx * 0.05 * size, 0, -0.09 * size)))
    b = merge(*lobes); bmesh.ops.translate(b, vec=c, verts=b.verts); obj('Bow', b, col, P)
    obj('BowKnot', bm_sphere(0.04 * size, 10, 6, tuple(c)), knot, P)
def lashes(P, col):
    for sx, n in ((-1, 'L'), (1, 'R')):
        eye = O['Eye' + n]; base = eye.matrix_world.translation - body.matrix_world.translation
        ls = [cone_at(base + Vector((sx * (0.05 + 0.025 * k), 0.06, 0.095 - 0.01 * k)), Vector((sx * (0.6 + 0.3 * k), 0.2, 1)), 0.012, 0.05, 6) for k in range(3)]
        obj('Lash' + n, merge(*ls), col, P)
def bucket_hat(P, col, band, brim_col):
    obj('BucketDome', head_dome(0.76, 0.035), col, P)
    br = bm_cyl(0.5, 0.36, 0.07, 28, (0, 0, 0)); bmesh.ops.translate(br, vec=A((0, 0, 0.76)), verts=br.verts); obj('BucketBrim', br, brim_col, P)
    obj('BucketBand', head_ring(0.8, 0.04, 0.025), band, P)
def frog_eyes(P, white, pupil, col):
    for sx in (-1, 1):
        c = A((sx * 0.14, 0.05, 1.04)); obj('FrogLid%d' % (sx > 0), bm_sphere(0.1, 14, 8, tuple(c)), col, P)
        obj('FrogEye%d' % (sx > 0), bm_sphere(0.08, 14, 8, tuple(c + Vector((0, 0.04, 0.02)))), white, P)
        obj('FrogPupil%d' % (sx > 0), bm_sphere(0.04, 10, 6, tuple(c + Vector((0, 0.1, 0.03)))), pupil, P)
def backpack(P, col, dark):
    bp = at(math.pi, 0.32, 0.11)[0]; obj('Pack', G['bm_box'](0.4, 0.17, 0.36, tuple(bp), bevel=0.06), col, P)
    obj('PackPocket', G['bm_box'](0.26, 0.07, 0.16, tuple(bp + Vector((0, -0.1, -0.06))), bevel=0.035), dark, P)
    for sx in (-1, 1): obj('PackStrap%d' % (sx > 0), bm_tube([at(math.pi - sx * 0.55, 0.48, 0.045)[0], at(sx * math.pi / 2, 0.5, 0.05)[0], surf(sx * 0.33, 0.4, 0.045), surf(sx * 0.3, 0.2, 0.045)], 0.024, 6), dark, P)
def hoodie(P, col, trim, pocket, z0=0.06, z1=0.44):  # a closed hoodie: shell all round, a pocket, the hood on the back, drawstrings
    obj('HoodieShell', patch(lambda s_, t: at(2 * math.pi * s_, z0 + (z1 - z0) * t, 0.032)[0], 44, 9), col, P)
    obj('HoodieHem', bm_tube([at(k / 36 * 2 * math.pi, z0, 0.038)[0] for k in range(37)], 0.03, 6, cap=False), trim, P)
    obj('HoodiePocket', patch(lambda s_, t: at(-0.5 + 1.0 * s_, 0.1 + 0.13 * t, 0.042)[0], 10, 4), pocket, P)
    hb = bm_sphere(1, 18, 10, (0, 0, 0), (0.3, 0.13, 0.17)); bmesh.ops.translate(hb, vec=at(math.pi, 0.55, 0.12)[0], verts=hb.verts); obj('Hood', hb, col, P)
    for sx in (-1, 1): obj('Drawstring%d' % (sx > 0), bm_tube([surf(sx * 0.12, 0.44, 0.04), surf(sx * 0.13, 0.36, 0.045), surf(sx * 0.13, 0.29, 0.045)], 0.009, 5), trim, P)
    obj('HoodieCollar', bm_tube([at(k / 36 * 2 * math.pi, z1, 0.04)[0] for k in range(37)], 0.03, 6, cap=False), col, P)
def ponytail(P, col, tip):
    base = A(at(math.pi, 0.96, 0.02)[0]) + Vector((0, 0.08, 0.06)); parts = []
    for k in range(7):
        t = k / 6; parts.append(bm_sphere(0.16 - 0.06 * t, 12, 8, tuple(base + Vector((0.0, -0.1 * t - 0.12 * t * t, 0.26 * t - 0.12 * t * t)))))
    obj('Ponytail', merge(*parts), col, P)
    sp = [spike(base + Vector((0.0, -0.22, 0.14)), Vector((dx, -0.5, 0.8)).normalized(), 0.08, 0.26, Vector((0, -0.25, -0.2)), 8, 5) for dx in (-0.6, 0.0, 0.6)]
    obj('PonytailTips', merge(*sp), tip, P)
def aviator_cap(P, col):
    obj('AviatorDome', head_dome(0.74, 0.022), col, P)
    for sx in (-1, 1):
        f = bm_sphere(1, 12, 8, (0, 0, 0), (0.035, 0.1, 0.12)); bmesh.ops.translate(f, vec=A(at(sx * 1.5, 0.74, 0.04)[0]), verts=f.verts); obj('AviatorFlap%d' % (sx > 0), f, col, P)
def space_buns(P, col, clip, fringe=True):
    obj('HairCap', head_dome(0.74, 0.02), col, P)
    for sx in (-1, 1):
        c = A(at(sx * 1.0, 0.9, 0.12)[0]) + Vector((0, 0, 0.08)); obj('Bun%d' % (sx > 0), bm_sphere(0.13, 16, 10, tuple(c)), col, P)
        c2, n2 = at(sx * 0.75, 0.93, 0.07); obj('BunStar%d' % (sx > 0), decal(flat(star_pts(0.07, 0.03), 0.02), A(c2), n2), clip, P)
    if fringe: obj('HairFringe', merge(*[bm_sphere(0.075, 8, 6, tuple(A(at(u, 0.93, 0.02)[0]))) for u in (-0.45, -0.22, 0.0, 0.22, 0.45)]), col, P)
def ski_goggles(P, frame_col, lens_col, strap_col, z=0.86):
    lens = patch(lambda s_, t: A(at(-0.9 + 1.8 * s_, z - 0.06 + 0.12 * t, 0.075)[0]), 18, 4); obj('SkiLens', lens, lens_col, P)
    obj('SkiFrameTop', head_ring(z + 0.065, 0.08, 0.028, u0=-0.95, u1=0.95, n=20), frame_col, P)
    obj('SkiFrameBot', head_ring(z - 0.065, 0.08, 0.028, u0=-0.95, u1=0.95, n=20), frame_col, P)
    for sx in (-1, 1): obj('SkiFrameSide%d' % (sx > 0), bm_tube([A(at(sx * 0.95, z + d, 0.08)[0]) for d in (-0.065, 0, 0.065)], 0.028, 6), frame_col, P)
    obj('SkiStrap', head_ring(z, 0.035, 0.04, u0=0.95, u1=2 * math.pi - 0.95, n=24), strap_col, P)
def controller(P, white, dark, u=0.0, z=0.3, out=0.045):
    c, n = at(u, z, out)
    pad = merge(G['bm_box'](0.16, 0.07, 0.012, (0, 0, 0), bevel=0.02), bm_sphere(1, 10, 6, (-0.065, -0.03, 0), (0.04, 0.045, 0.012)), bm_sphere(1, 10, 6, (0.065, -0.03, 0), (0.04, 0.045, 0.012)))
    obj('Pad', decal(pad, c, n), white, P)
    btn = merge(G['bm_box'](0.045, 0.012, 0.01, (-0.05, 0.0, 0.012)), G['bm_box'](0.012, 0.045, 0.01, (-0.05, 0.0, 0.012)), bm_sphere(0.009, 6, 4, (0.045, 0.012, 0.012)), bm_sphere(0.009, 6, 4, (0.06, -0.004, 0.012)))
    obj('PadButtons', decal(btn, c, n), dark, P)

def M_(name, hx, r=0.55): return mat(name, hx, r)
def std_outfit(P, pre, jacket_c, trim_c, trim2_c, tee_c, pants_c, shoe_c, toe_c, sole_c, stripe_c, sleeve_c=None):
    jp, tp = jacket(P['body'], 'Jacket', jacket_c, trim_c, trim2_c, tee_c)
    sleeves(P['arm'], sleeve_c or jacket_c, trim_c, trim2_c)
    trousers_and_shoes(P['leg'], pants_c, shoe_c, toe_c, sole_c, stripe_c, waist_parent=P['body'])
    return jp, tp
W = lambda pre: M_(pre + 'White', '#ffffff', 0.55)

def beats(P):  # backwards red cap, headphones round the neck, yellow-and-black varsity jacket
    C = lambda n, h, r=0.55: M_('Beats' + n, h, r)
    cap(P['head'], C('Cap', '#e8322e'), C('CapBrim', '#ffffff'), back=True)
    obj('HairTuft', merge(*[bm_sphere(0.06, 8, 6, tuple(A(at(u, 0.8, 0.03)[0]))) for u in (1.9, -1.9, 2.6, -2.6, math.pi)]), C('Hair', '#6b3d1f', 0.7), P['head'])
    headphones_neck(P['body'], C('Band', '#1c1d24'), C('Cup', '#1c1d24'), C('Ring', '#ffcf2a'))
    std_outfit(P, 'Beats', C('Jacket', '#ffc21a'), C('Trim', '#1c1d24'), C('Trim2', '#ffffff'), C('Tee', '#ffffff'), C('Pants', '#1c1d24'), C('Shoe', '#ffffff'), C('Toe', '#ffc21a'), C('Sole', '#ffffff'), C('Stripe', '#2a64e0'), sleeve_c=C('Sleeve', '#1c1d24'))
    badge(P['body'], 'TeeBadge', star_pts(0.06, 0.026), C('Star', '#ffc21a', 0.4))
def checkers(P):  # spiky purple hair, blue-and-white chequered headband, purple varsity jacket
    C = lambda n, h, r=0.55: M_('Check' + n, h, r)
    spiky_hair(P['head'], C('Hair', '#7a3fe0')); checker_band(P['head'], C('Band1', '#ffffff'), C('Band2', '#2f55d6'), z=0.82, out=0.045)
    std_outfit(P, 'Check', C('Jacket', '#7c45d8'), C('Trim', '#ffffff'), C('Trim2', '#5a2fb0'), C('Tee', '#ffffff'), C('Pants', '#2a2340'), C('Shoe', '#ffffff'), C('Toe', '#8f5ae8'), C('Sole', '#ffffff'), C('Stripe', '#7c45d8'))
    badge(P['body'], 'TeeBadge', [(x * 0.55, y * 0.55) for x, y in star_pts(0.1, 0.045)], C('Star', '#7c45d8', 0.4))
def bow(P):  # long pink hair, a big bow, pink varsity jacket, heart tee, lashes
    C = lambda n, h, r=0.55: M_('Bow' + n, h, r)
    long_hair(P['head'], C('Hair', '#e0507e')); big_bow(P['head'], C('Ribbon', '#ff3f8e', 0.45), C('Knot', '#d42a74'), at_u=0.3, z=0.97, size=1.25)
    std_outfit(P, 'Bow', C('Jacket', '#ff5fa0'), C('Trim', '#ffffff'), C('Trim2', '#ff8fc0'), C('Tee', '#ffffff'), C('Pants', '#ff8fc0'), C('Shoe', '#ffffff'), C('Toe', '#ff5fa0'), C('Sole', '#ffffff'), C('Stripe', '#ff5fa0'))
    badge(P['body'], 'TeeHeart', HEART, C('Heart', '#ff3f8e', 0.4), z=0.3)
    lashes(P['body'], C('Lash', '#1a1420', 0.5))
def froggy(P):  # frog bucket hat, green jacket, orange backpack
    C = lambda n, h, r=0.55: M_('Frog' + n, h, r)
    bucket_hat(P['head'], C('Hat', '#4fc23a'), C('Band', '#2f8f2a'), C('Brim', '#5fd04a')); frog_eyes(P['head'], C('Eye', '#ffffff', 0.3), C('Pupil', '#14161f', 0.2), C('Lid', '#4fc23a'))
    std_outfit(P, 'Frog', C('Jacket', '#58c43a'), C('Trim', '#ffffff'), C('Trim2', '#2f8f2a'), C('Tee', '#ffffff'), C('Pants', '#2a4a2a'), C('Shoe', '#ffffff'), C('Toe', '#58c43a'), C('Sole', '#ffffff'), C('Stripe', '#ff8a2a'))
    backpack(P['body'], C('Pack', '#ff8a2a', 0.5), C('PackDark', '#e0681a'))
def ace(P):  # brown aviator cap, pink-white goggles, a big orange ponytail, orange jacket with a star tee
    C = lambda n, h, r=0.55: M_('Ace' + n, h, r)
    aviator_cap(P['head'], C('Cap', '#6b3d1f', 0.65)); goggles(P['head'], C('Goggle', '#ff7fb0', 0.35), C('Lens', '#ffffff', 0.08), C('Strap', '#6b3d1f'), z=0.9, up=0.3, k=1.0)
    ponytail(P['head'], C('Hair', '#ff8a1a', 0.6), C('HairTip', '#ffb03a', 0.6))
    std_outfit(P, 'Ace', C('Jacket', '#ff8a1a'), C('Trim', '#ffffff'), C('Trim2', '#ffcf2a'), C('Tee', '#2a2026'), C('Pants', '#2a2026'), C('Shoe', '#ffffff'), C('Toe', '#ff8a1a'), C('Sole', '#ffffff'), C('Stripe', '#ff8a1a'))
    badge(P['body'], 'TeeStar', star_pts(0.07, 0.03), C('Star', '#ffcf2a', 0.4))
    lashes(P['body'], C('Lash', '#1a1420', 0.5))
def pixel(P):  # cat-ear headphones, teal gamer hoodie with a controller
    C = lambda n, h, r=0.55: M_('Pixel' + n, h, r)
    headphones_head(P['head'], C('Band', '#ff6fb5', 0.45), C('Cup', '#ff6fb5', 0.4), C('Ring', '#2a2d3a'), ears=C('Ear', '#ff6fb5', 0.45), ear_in=C('EarIn', '#ffd0e4', 0.5))
    hoodie(P['body'], C('Hoodie', '#2fd0c4'), C('Trim', '#ffffff'), C('Pocket', '#26b3a8'))
    controller(P['body'], C('Pad', '#ffffff', 0.45), C('PadBtn', '#2a2d3a'), z=0.3)
    sleeves(P['arm'], C('Hoodie2', '#2fd0c4'), C('Cuff', '#26b3a8'))
    trousers_and_shoes(P['leg'], C('Pants', '#2a2d3a'), C('Shoe', '#ffffff'), C('Toe', '#2fd0c4'), C('Sole', '#ffffff'), C('Stripe', '#ff6fb5'), waist_parent=P['body'])
FLAME_LOGO = [(x * 0.9, y * 0.9) for x, y in FLAME]
def blaze(P):  # red-and-yellow cap with a flame, red varsity jacket, flame tee
    C = lambda n, h, r=0.55: M_('Blaze' + n, h, r)
    cap(P['head'], C('Cap', '#e8322e'), C('CapBrim', '#ffc21a'), back=False, logo=FLAME_LOGO, logo_col=C('Logo', '#ffc21a', 0.4))
    std_outfit(P, 'Blaze', C('Jacket', '#e0302a'), C('Trim', '#ffffff'), C('Trim2', '#ffc21a'), C('Tee', '#e0302a'), C('Pants', '#2a1d1d'), C('Shoe', '#ffffff'), C('Toe', '#e0302a'), C('Sole', '#ffffff'), C('Stripe', '#ffc21a'))
    badge(P['body'], 'TeeFlame', FLAME, C('Flame', '#ffc21a', 0.4), scale=1.3); badge(P['body'], 'TeeFlameIn', FLAME, C('FlameIn', '#ff7a1f', 0.4), scale=0.7, out=0.03)
def stella(P):  # purple space buns with star clips, chequered headband, lilac jacket with a star, lashes
    C = lambda n, h, r=0.55: M_('Stella' + n, h, r)
    space_buns(P['head'], C('Hair', '#9a4fe0'), C('Clip', '#ffc21a', 0.35)); checker_band(P['head'], C('Band1', '#ffffff'), C('Band2', '#9a4fe0'), z=0.8, out=0.045, rows=1)
    std_outfit(P, 'Stella', C('Jacket', '#a86ae8'), C('Trim', '#ffffff'), C('Trim2', '#7a3fc8'), C('Tee', '#7a3fc8'), C('Pants', '#7a3fc8'), C('Shoe', '#ffffff'), C('Toe', '#a86ae8'), C('Sole', '#ffffff'), C('Stripe', '#ffc21a'))
    badge(P['body'], 'TeeStar', star_pts(0.08, 0.035), C('Star', '#ffc21a', 0.4))
    lashes(P['body'], C('Lash', '#1a1420', 0.5))
def frost(P):  # icy spiky hair, orange ski goggles, black jacket with neon-blue trim
    C = lambda n, h, r=0.55: M_('Frost' + n, h, r)
    spiky_hair(P['head'], C('Hair', '#3fb4ff'), front=False); ski_goggles(P['head'], C('Frame', '#2f8fe0', 0.4), C('Lens', '#ffb21a', 0.08), C('Strap', '#1c1d24'))
    std_outfit(P, 'Frost', C('Jacket', '#1c1f2a'), C('Trim', '#3fd6ff', 0.3), C('Trim2', '#3fd6ff', 0.3), C('Tee', '#1c1f2a'), C('Pants', '#1c1f2a'), C('Shoe', '#ffffff'), C('Toe', '#3fb4ff'), C('Sole', '#ffffff'), C('Stripe', '#3fd6ff'))
    badge(P['body'], 'TeeBolt', BOLT, C('Bolt', '#3fd6ff', 0.3))

# id: (name, builder, preview body colour from the sheet)
CHARS = {'bolt': ('Bolt', bolt, '#3f8ff0'), 'beats': ('Beats', beats, '#ffc21a'), 'checkers': ('Checkers', checkers, '#9a5ae8'), 'bow': ('Bow', bow, '#ff7fb0'),
         'froggy': ('Froggy', froggy, '#7ed33a'), 'ace': ('Ace', ace, '#ffab2a'), 'pixel': ('Pixel', pixel, '#2fd0c4'), 'blaze': ('Blaze', blaze, '#ffb21a'),
         'stella': ('Stella', stella, '#c08af0'), 'frost': ('Frost', frost, '#3f8ff0')}


def build(cid):
    name, fn, _ = CHARS[cid]
    P = {'head': empty('CharHead', anchor), 'body': empty('CharBody', body), 'arm': {n: empty('CharArm' + n, a) for n, a in ARM.items()}, 'leg': {n: empty('CharLeg' + n, l) for n, l in LEG.items()}}
    P['head']['charName'] = name; fn(P)
    for o in list(bpy.data.objects):  # this character's look: no base outfit, no base head items
        nm = o.name
        chain = []; q = o
        while q: chain.append(q.name); q = q.parent
        if any(c.startswith('Char') for c in chain): continue
        if nm.startswith(BASE_HIDE) or any(c.startswith('Hat') and c[3:].isdigit() for c in chain): o.hide_render = True; o.hide_set(True)
    parts = [P['head'], P['body'], *P['arm'].values(), *P['leg'].values()]
    t = sum(tris(o) for p in parts for o in p.children_recursive); print(cid, 'triangles', t)
    return P, parts

def slim(parts, budget=5500):
    meshes = [o for p in parts for o in p.children_recursive if o.type == 'MESH']; total = sum(tris(o) for o in meshes)
    if total <= budget: return total
    r = budget / total
    for o in meshes:
        if tris(o) < 120: continue
        bpy.context.view_layer.objects.active = o; m = o.modifiers.new('slim', 'DECIMATE'); m.ratio = max(0.3, r * 0.92)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='slim')
    return sum(tris(o) for o in meshes)
def export_char(cid, parts):
    print(cid, 'after slimming', slim(parts))
    # one small glb: the five Char* groups under a root, each carrying where it hangs (the game re-parents them)
    croot = empty('Char_' + cid); keep = {}
    for p in parts:
        keep[p.name] = (p.parent, p.matrix_parent_inverse.copy()); p['attach'] = p.parent.name; p.parent = croot
    out = os.path.join(REPO, 'client/public/models/char-%s.glb' % cid); export_glb(out, croot)
    for p in parts: p.parent = keep[p.name][0]
    print('wrote', out, os.path.getsize(out) // 1024, 'KB')

def preview(out, paint='#3f8ff0', w=900, h=1000):
    sc = bpy.context.scene
    def lin(hx):
        hx = hx.lstrip('#'); c = [int(hx[i:i + 2], 16) / 255 for i in (0, 2, 4)]; return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
    bpy.data.materials['Paint'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(paint), 1)
    O['ArmR'].rotation_euler = (math.radians(-20), math.radians(-150), 0)  # a fist up, like the sheet
    bpy.ops.mesh.primitive_plane_add(size=30); fl = bpy.context.object; fm = bpy.data.materials.new('floor'); fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.21, 0.26, 1); fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.35; fl.data.materials.append(fm)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.95, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(-30))); bpy.context.object.data.energy = 3.2
    bpy.ops.object.light_add(type='AREA', location=(-1.5, 2.5, 2.2)); L_ = bpy.context.object; L_.data.energy = 120; L_.data.size = 3; L_.rotation_euler = (Vector((0, 0, 0.8)) - L_.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam
    tgt = Vector((0, 0, 0.72)); az, el, d = math.radians(float(os.environ.get('CP_AZ', 18))), math.radians(8), 3.6
    cam.location = tgt + d * Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))); cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 60
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.filepath = out; sc.view_settings.view_transform = 'Standard'
    bpy.ops.render.render(write_still=True)

def thumb(out, paint, size=160):  # a picker picture: head and shoulders, transparent background
    sc = bpy.context.scene
    def lin(hx):
        hx = hx.lstrip('#'); c = [int(hx[i:i + 2], 16) / 255 for i in (0, 2, 4)]; return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
    bpy.data.materials['Paint'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(paint), 1)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.8, 0.9, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1.4
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(45), 0, math.radians(-25))); bpy.context.object.data.energy = 3.0
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam
    tgt = Vector((0, 0, 0.98)); az = math.radians(15); cam.location = tgt + 2.1 * Vector((math.sin(az), math.cos(az), 0.1)); cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 70
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = True; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = size; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = out; sc.view_settings.view_transform = 'Standard'; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    pv = None
    if '--preview' in args: i = args.index('--preview'); pv = args[i + 1]; args = args[:i] + args[i + 2:]
    th = '--thumb' in args; args = [a for a in args if a != '--thumb']
    ids = args or list(CHARS)
    for cid in ids:
        P, parts = build(cid)
        if pv:
            if os.environ.get('SLIM'): slim(parts)
            preview(pv, CHARS[cid][2])
        elif th: thumb(os.path.join(REPO, 'client/public/chars/%s.png' % cid), CHARS[cid][2])
        else: export_char(cid, parts)
