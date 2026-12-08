# Bumpy Karts bumper car, v1.41.5 (bright candy redesign).  Run: python3 art/bumpy_kart.py  -> client/public/models/bumper.glb + art/bumpy-kart.blend
# Blender: Z up, the car faces +Y (the game turns this into facing -z). Ground is z = 0.
# Node names the game needs: BumpRoot (root), Cap* (glowing ball on the pole), Seat (empty where the rider's bottom goes).
# Materials: Paint (racer colour), PaintDark (bumper ring, a deeper shade of the racer colour), White, Cushion, Chrome, Dark, Under, Lamp, TailLamp, Spark.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
from bbb_common import reset, mat, obj, empty, bm_cyl, bm_sphere, bm_tube, merge, tris, export_glb

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
reset()
M = dict(paint=mat('Paint', '#ff6a1a', 0.22), ring=mat('PaintDark', '#c2410a', 0.35), white=mat('White', '#ffffff', 0.3), cushion=mat('Cushion', '#fff4e2', 0.55),
         chrome=mat('Chrome', '#e6ebf2', 0.18, 0.9), dark=mat('Dark', '#262a36', 0.45), under=mat('Under', '#1b1f2a', 0.8),
         lamp=mat('Lamp', '#fff6c8', 0.2, emit='#fff6c8'), tail=mat('TailLamp', '#ff3048', 0.2, emit='#ff3048'), spark=mat('Spark', '#ffd23a', 0.2, emit='#ffd23a'))

def rbox(sx, sy, sz, c, bevel, seg=4):  # rounded box
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts); return bm

def ring_tube(a, b, n, r, z, seg=12, steps=64):  # closed tube along a superellipse (an inflated bumper)
    bm = bmesh.new(); pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps; ct, st = math.cos(t), math.sin(t)
        pts.append(Vector((a * math.copysign(abs(ct) ** (2 / n), ct), b * math.copysign(abs(st) ** (2 / n), st), z)))
    rings = []
    for i, p in enumerate(pts):
        d = (pts[(i + 1) % steps] - pts[i - 1]).normalized(); u = d.cross(Vector((0, 0, 1))).normalized(); v = Vector((0, 0, 1))
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / seg) * 1.0 + v * math.sin(2 * math.pi * k / seg) * 0.85) * r) for k in range(seg)])
    for i in range(steps):
        A, B = rings[i], rings[(i + 1) % steps]
        for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

root = empty('BumpRoot')
# inflated bumper ring and the floor pan inside it
obj('BumpRubber', ring_tube(1.0, 1.24, 4.0, 0.23, 0.33), M['ring'], root)
obj('BumpUnder', bm_cyl(1.0, 1.0, 0.12, 40, (0, 0, 0.2)), M['under'], root).scale = (1.0, 1.22, 1)
# candy body: a low tub, a rounded hood in front, a tall backrest behind, two arm rests
obj('BumpBody', merge(rbox(1.3, 1.82, 0.42, (0, 0, 0.6), 0.17), rbox(1.18, 0.74, 0.36, (0, 0.52, 0.94), 0.16), rbox(1.2, 0.34, 0.66, (0, -0.74, 1.05), 0.15),
                      rbox(0.2, 0.86, 0.22, (-0.56, -0.18, 0.9), 0.09), rbox(0.2, 0.86, 0.22, (0.56, -0.18, 0.9), 0.09)), M['paint'], root)
# white racing stripe over the hood and a white band round the tub
obj('BumpWhite', merge(rbox(0.24, 0.76, 0.03, (0, 0.52, 1.118), 0.012, 2), rbox(0.24, 0.36, 0.03, (0, -0.74, 1.375), 0.012, 2),
                       rbox(1.335, 1.855, 0.07, (0, 0, 0.68), 0.05, 3)), M['white'], root)
obj('BumpSeat', merge(rbox(0.84, 0.62, 0.12, (0, -0.28, 0.84), 0.05, 3), rbox(0.84, 0.12, 0.42, (0, -0.56, 1.04), 0.05, 3)), M['cushion'], root)
# lamps
obj('BumpLamp', merge(bm_sphere(1, 14, 8, (-0.4, 0.9, 0.7), (0.11, 0.05, 0.08)), bm_sphere(1, 14, 8, (0.4, 0.9, 0.7), (0.11, 0.05, 0.08))), M['lamp'], root)
obj('BumpTail', merge(rbox(0.22, 0.04, 0.08, (-0.38, -0.915, 0.72), 0.02, 2), rbox(0.22, 0.04, 0.08, (0.38, -0.915, 0.72), 0.02, 2)), M['tail'], root)
# steering wheel on a short column
wheel = [(0.16 * math.cos(math.radians(a)), 0.16 * math.sin(math.radians(a)) * math.cos(0.6), 0.16 * math.sin(math.radians(a)) * math.sin(0.6)) for a in range(0, 361, 20)]
obj('BumpWheel', merge(bm_tube([(x, 0.12 + y, 1.3 + z) for x, y, z in wheel], 0.028, 8, cap=False), bm_tube([(0, 0.3, 1.08), (0, 0.12, 1.3)], 0.03, 8),
                       bm_sphere(0.045, 10, 6, (0, 0.12, 1.3))), M['dark'], root)
# the pole and its glowing ball
obj('BumpChrome', bm_cyl(0.035, 0.03, 1.2, 12, (0, -0.84, 1.95)), M['chrome'], root)
obj('Cap', bm_sphere(0.11, 16, 10, (0, -0.84, 2.6)), M['spark'], root)
empty('Seat', root, (0, -0.28, 0.9))

print('Bumper triangles:', sum(tris(o) for o in bpy.data.objects))
export_glb(os.path.join(REPO, 'client/public/models/bumper.glb'), root)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'bumpy-kart.blend'))
print('wrote bumper.glb', os.path.getsize(os.path.join(REPO, 'client/public/models/bumper.glb')) // 1024, 'KB')
