# v1.70.2: the SKI kart for the Ski Flying snow map: the toy kart's tub and rider seat on four skis instead of wheels. Run headless:  python3 art/ski_kart.py   (bpy 4.x/5.x)
# Writes client/public/models/kart-ski.glb and art/gk-kart-ski.blend (kart.glb is only READ, for the steering bar).
# Nodes the game uses: Bar, Lever, Body (as every kart); SteerL/SteerR (turn with the steering) > TiltL/TiltR (roll like a real ski on its edge) > SkiFL/SkiFR;
# RunnerL/RunnerR are the two fixed rear sliders. Material 'Ski' is the ski colour; 'Paint' is re-coloured per racer.
# Contract kept from the old kart (client/models.js, game.js): KartRoot > Body (Paint, re-coloured per racer), Chrome, Dark, Rubber, White,
# Light; Bar (empty at the same spot, the rider's hands) > BarChrome, BarGrip, BarMitts (the white knobs), Lever. Blender +Y = kart front,
# +Z up, wheel bottoms on z = 0. Wheel spots match WHEELS in game.js (x ±0.56, front y +0.62, rear y -0.64).
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
OLD = os.path.join(ROOT, 'client/public/models/kart.glb'); OUT = os.path.join(ROOT, 'client/public/models/kart-ski.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
# keep the old steering bar (hands, knobs and brake lever already line up with the rider)
bpy.ops.import_scene.gltf(filepath=OLD)
# kart.glb is the wheeled toy kart: keep ONLY its steering bar (with the grips and mitts) and the brake lever, throw everything else away
root = bpy.data.objects['KartRoot']; bar = bpy.data.objects['Bar']
keep = {root, bar, *bar.children_recursive}; keep |= {o for o in bpy.data.objects if o.name.startswith('Lever')}
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o, do_unlink=True)


def mat(name, col, rough=0.45, metal=0.0, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.5
    return m
M = {'Paint': mat('Paint', (1.0, 0.72, 0.04), 0.3), 'Dark': mat('Dark', (0.035, 0.04, 0.05), 0.55), 'Chrome': mat('Chrome', (0.72, 0.74, 0.78), 0.25, 0.9),
     'Rubber': mat('Rubber', (0.025, 0.025, 0.03), 0.85), 'White': mat('White', (0.95, 0.95, 0.95), 0.4), 'Light': mat('Light', (1.0, 0.97, 0.8), 0.2, 0, (1.0, 0.95, 0.7)), 'Ski': mat('Ski', (0.08, 0.30, 0.78), 0.3)}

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

# ---- yellow body: the same tub, no wheel arches; fused into one soft shell ----
shell = []
def body(*a, **k): o = rbox('Paint', *a, **k); parts['Paint'].remove(o); shell.append(o); return o
body((0.88, 1.50, 0.28), (0, -0.08, 0.33), 0.13)               # main tub, low
def sbody(r, loc, scale, seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2); o = bpy.context.object; o.scale = scale
    bpy.ops.object.transform_apply(scale=True); shell.append(o); return o
sbody(0.5, (0, 0.78, 0.40), (0.9, 1.35, 0.62))                  # a pointed, bullet-shaped nose
for sx in (-1, 1): sbody(0.2, (sx * 0.56, 0.64, 0.40), (0.55, 1.5, 0.42), 16)   # fairings that cover the front ski mounts
for sx in (-1, 1): sbody(0.2, (sx * 0.56, -0.64, 0.40), (0.55, 1.6, 0.40), 16)  # and the rear ones
body((0.40, 0.40, 0.20), (0, 0.20, 0.62), 0.08)                # raised cowl under the windscreen
body((0.58, 0.44, 0.18), (0, 0.46, 0.52), 0.08)                # cowl in front of the bar
for sx in (-1, 1):
    body((0.18, 0.58, 0.22), (sx * 0.40, -0.50, 0.42), 0.08)   # slim side pods beside the seat
    rbox('Paint', (0.035, 0.26, 0.22), (sx * 0.52, -1.02, 0.94), 0.012, 2)  # wing end plates
body((0.64, 0.32, 0.28), (0, -0.92, 0.42), 0.11)               # small rear deck under the wing
bpy.ops.object.select_all(action='DESELECT')
for o in shell: o.select_set(True)
bpy.context.view_layer.objects.active = shell[0]; bpy.ops.object.transform_apply(rotation=True); bpy.ops.object.join(); sh = bpy.context.object
for kind, cfg in (('REMESH', dict(mode='VOXEL', voxel_size=0.018)), ('SMOOTH', dict(factor=0.6, iterations=3))):
    m = sh.modifiers.new(kind, kind)
    for k, v in cfg.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
m = sh.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, 1300 / len(sh.data.polygons)); bpy.ops.object.modifier_apply(modifier='dec')
parts['Paint'].append(sh)

# ---- dark parts: seat, column, bumper, wing, floor ----
rbox('Dark', (0.50, 0.48, 0.12), (0, -0.42, 0.52), 0.05)
rbox('Dark', (0.52, 0.12, 0.46), (0, -0.70, 0.74), 0.05, 3, rot=(math.radians(-14), 0, 0))
for sx in (-1, 1): rbox('Dark', (0.08, 0.42, 0.20), (sx * 0.27, -0.46, 0.62), 0.03, 2)
tube('Dark', (0, 0.34, 0.46), (0, 0.10, 0.62), 0.035)
rbox('Dark', (0.96, 0.10, 0.10), (0, 1.03, 0.26), 0.045)
rbox('Dark', (1.10, 0.30, 0.045), (0, -1.02, 1.04), 0.02, 2, rot=(math.radians(-8), 0, 0))
for sx in (-1, 1): tube('Dark', (sx * 0.28, -0.96, 0.58), (sx * 0.28, -1.02, 1.02), 0.03)
rbox('Dark', (0.70, 1.20, 0.05), (0, -0.05, 0.19), 0.02, 1)
for sx in (-1, 1):
    sph('Light', 0.085, (sx * 0.22, 0.99, 0.44), (1, 0.45, 1), 12)
    cyl('Chrome', 0.1, 0.03, (sx * 0.22, 0.975, 0.44), rot=(math.radians(90), 0, 0), verts=16)

