# Lays out the jungle props like the game will and renders a Cycles preview (CPU).
# Run after gk_jungle.py.   python3 art/gk_scene_preview.py [jungle|snow] [out.png] [start|corner]
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from bbb_common import srgb
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
A = [a for a in sys.argv[1:] if not a.startswith('-')]
scene_kind = next((a for a in A if a in ('jungle', 'snow')), 'jungle'); view = next((a for a in A if a in ('start', 'corner', 'high')), 'start')
out = next((a for a in A if a.endswith('.png')), f'preview-gk-{scene_kind}-{view}.png'); SNOW = scene_kind == 'snow'
SAMPLES = int(os.environ.get('SAMPLES', 40)); RES = (int(os.environ.get('RX', 1280)), int(os.environ.get('RY', 720)))
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'gk-jungle.blend'))
rnd = random.Random(7)
ORIG = set(bpy.data.objects)  # the library props at the origin: removed again before rendering
def tree(o): return [o] + list(o.children_recursive)
def clone(name, loc, rot=0.0, sc=1.0, col=None):
    src = bpy.data.objects[name]; new = {}
    for o in tree(src):
        n = bpy.data.objects.new(o.name + '_c', o.data); bpy.context.scene.collection.objects.link(n); new[o] = n
        n.matrix_basis = o.matrix_basis.copy()
    for o, n in new.items():
        if o.parent in new: n.parent = new[o.parent]
    r = new[src]; r.location = loc; r.rotation_euler = (0, 0, rot); r.scale = (sc, sc, sc * (rnd.uniform(0.9, 1.15) if sc != 1 else 1)); return r
