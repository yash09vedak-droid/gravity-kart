# v1.62.1: the chunky toy kart from Yash's menu mockup (15 Dec). Run headless:  python3 art/gk_kart_toy.py   (bpy 4.x/5.x)
# Writes client/public/models/kart.glb and art/gk-kart-toy.blend.
# Contract kept from the old kart (client/models.js, game.js): KartRoot > Body (Paint, re-coloured per racer), Chrome, Dark, Rubber, White,
# Light; Bar (empty at the same spot, the rider's hands) > BarChrome, BarGrip, BarMitts (the white knobs), Lever. Blender +Y = kart front,
# +Z up, wheel bottoms on z = 0. Wheel spots match WHEELS in game.js (x ±0.56, front y +0.62, rear y -0.64).
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
OLD = os.path.join(ROOT, 'client/public/models/kart.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
# keep the old steering bar (hands, knobs and brake lever already line up with the rider)
bpy.ops.import_scene.gltf(filepath=OLD)
for n in ['Body', 'Chrome', 'Dark', 'Rubber', 'White']:
    o = bpy.data.objects.get(n)
    if o: bpy.data.objects.remove(o, do_unlink=True)
root = bpy.data.objects['KartRoot']; bar = bpy.data.objects['Bar']

def mat(name, col, rough=0.45, metal=0.0, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.5
    return m
M = {'Paint': mat('Paint', (1.0, 0.72, 0.04), 0.3), 'Dark': mat('Dark', (0.035, 0.04, 0.05), 0.55), 'Chrome': mat('Chrome', (0.72, 0.74, 0.78), 0.25, 0.9),
     'Rubber': mat('Rubber', (0.025, 0.025, 0.03), 0.85), 'White': mat('White', (0.95, 0.95, 0.95), 0.4), 'Light': mat('Light', (1.0, 0.97, 0.8), 0.2, 0, (1.0, 0.95, 0.7))}

parts = {k: [] for k in M}
def add(kind, obj): parts[kind].append(obj)
def rbox(kind, size, loc, bev=0.08, seg=3, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    m = o.modifiers.new('b', 'BEVEL'); m.width = bev; m.segments = seg; m.limit_method = 'NONE'
    bpy.ops.object.modifier_apply(modifier='b'); add(kind, o); return o
def cyl(kind, r, depth, loc, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts); o = bpy.context.object; add(kind, o); return o
def sph(kind, r, loc, scale=(1, 1, 1), seg=16):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2); o = bpy.context.object; o.scale = scale
    bpy.ops.object.transform_apply(scale=True); add(kind, o); return o
def tube(kind, a, b, r, verts=12):
    a, b = Vector(a), Vector(b); d = b - a
    o = cyl(kind, r, d.length, (a + b) / 2, verts=verts); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); return o

# ---- yellow body: a short, tall, rounded toy tub ----
rbox('Paint', (0.86, 1.50, 0.24), (0, -0.08, 0.30), 0.11)             # main tub, low
rbox('Paint', (0.84, 0.56, 0.32), (0, 0.72, 0.36), 0.155)             # rounded nose
rbox('Paint', (0.56, 0.42, 0.16), (0, 0.46, 0.50), 0.075)             # cowl in front of the bar
for sx in (-1, 1):
    m = rbox('Paint', (0.30, 0.58, 0.10), (sx * 0.56, 0.60, 0.47), 0.05)  # front mudguards over the wheels
    m.rotation_euler = (math.radians(-6), 0, 0)
    rbox('Paint', (0.16, 0.56, 0.20), (sx * 0.40, -0.50, 0.40), 0.075) # slim side pods beside the seat
    rbox('Paint', (0.035, 0.26, 0.22), (sx * 0.52, -1.02, 0.92), 0.012, 2)  # wing end plates
rbox('Paint', (0.62, 0.30, 0.26), (0, -0.92, 0.40), 0.10)             # small rear deck under the wing

# ---- dark parts: seat, column, bumper, wing, floor ----
rbox('Dark', (0.50, 0.48, 0.12), (0, -0.42, 0.50), 0.05)              # seat cushion
rbox('Dark', (0.52, 0.12, 0.46), (0, -0.70, 0.72), 0.05, 3, rot=(math.radians(-14), 0, 0))  # backrest
for sx in (-1, 1): rbox('Dark', (0.08, 0.42, 0.20), (sx * 0.27, -0.46, 0.60), 0.03, 2)   # side bolsters
tube('Dark', (0, 0.34, 0.44), (0, 0.10, 0.60), 0.035)                  # steering column
rbox('Dark', (0.96, 0.10, 0.10), (0, 1.03, 0.22), 0.045)              # front bumper
rbox('Dark', (1.10, 0.30, 0.045), (0, -1.02, 1.02), 0.02, 2, rot=(math.radians(-8), 0, 0))  # rear wing
for sx in (-1, 1): tube('Dark', (sx * 0.28, -0.96, 0.56), (sx * 0.28, -1.02, 1.0), 0.03)  # wing struts
rbox('Dark', (0.70, 1.20, 0.05), (0, -0.05, 0.17), 0.02, 1)           # floor pan

# ---- headlights and chrome ----
for sx in (-1, 1):
    sph('Light', 0.085, (sx * 0.22, 0.99, 0.42), (1, 0.45, 1), 12)
    cyl('Chrome', 0.1, 0.03, (sx * 0.22, 0.975, 0.42), rot=(math.radians(90), 0, 0), verts=16)   # light rims
tube('Chrome', (0.26, -1.0, 0.30), (0.26, -1.22, 0.30), 0.045, 16)     # exhaust

# ---- fat tyres with grey hubs ----
R, W = 0.215, 0.22
for (x, y) in [(-0.56, 0.62), (0.56, 0.62), (-0.56, -0.64), (0.56, -0.64)]:
    t = cyl('Rubber', R, W, (x, y, R), rot=(0, math.radians(90), 0), verts=22)
    m = t.modifiers.new('b', 'BEVEL'); m.width = 0.05; m.segments = 2; m.limit_method = 'NONE'; bpy.context.view_layer.objects.active = t; bpy.ops.object.modifier_apply(modifier='b')
    sx = 1 if x > 0 else -1
    cyl('Chrome', 0.115, 0.04, (x + sx * (W / 2), y, R), rot=(0, math.radians(90), 0), verts=16)   # hub
    cyl('Chrome', 0.04, 0.06, (x + sx * (W / 2 + 0.02), y, R), rot=(0, math.radians(90), 0), verts=12)  # hub cap

# ---- join each material into one mesh under KartRoot ----
names = {'Paint': 'Body', 'Dark': 'Dark', 'Chrome': 'Chrome', 'Rubber': 'Rubber', 'White': 'White', 'Light': 'Light'}
for kind, objs in parts.items():
    if not objs: continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.object; o.name = names[kind]; o.data.name = names[kind]
    o.data.materials.clear(); o.data.materials.append(M[kind])
    for p in o.data.polygons: p.use_smooth = True
    wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; bpy.ops.object.modifier_apply(modifier='wn')
    o.parent = root
# the old bar keeps its own materials (Chrome/Dark/White/Grey); point them at ours so the colours match
for o in bar.children_recursive:
    if o.type == 'MESH':
        for s in o.material_slots:
            if s.material and s.material.name.split('.')[0] in M: s.material = M[s.material.name.split('.')[0]]

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('triangles', tris)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'gk-kart-toy.blend'))
bpy.ops.export_scene.gltf(filepath=OLD, export_format='GLB', export_apply=True, export_yup=True)
print('wrote', OLD, os.path.getsize(OLD), 'bytes')