rbox('White', (0.12, 1.9, 0.015), (0, 0.05, 0.575), 0.006, 1)           # racing stripe down the middle
for sx in (-1, 1): rbox('White', (0.04, 1.2, 0.015), (sx * 0.27, -0.10, 0.55), 0.006, 1)
rbox('Dark', (0.46, 0.05, 0.22), (0, 0.30, 0.74), 0.02, 2, rot=(math.radians(-38), 0, 0))   # windscreen
rbox('Chrome', (0.50, 0.035, 0.035), (0, 0.38, 0.64), 0.012, 1)                          # its frame
rbox('Light', (0.5, 0.04, 0.05), (0, -1.1, 0.44), 0.02, 1)                                # tail light bar
# ---- skis: front pair steer and tilt, rear pair are fixed sliders ----
SKI_Z = 0.035   # the ski sole is on z = 0
def empty(name, loc, parent):
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e); e.parent = parent; e.location = loc; return e
def ski(name, centre, length, steerable, side):
    """one ski: plate with an upturned tip, a bolt-on strut up to the tub. Returns nothing; objects hang under the right empties."""
    cx, cy = centre
    if steerable:
        st = empty('Steer' + side, (cx, cy, 0.25), root); ti = empty('Tilt' + side, (0, 0, 0), st); bpy.context.view_layer.update(); par = ti; ox, oy, oz = cx, cy, 0.25
    else:
        par = empty('Runner' + side, (cx, cy, 0.0), root); ox, oy, oz = cx, cy, 0.0
    objs = []
    def piece(mname, size, loc, bev, rot=(0, 0, 0), seg=2):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(loc[0] + ox, loc[1] + oy, loc[2] + oz), rotation=rot); o = bpy.context.object; o.scale = size
        bpy.ops.object.transform_apply(scale=True)
        m = o.modifiers.new('b', 'BEVEL'); m.width = bev; m.segments = seg; m.limit_method = 'NONE'; bpy.ops.object.modifier_apply(modifier='b')
        o.name = mname; objs.append(o); return o
    zc = SKI_Z - oz
    plate = piece('SkiPlate', (0.15, length, 0.045), (0, 0, zc), 0.018)
    tip = piece('SkiTip', (0.15, 0.24, 0.04), (0, length / 2 + 0.07, zc + 0.045), 0.016, rot=(math.radians(26), 0, 0))
    tail = piece('SkiTail', (0.15, 0.14, 0.04), (0, -length / 2 - 0.02, zc + 0.012), 0.016, rot=(math.radians(-12), 0, 0))
    edge = piece('SkiEdge', (0.17, length * 0.9, 0.012), (0, 0, zc - 0.022), 0.004, seg=1)
    strut_top = 0.34 - oz
    def rod(mname, p0, p1, r, mat):
        a0, a1 = Vector(p0), Vector(p1); d = a1 - a0
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, location=tuple((a0 + a1) / 2 + Vector((ox, oy, oz))), vertices=12); o = bpy.context.object
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); o.name = mname; o.data.materials.append(mat); objs.append(o); return o
    base = zc + 0.04
    for sgn in (-1, 1):   # an A-frame: two legs from the ski up to one point under the tub, and a spring on the middle
        rod('SkiArm', (0, sgn * length * 0.24, base), (0, 0, strut_top), 0.022, M['Dark'])
    rod('SkiSpring', (0, 0, base + 0.03), (0, 0, strut_top - 0.03), 0.038, M['Chrome'])
    bind = piece('SkiBinding', (0.11, 0.26, 0.05), (0, 0, zc + 0.045), 0.02); bind.data.materials.append(M['Dark'])
    stripe = piece('SkiStripe', (0.05, length * 0.8, 0.008), (0, 0, zc + 0.026), 0.003, seg=1); stripe.data.materials.append(M['White'])
    for o in (plate, tip, tail): o.data.materials.append(M['Ski'])
    edge.data.materials.append(M['Chrome'])
    bpy.context.view_layer.update()   # so the parent's world matrix is real before the offset is taken
    for o in objs:
        for p in o.data.polygons: p.use_smooth = True
        o.parent = par; o.matrix_parent_inverse = par.matrix_world.inverted()
    return par
ski('FL', (-0.56, 0.62), 0.95, True, 'L'); ski('FR', (0.56, 0.62), 0.95, True, 'R')
ski('RL', (-0.56, -0.64), 1.10, False, 'L'); ski('RR', (0.56, -0.64), 1.10, False, 'R')
# the empties above are named SteerL/SteerR/TiltL/TiltR/RunnerL/RunnerR; also name the ski objects the plan used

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
    if kind != 'Paint':
        wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; bpy.ops.object.modifier_apply(modifier='wn')
    o.parent = root
for o in bar.children_recursive:
    if o.type == 'MESH':
        for s in o.material_slots:
            if s.material and s.material.name.split('.')[0] in M: s.material = M[s.material.name.split('.')[0]]

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('triangles', tris)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'gk-kart-ski.blend'))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