def plain(name, bm_fn, material, loc=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name; o.data.materials.append(material); return o
def pmat(name, hexc, rough=0.8, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*srgb(hexc), 1); p.inputs['Roughness'].default_value = rough
    if emit: p.inputs['Emission Color'].default_value = (*srgb(emit), 1); p.inputs['Emission Strength'].default_value = 1
    return m

# ---------- the road: a straight start, then a left bend (a polyline in x-y, Blender +Y = down the track) ----------
HALF = 4.2
def centre(s):  # s metres along the track
    if s < 70: return Vector((0, s, 0)), Vector((0, 1, 0))
    a = (s - 70) / 60.0; ang = a * 1.25; return Vector((0, 70, 0)) + Vector((-(1 - math.cos(ang)) * 60, math.sin(ang) * 60, 0)), Vector((-math.sin(ang), math.cos(ang), 0))
def strip(s0, s1, d0, d1, z, material, step=2.0):
    import bmesh as bm_; b = bm_.new(); rows = []; s = s0
    while True:
        s = min(s, s1); c, t = centre(s); n = Vector((t.y, -t.x, 0)); rows.append((b.verts.new(c + n * d0 + Vector((0, 0, z))), b.verts.new(c + n * d1 + Vector((0, 0, z)))))
        if s >= s1: break
        s += step
    for a, c in zip(rows, rows[1:]): b.faces.new((a[0], a[1], c[1], c[0]))
    me = bpy.data.meshes.new('strip'); b.to_mesh(me); b.free(); o = bpy.data.objects.new('strip', me); bpy.context.scene.collection.objects.link(o); me.materials.append(material)
    for p in me.polygons: p.normal  # noqa
    return o
road_m = pmat('Road', '#a7a399', 0.9)
strip(-30, 135, -HALF, HALF, 0.0, road_m)
strip(-30, 135, -HALF - 0.9, -HALF, 0.02, pmat('KerbL', '#e8c300', 0.8)); strip(-30, 135, HALF, HALF + 0.9, 0.02, pmat('KerbR', '#e8c300', 0.8))
# green barrier boards with a hazard band, built as boxes along the polyline
bar_m = pmat('Barrier', '#0f6b45', 0.7); haz_k = pmat('HazK', '#1b1b1b', 0.8); haz_y = pmat('HazY', '#f1c40f', 0.8); white = pmat('BarWhite', '#f2f2f0', 0.6)
def box(c, t, off, w, h, z, mat_, ln=2.0):
    n = Vector((t.y, -t.x, 0)); p = c + n * off; bpy.ops.mesh.primitive_cube_add(size=1, location=(p.x, p.y, z)); o = bpy.context.object
    o.scale = (w, ln, h); o.rotation_euler = (0, 0, math.atan2(-t.x, t.y)); o.data.materials.append(mat_); return o
s = -30
while s < 135:
    c, t = centre(s)
    for side in (-1, 1):
        box(c, t, side * (HALF + 0.95), 0.18, 1.1, 0.75, bar_m); box(c, t, side * (HALF + 0.85), 0.25, 0.5, 0.25, haz_k if int(s // 2) % 2 else haz_y)
        if int(s // 8) % 2 == 0: box(c, t, side * (HALF + 0.84), 0.2, 0.45, 0.8, white, 4.5)
    s += 2.0
# ground
gm = pmat('Ground', '#f1f5f8' if SNOW else '#1b4220', 0.95)
bpy.ops.mesh.primitive_plane_add(size=600, location=(-60, 70, -0.05)); bpy.context.object.data.materials.append(gm)
vm = pmat('Verge', '#dfe8ee' if SNOW else '#4a3b2a', 0.95)
strip(-30, 135, HALF + 0.9, HALF + 3.6, 0.0, vm); strip(-30, 135, -HALF - 3.6, -HALF - 0.9, 0.0, vm)
# dappled sun patches: dark blotches on the road
shade = pmat('Shade', '#000000', 1.0); shade.blend_method = 'BLEND' if hasattr(shade, 'blend_method') else None
for i in range(70):
    c, t = centre(rnd.uniform(-10, 120)); n = Vector((t.y, -t.x, 0)); p = c + n * rnd.uniform(-HALF, HALF)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1, location=(p.x, p.y, 0.03)); o = bpy.context.object; o.scale = (rnd.uniform(0.35, 1.1), rnd.uniform(0.5, 1.8), 0.01)
    o.rotation_euler = (0, 0, rnd.uniform(0, 3)); o.data.materials.append(pmat('ShadeBlot', '#8c897f' if not SNOW else '#a9b4c2', 0.95))

# ---------- vegetation ----------
def side_point(sv, d):
    c, t = centre(sv); n = Vector((t.y, -t.x, 0)); return c + n * d
def scatter(names, count, dmin, dmax, s0=-25, s1=140, sc=(0.85, 1.25), both=True):
    for i in range(count):
        sv = rnd.uniform(s0, s1); side = rnd.choice((-1, 1)) if both else 1; d = side * rnd.uniform(dmin, dmax) + (0 if side > 0 else 0)
        p = side_point(sv, d); clone(rnd.choice(names), (p.x, p.y, 0.0), rnd.uniform(0, 6.28), rnd.uniform(*sc))
scatter(['Fern_A', 'Fern_B', 'BroadLeaf_A'], 1000, 5.8, 18, sc=(1.2, 2.3)); scatter(['Hibiscus_A'], 60, 5.4, 12, sc=(1.0, 1.7)); scatter(['Flower_Pink_A'], 45, 5.4, 12, sc=(1.0, 1.7))
scatter(['RockMoss_A', 'RockMoss_B'], 22, 5.8, 15, sc=(0.8, 2.4))
scatter(['TreeBig_A', 'TreeBig_B'], 55, 10.5, 19, sc=(1.2, 1.8)); scatter(['TreeBig_A', 'TreeBig_B', 'Palm_A', 'TreeThin_A'], 170, 13, 38, sc=(0.9, 1.6)); scatter(['TreeBig_A_Lite', 'TreeBig_B_Lite', 'TreeThin_A', 'Palm_A'], 520, 30, 120, sc=(1.0, 1.8))
for i in range(60):  # vines hanging near the road under canopies
    p = side_point(rnd.uniform(0, 110), rnd.choice((-1, 1)) * rnd.uniform(6, 9)); clone('Vine_A', (p.x, p.y, rnd.uniform(5.5, 8)), rnd.uniform(0, 6))
clone('StartGate', (0, 8, 0)); clone('FinishArch', (-8, 126, 0), 0.0)
ph = side_point(2, 9.5); clone('Hut', (ph.x, ph.y, 0), math.pi / 2 * -1)
for sv in (62, 80, 96):
    c, t = centre(sv); p = side_point(sv, HALF + 3.0); clone('TyreWall', (p.x, p.y, 0), math.atan2(-t.x, t.y))

# ---------- a kart or two, from the current models (the Buddies with helmets arrive in v1.42) ----------
try:
    for glb, nm in (('kart.glb', 'Body'), ('buddy.glb', 'Buddy')):
        bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'client/public/models', glb))
    kart = bpy.data.objects.get('Body') or next(o for o in bpy.data.objects if o.name.startswith('Body')); kroot = kart.parent or kart
    buddy = bpy.data.objects.get('Buddy')
    paints = ['#ff6a1a', '#8a5cf0', '#2bb3c0']; spots = [(0.0, 3.0), (2.4, 0.5), (-2.3, -2.6)]
    for k, (x, y) in enumerate(spots):
        kc = clone(kroot.name, (x, y, 0.0), 0.0) if k else kroot
        if k == 0: kroot.location = (x, y, 0.0)
        for o in tree(kc):
            if o.type == 'MESH':
                for i, m in enumerate(o.data.materials):
                    if m and m.name.startswith('Paint'):
                        mm = m.copy(); mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(paints[k]), 1); o.material_slots[i].material = mm
        if buddy:
            b = clone('Buddy', (x, y - 0.1, 0.45), math.pi); b.scale = (0.4, 0.4, 0.4)
    if buddy:
        for o in tree(buddy): bpy.data.objects.remove(o, do_unlink=True)
