# Bumpy Karts bumper car, v1.64.0: matches Yash's mockup Chaos_Club_Bumper_Kart_Arena.png (low soft toy tub sitting in a fat black
# rubber ring, ball knobs on the backrest, white side stripe, pink tail lamps, glowing rim lights, pole with a glowing ball; no tyres).
# Run: python3 art/bumpy_kart.py  -> client/public/models/bumper.glb + art/bumpy-kart.blend   (bpy 4.x/5.x)
# Blender: Z up, the car faces +Y (the game turns this into facing -z). Ground is z = 0.
# Node names the game needs: BumpRoot (root), Cap* (glowing ball on the pole; its origin is the ball's centre, because sumo.js scales it
# up during a dash), Seat (empty where the rider's bottom goes).
# Materials: Paint (racer colour), Rubber, White, Dark, Under, Chrome, Lamp, TailLamp, RimLight, Spark.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
from bbb_common import reset, mat, obj, empty, bm_cyl, bm_sphere, bm_tube, merge, tris, export_glb

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
reset()
M = dict(paint=mat('Paint', '#ff6a1a', 0.25), ring=mat('Rubber', '#121316', 0.62), white=mat('White', '#ffffff', 0.3),
         dark=mat('Dark', '#1d2029', 0.5), under=mat('Under', '#15181f', 0.85), chrome=mat('Chrome', '#c9ced8', 0.22, 0.9),
         lamp=mat('Lamp', '#fffbe8', 0.2, emit='#fff4c8'), tail=mat('TailLamp', '#ff6f8a', 0.25, emit='#ff4d6d'),
         rim=mat('RimLight', '#ffe27a', 0.2, emit='#ffd84a'), spark=mat('Spark', '#fff6c0', 0.2, emit='#ffe680'))

def rbox(sx, sy, sz, c, bevel, seg=4):  # rounded box (bmesh)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts); return bm

def soften(o, voxel, faces, smooth=0.6, iters=4):
    """Fuse overlapping pieces into one soft shell: voxel remesh, smooth, then cut back to about `faces` faces."""
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for kind, cfg in (('REMESH', dict(mode='VOXEL', voxel_size=voxel)), ('SMOOTH', dict(factor=smooth, iterations=iters)),
                      ('DECIMATE', dict(decimate_type='COLLAPSE'))):
        m = o.modifiers.new(kind, kind)
        for k, v in cfg.items(): setattr(m, k, v)
        if kind == 'DECIMATE':  # the ratio needs the face count after remesh + smooth
            dg = bpy.context.evaluated_depsgraph_get(); m.show_viewport = False
            n = len(o.evaluated_get(dg).data.polygons); m.show_viewport = True; m.ratio = min(1.0, faces / max(1, n))
        bpy.ops.object.modifier_apply(modifier=m.name)
    for p in o.data.polygons: p.use_smooth = True
    o.select_set(False); return o

def ring_tube(a, b, n, r, z, seg=12, steps=56, flat=0.8):  # closed tube along a superellipse (the inflated bumper)
    bm = bmesh.new(); pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps; ct, st = math.cos(t), math.sin(t)
        pts.append(Vector((a * math.copysign(abs(ct) ** (2 / n), ct), b * math.copysign(abs(st) ** (2 / n), st), z)))
    rings = []
    for i, p in enumerate(pts):
        d = (pts[(i + 1) % steps] - pts[i - 1]).normalized(); u = d.cross(Vector((0, 0, 1))).normalized(); v = Vector((0, 0, 1))
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg) * flat) * r) for k in range(seg)])
    for i in range(steps):
        A, B = rings[i], rings[(i + 1) % steps]
        for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

root = empty('BumpRoot')

# ---- the fat black rubber ring (the lowest part, sitting on the floor) and the dark floor pan inside it ----
RA, RB, RN, RR = 0.96, 1.2, 3.0, 0.3            # half width / half length of the centreline, squareness, tube radius
obj('BumpRubber', ring_tube(RA, RB, RN, RR, RR * 0.8 + 0.01), M['ring'], root)
obj('BumpUnder', bm_cyl(1.0, 1.0, 0.1, 40, (0, 0, 0.12)), M['under'], root).scale = (0.98, 1.2, 1)

