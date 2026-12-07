# Lays out the props + a few Blob Buddies like the game does and renders art/preview-scene.png (Cycles, CPU).
# Run after bbb_buddy.py and bbb_props.py.  python3 art/bbb_scene_preview.py [out.png] [camera: chase|side]
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from bbb_common import srgb
HERE = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv if a.endswith('.png') or a in ('chase', 'side')]
out = next((a for a in args if a.endswith('.png')), 'preview-scene.png'); view = next((a for a in args if a in ('chase', 'side')), 'chase')
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'bbb-props.blend'))
with bpy.data.libraries.load(os.path.join(HERE, 'bbb-buddy.blend')) as (src, dst): dst.objects = list(src.objects)
for o in dst.objects: bpy.context.scene.collection.objects.link(o)
D = 6.0
def tree(o): return [o] + list(o.children_recursive)
def clone(name, loc, rot=0.0):
    src = bpy.data.objects[name]; bpy.ops.object.select_all(action='DESELECT')
    for o in tree(src): o.select_set(True)
    bpy.context.view_layer.objects.active = src; bpy.ops.object.duplicate(linked=True)
    r = bpy.context.view_layer.objects.active; r.location = loc; r.rotation_euler = (0, 0, rot); return r
for y in range(-10, 50, 10): clone('BridgeSeg', (0, y, D))
for y in range(-20, 60, 10):
    clone('PoolEdge', (11, y, 0)); clone('PoolEdge', (-11, y + 10, 0), math.pi)
clone('FinishGate', (0, 40, D))
def water():
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 20, 0)); w = bpy.context.object; w.scale = (22, 80, 1)
    m = bpy.data.materials.new('Water'); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*srgb('#1fa8e0'), 1); bs.inputs['Roughness'].default_value = 0.05; bs.inputs['Transmission Weight'].default_value = 0.0
    w.data.materials.append(m)
water()
SPOTS = [(-13, 8), (13, 15), (-13, 22), (13, 29)]
for k, (x, y) in enumerate(SPOTS): clone('Slingshot', (x + (0.0), y, 1.0), math.atan2(x, 12) + math.pi)
for (x, y, r) in [(-17, 4, 0), (17, 18, 0), (-17, 32, 0)]: clone('BannerTower', (x, y, 1.0), math.pi / 2)
for (x, y) in [(-21, 12), (21, 26), (-21, 38)]: clone('Tent', (x, y, 1.0))
for k in range(16): clone('Tree' if k % 3 else 'Pine', ((-1) ** k * (26 + (k * 7) % 9), -10 + k * 4, 1.0))
for (x, y) in [(-5, 6), (6, 14), (-7, 24), (4, 34)]: clone('LifeRing', (x, y, 0.05))
COLS = ['#2f8cff', '#ff4d4d', '#3ddc84', '#ffd23a', '#9b5de5']
def buddy(loc, rot, col, hat):
    b = clone('Buddy', loc, rot); paint = bpy.data.materials['Paint'].copy(); paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(col), 1)
    for o in tree(b):
        if o.type == 'MESH':
            o.data = o.data.copy()
            for i, m in enumerate(o.data.materials):
                if m and m.name.startswith('Paint'): o.data.materials[i] = paint
        if o.name.startswith('Hat') and o.name[3:4].isdigit() and int(o.name[3]) != hat:
            for d in tree(o): d.hide_render = True
    return b
run = buddy((0.1, 12, D), 0, COLS[0], 3)
for k, (x, y) in enumerate(SPOTS): buddy((x + (0.9 if x > 0 else -0.9), y - 0.9, 1.0), math.atan2(x, 12) + math.pi, COLS[k + 1], [6, 2, 4, 7][k])
for o in tree(bpy.data.objects['Buddy']): o.hide_render = True
for n in ('BridgeSeg', 'FinishGate', 'Tower', 'PoolEdge', 'Slingshot', 'LifeRing', 'Tent', 'BannerTower', 'Tree', 'Pine', 'Flag'):
    for o in tree(bpy.data.objects[n]): o.hide_render = True
gm = bpy.data.materials.new('Grass'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb('#62b04d'), 1)
for (cx, cy, sx, sy) in [(-116, 20, 200, 400), (116, 20, 200, 400), (0, -125, 32, 200), (0, 165, 32, 200)]:  # grass round the pool, none over the water
    bpy.ops.mesh.primitive_plane_add(size=1, location=(cx, cy, 0.99)); gp = bpy.context.object; gp.scale = (sx, sy, 1); gp.data.materials.append(gm)
scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.samples = 32; scn.cycles.device = 'CPU'; scn.render.resolution_x, scn.render.resolution_y = 1280, 720
w = bpy.data.worlds.new('Sky'); scn.world = w; w.use_nodes = True; nt = w.node_tree
sky = nt.nodes.new('ShaderNodeTexGradient'); tc = nt.nodes.new('ShaderNodeTexCoord'); ramp = nt.nodes.new('ShaderNodeValToRGB'); mp = nt.nodes.new('ShaderNodeMapping')
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); mp.inputs['Rotation'].default_value = (0, math.radians(-90), 0); nt.links.new(mp.outputs['Vector'], sky.inputs['Vector'])
nt.links.new(sky.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], nt.nodes['Background'].inputs['Color'])
ramp.color_ramp.elements[0].color = (*srgb('#d6efff'), 1); ramp.color_ramp.elements[1].color = (*srgb('#3f8fe8'), 1)
nt.nodes['Background'].inputs['Strength'].default_value = 1.1
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 4.0; sun.color = srgb('#fff4e0'); so = bpy.data.objects.new('Sun', sun); scn.collection.objects.link(so); so.rotation_euler = (math.radians(55), math.radians(-25), math.radians(160))
cam = bpy.data.cameras.new('Cam'); cam.lens = 28; co = bpy.data.objects.new('Cam', cam); scn.collection.objects.link(co); scn.camera = co
if view == 'chase': co.location = (0.0, 6.0, D + 3.1); co.rotation_euler = (math.radians(77), 0, math.radians(180))
else: co.location = (-24, -2, 11); co.rotation_euler = (math.radians(70), 0, math.radians(-125))
if view == 'chase': co.rotation_euler = (math.radians(78), 0, math.radians(180)); co.location = (0, 6.3, D + 3.0); co.rotation_euler[2] = math.radians(180); co.rotation_euler[0] = math.radians(76)
# camera looks toward +Y (the finish): rotation z = 180 looks -Y in Blender, so flip
co.rotation_euler[2] = 0 if view == 'chase' else co.rotation_euler[2]
scn.render.filepath = os.path.join(HERE, out); bpy.ops.render.render(write_still=True); print('rendered', scn.render.filepath)