except Exception as e: print('kart import skipped', e)

for o in list(ORIG):
    if o.name.endswith('_c') or o.name in ('Cam',): continue
    try: bpy.data.objects.remove(o, do_unlink=True)
    except Exception: pass

# ---------- snow: tint upward faces white by normal, using a node on every material ----------
if SNOW:
    for m in bpy.data.materials:
        if not m.use_nodes or m.name in ('Road', 'KerbL', 'KerbR', 'Barrier', 'HazK', 'HazY', 'BarWhite', 'ShadeBlot', 'Ground', 'Verge') or m.name.startswith('Paint'): continue
        nt = m.node_tree; bs = nt.nodes.get('Principled BSDF')
        if not bs: continue
        g = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); rng = nt.nodes.new('ShaderNodeMapRange'); mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        nt.links.new(g.outputs['Normal'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], rng.inputs['Value']); rng.inputs['From Min'].default_value = 0.05; rng.inputs['From Max'].default_value = 0.45
        base = bs.inputs['Base Color'].default_value; mix.inputs['A'].default_value = base; mix.inputs['B'].default_value = (*srgb('#f4f8fb'), 1)
        nt.links.new(rng.outputs['Result'], mix.inputs['Factor']); nt.links.new(mix.outputs['Result'], bs.inputs['Base Color'])
    for m in bpy.data.materials:  # roads get a little snow on the verges only, so keep them; ferns and flowers go frosty
        if m.name.startswith('LeafFern'): m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb('#6f9a86'), 1)
    for o in bpy.data.objects:
        if o.name.startswith('shade'): pass

# ---------- light, sky, camera ----------
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 4.2 if not SNOW else 2.2; sun.angle = math.radians(5); sun.color = (1.0, 0.86, 0.66) if not SNOW else (0.92, 0.95, 1.0)
so = bpy.data.objects.new('Sun', sun); bpy.context.scene.collection.objects.link(so); so.rotation_euler = (math.radians(48), 0, math.radians(-25))
w = bpy.data.worlds.new('W'); bpy.context.scene.world = w; w.use_nodes = True; nt = w.node_tree
sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_elevation = math.radians(38); sky.sun_rotation = math.radians(145); sky.air_density = 1.0
bg = nt.nodes['Background']; nt.links.new(sky.outputs[0], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.55 if not SNOW else 0.8
cam = bpy.data.cameras.new('Cam'); cam.lens = 30; co = bpy.data.objects.new('Cam', cam); bpy.context.scene.collection.objects.link(co); bpy.context.scene.camera = co
def look(o, frm, to):
    o.location = frm; d = Vector(to) - Vector(frm); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
if view == 'start': look(co, (0.4, -6.2, 2.7), (0.0, 12, 1.6))
elif view == 'corner': look(co, (1.0, 52, 3.0), (-8, 90, 1.4))
else: look(co, (-30, 20, 22), (0, 60, 3))
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 2; sc.cycles.transmission_bounces = 0; sc.cycles.volume_bounces = 0; sc.cycles.transparent_max_bounces = 2
sc.render.resolution_x, sc.render.resolution_y = RES; sc.render.resolution_percentage = 100; sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'Standard'
sc.view_settings.exposure = -0.1 if not SNOW else -0.4; sc.view_settings.look = 'None'
sc.render.filepath = os.path.join(HERE, out); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)