# ---- the tub: low body, raised hood with a dash in front, short backrest behind, fused into one soft shell ----
tub = obj('BumpBody', merge(
    rbox(1.30, 1.92, 0.46, (0, 0, 0.46), 0.2),                 # low main tub
    rbox(1.22, 0.78, 0.30, (0, 0.56, 0.78), 0.14),            # hood
    rbox(0.86, 0.26, 0.22, (0, 0.24, 0.98), 0.1),             # dash the wheel comes out of
    rbox(1.24, 0.34, 0.50, (0, -0.80, 0.86), 0.15),           # backrest
    rbox(0.22, 0.98, 0.18, (-0.56, -0.18, 0.78), 0.08),       # arm rests either side of the seat
    rbox(0.22, 0.98, 0.18, (0.56, -0.18, 0.78), 0.08)), M['paint'], root)
soften(tub, 0.028, 1500)  # quads in, about 3k triangles out
# big ball knobs on the backrest corners and front fender bulbs, like the mockup
obj('BumpKnobs', merge(bm_sphere(0.15, 12, 8, (-0.56, -0.8, 1.13)), bm_sphere(0.15, 12, 8, (0.56, -0.8, 1.13)),
                       bm_sphere(1, 12, 8, (-0.5, 0.78, 0.86), (0.16, 0.18, 0.13)), bm_sphere(1, 12, 8, (0.5, 0.78, 0.86), (0.16, 0.18, 0.13))),
    M['paint'], root)

# ---- trim: white side stripes, black seat pad, lamps ----
stripe = [rbox(0.03, 1.2, 0.06, (sx * 0.665, -0.05, 0.52), 0.014, 2) for sx in (-1, 1)]
obj('BumpWhite', merge(*stripe, rbox(0.04, 0.07, 0.07, (-0.66, 0.78, 0.52), 0.02, 2), rbox(0.04, 0.07, 0.07, (0.66, 0.78, 0.52), 0.02, 2)), M['white'], root)
obj('BumpSeat', merge(rbox(0.86, 0.66, 0.1, (0, -0.3, 0.76), 0.04, 3), rbox(0.86, 0.12, 0.34, (0, -0.6, 0.94), 0.05, 3)), M['dark'], root)
obj('BumpLamp', merge(bm_sphere(1, 14, 8, (-0.36, 0.975, 0.56), (0.12, 0.05, 0.08)), bm_sphere(1, 14, 8, (0.36, 0.975, 0.56), (0.12, 0.05, 0.08))), M['lamp'], root)
obj('BumpTail', merge(rbox(0.24, 0.04, 0.09, (-0.36, -0.975, 0.52), 0.03, 2), rbox(0.24, 0.04, 0.09, (0.36, -0.975, 0.52), 0.03, 2)), M['tail'], root)
# glowing rim lights: a row of little bulbs round the top edge of the tub, fairground style
bulbs = []
for i in range(7):  # down each side
    y = -0.62 + i * 0.2
    for sx in (-1, 1): bulbs.append(bm_sphere(0.035, 6, 4, (sx * 0.66, y, 0.66)))
for i in range(4):  # across the front and back
    x = -0.39 + i * 0.26
    bulbs.append(bm_sphere(0.035, 6, 4, (x, 0.985, 0.7))); bulbs.append(bm_sphere(0.035, 6, 4, (x, -0.985, 0.66)))
obj('BumpRim', merge(*bulbs), M['rim'], root)

# ---- steering wheel on a short column out of the dash ----
wheel = [(0.17 * math.cos(math.radians(a)), 0.17 * math.sin(math.radians(a)) * math.cos(0.75), 0.17 * math.sin(math.radians(a)) * math.sin(0.75)) for a in range(0, 361, 20)]
obj('BumpWheel', merge(bm_tube([(x, 0.08 + y, 1.2 + z) for x, y, z in wheel], 0.03, 8, cap=False), bm_tube([(0, 0.26, 1.04), (0, 0.08, 1.2)], 0.032, 8),
                       bm_tube([(-0.17, 0.08, 1.2), (0.17, 0.08, 1.2)], 0.02, 6), bm_sphere(0.05, 10, 6, (0, 0.08, 1.2))), M['dark'], root)

# ---- the pole and its glowing ball (rear centre) ----
obj('BumpChrome', merge(bm_cyl(0.032, 0.026, 1.55, 12, (0, -0.86, 1.85)), bm_cyl(0.07, 0.06, 0.06, 12, (0, -0.86, 1.1))), M['chrome'], root)
cap = obj('Cap', bm_sphere(0.12, 16, 10), M['spark'], root, loc=(0, -0.86, 2.7))
empty('Seat', root, (0, -0.3, 0.81))

n = sum(tris(o) for o in bpy.data.objects)
print('Bumper triangles:', n)
export_glb(os.path.join(REPO, 'client/public/models/bumper.glb'), root)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'bumpy-kart.blend'))
print('wrote bumper.glb', os.path.getsize(os.path.join(REPO, 'client/public/models/bumper.glb')) // 1024, 'KB')
