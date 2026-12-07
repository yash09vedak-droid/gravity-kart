# Renders a line-up of 8 Blob Buddies (each colour + hat) to art/preview-buddies.png. Run after bbb_buddy.py.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from bbb_common import srgb
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'bbb-buddy.blend'))
COLS = ['#ff4d4d', '#ff9f1c', '#ffd23a', '#3ddc84', '#2f8cff', '#9b5de5', '#ff6ec7', '#24c2b0']
src = bpy.data.objects['Buddy']
def tree(o): return [o] + [d for c in o.children for d in tree(c)]
for i in range(8):
    bpy.ops.object.select_all(action='DESELECT')
    for o in tree(src): o.select_set(True)
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.duplicate(linked=False)
    r = bpy.context.view_layer.objects.active; r.location = ((i - 3.5) * 1.15, 0, 0); r.rotation_euler = (0, 0, math.radians(-20 + (i % 3) * 20))
    paint = bpy.data.materials['Paint'].copy(); paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(COLS[i]), 1)
    for o in tree(r):
        if o.type == 'MESH':
            for k, m in enumerate(o.data.materials):
                if m and m.name == 'Paint': o.data.materials[k] = paint
        if o.name.startswith('Hat') and o.name[3:4].isdigit() and int(o.name[3]) != i:
            for d in tree(o): d.hide_render = True
for o in tree(src): o.hide_render = True
scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.samples = 24; scn.cycles.device = 'CPU'
scn.render.resolution_x, scn.render.resolution_y = 1600, 520; scn.render.film_transparent = False
world = bpy.data.worlds.new('W'); scn.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (*srgb('#c9b6ff'), 1); world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
bpy.ops.mesh.primitive_plane_add(size=30); fl = bpy.context.object; m = bpy.data.materials.new('Floor'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb('#8c7bd6'), 1); fl.data.materials.append(m)
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 3.2; so = bpy.data.objects.new('Sun', sun); scn.collection.objects.link(so); so.rotation_euler = (math.radians(50), math.radians(10), math.radians(-30))
cam = bpy.data.cameras.new('Cam'); cam.lens = 50; co = bpy.data.objects.new('Cam', cam); scn.collection.objects.link(co); scn.camera = co
co.location = (0, 11.5, 2.6); co.rotation_euler = (math.radians(83), 0, math.radians(180))
scn.render.filepath = os.path.join(HERE, sys.argv[-1] if sys.argv[-1].endswith('.png') else 'preview-buddies.png')
bpy.ops.render.render(write_still=True)
print('rendered', scn.render.filepath)
