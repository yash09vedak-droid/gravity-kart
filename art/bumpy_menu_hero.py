# Bumpy Karts menu hero render (v1.41.3): stadium + Buddy + red bumper car, from arena_scene_preview.py. Env: CX CY CZ LX LY LZ LENS KX KY KR KS BX BY BR BS SAMPLES RX RY.
#   python3 art/arena_scene_preview.py [start|high|wide] [out.png]      env: SAMPLES, RX, RY
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from bbb_common import srgb
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
A = [a for a in sys.argv[1:] if not a.startswith('-')]
view = next((a for a in A if a in ('start', 'high', 'wide', 'ref')), 'start'); out = next((a for a in A if a.endswith('.png')), 'bumpy-menu-hero.png')
SAMPLES = int(os.environ.get('SAMPLES', 32)); RES = (int(os.environ.get('RX', 1280)), int(os.environ.get('RY', 720)))
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'arena-stadium.blend'))
rnd = random.Random(11); R0 = 13.0
ORIG = set(bpy.data.objects)
def tree(o): return [o] + list(o.children_recursive)
def clone(name, loc, rot=0.0, sc=1.0):
    src = bpy.data.objects[name]; new = {}
    for o in tree(src):
        n = bpy.data.objects.new(o.name + '_c', o.data); bpy.context.scene.collection.objects.link(n); new[o] = n; n.matrix_basis = o.matrix_basis.copy()
    for o, n in new.items():
        if o.parent in new: n.parent = new[o.parent]
    r = new[src]; r.location = loc; r.rotation_euler = (0, 0, rot); r.scale = (sc, sc, sc); return r
def pmat(name, hexc, rough=0.8, emit=None, estr=1.0, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*srgb(hexc), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*srgb(emit), 1); p.inputs['Emission Strength'].default_value = estr
    return m
def ring_at(prop, ang, radius, z, extra=0.0):  # place a prop that faces -Y at +Y so it looks at the centre from angle `ang`
    return clone(prop, (radius * math.cos(ang), radius * math.sin(ang), z), ang - math.pi / 2 + extra)
def annulus_obj(name, r_in, r_out, z, material, seg=96):
    import bmesh; bm = bmesh.new(); a = [bm.verts.new((r_out * math.cos(2 * math.pi * i / seg), r_out * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]; b = [bm.verts.new((r_in * math.cos(2 * math.pi * i / seg), r_in * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]
    for i in range(seg): j = (i + 1) % seg; bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(material)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def cyl(name, r1, r2, h, loc, material, seg=72, caps=True):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1, radius2=r2, depth=h, location=loc, end_fill_type='NGON' if caps else 'NOTHING'); o = bpy.context.object; o.name = name; o.data.materials.append(material); return o

# ---------- pictures for the LED screens (the game draws these as canvas textures) ----------
def font(sz, bold=True):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, sz)
    return ImageFont.load_default()
W, H = 1024, 560; im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
for y in range(H): t = y / H; d.line([(0, y), (W, y)], fill=(int(14 + 10 * t), int(40 + 20 * t), int(130 + 40 * (1 - t))))
for k in range(0, W, 64): d.line([(k, 0), (k - 160, H)], fill=(40, 90, 190), width=2)
f = font(190); d.text((W / 2 + 6, 190 + 8), 'CHAOS', font=f, fill=(8, 20, 70), anchor='mm'); d.text((W / 2, 190), 'CHAOS', font=f, fill=(255, 255, 255), anchor='mm')
d.text((W / 2 + 6, 390 + 8), 'CLUB', font=f, fill=(8, 20, 70), anchor='mm'); d.text((W / 2, 390), 'CLUB', font=f, fill=(255, 196, 30), anchor='mm')
d.arc((120, 300, 900, 520), 180, 330, fill=(255, 196, 30), width=14)
im.save('/tmp/arena-screen.png')
im2 = Image.new('RGB', (520, 170), (22, 30, 42)); d2 = ImageDraw.Draw(im2)
for k in range(3): x = 70 + k * 130; d2.polygon([(x, 85), (x + 70, 25), (x + 70, 62), (x + 116, 62), (x + 116, 108), (x + 70, 108), (x + 70, 145)], fill=(255, 190, 30))
im2.save('/tmp/arena-arrow-l.png'); im2.transpose(Image.FLIP_LEFT_RIGHT).save('/tmp/arena-arrow-r.png')
def emit_img(name, path, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']; tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(path)
    nt.links.new(tex.outputs['Color'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = strength; bs.inputs['Base Color'].default_value = (0, 0, 0, 1); return m
screen_m = emit_img('ScreenPic', '/tmp/arena-screen.png', 1.4); arrow_l = emit_img('ArrowL', '/tmp/arena-arrow-l.png', 1.6); arrow_r = emit_img('ArrowR', '/tmp/arena-arrow-r.png', 1.6)
for m in bpy.data.materials:  # glow strengths for the renderer
    if m.name == 'NeonCyan': m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 9
    if m.name == 'Lamp': m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 60
    if m.name == 'LampAmber': m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 14

# ---------- the room ----------
clone('PoolTank', (0, 0, 0)); clone('PlatformLegs', (0, 0, 0))
RS, RT, RP = 44.0, 53.0, 55.0  # stand front, screen towers, pillars
for q in range(4):
    base = math.radians(90 * q)  # tower angles 0, 90, 180, 270
    for off in (33.7, 56.3): ring_at('StandSeg', base + math.radians(off), RS, -1.0)
    for off in (23.0, 45.0, 67.0):
        ang = base + math.radians(off); ring_at('Pillar', ang, RP, -1.0); ring_at('FloodBank', ang, RP - 1.4, 22.0)
    # the tower at angle `base`: screen, two arrow boards, two banners
    s = ring_at('LedScreen', base, RT, 7.0)
    for side, m in ((1, arrow_r), (-1, arrow_l)):
        lat = side * 12.9; ang = base + lat / RT; ab = ring_at('ArrowBoard', ang, RT, 4.0)
        for o in tree(ab):
            if o.name.startswith('Arrow_') or o.name.startswith('Arrow.'): pass
        ring_at('Banner', base + side * 14.4 / RT * 0 + side * math.radians(14.2), RT, 19.5)
for i in range(12): a = math.radians(30 * i); o = clone('RoofSpoke', (0, 0, 25.0), a - math.pi / 2)
clone('RoofRing', (0, 0, 25.0))
for i in range(8): a = math.radians(45 * i + 22.5); clone('CeilingNeon', (28 * math.cos(a), 28 * math.sin(a), 24.4), a + math.pi / 2)
# swap the pictures onto the screen / arrow planes
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith('Screen') and o.name.endswith('_c'): o.data.materials[0] = screen_m
arrow_objs = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Arrow') and o.name.endswith('_c') and 'Board' not in o.name]
for k, o in enumerate(arrow_objs): o.data.materials[0] = arrow_l if (k % 2) else arrow_r
# outer wall and ceiling
wall_m = pmat('Wall', '#202a36', 0.8); wall = cyl('Wall', 62, 62, 34, (0, 0, 15), wall_m, caps=False); wall.scale = (1, 1, 1)
bpy.ops.object.mode_set(mode='OBJECT') if bpy.context.object and bpy.context.object.mode != 'OBJECT' else None
import bmesh
wall.data.polygons.foreach_set('use_smooth', [True] * len(wall.data.polygons))
for p in wall.data.polygons: p.normal  # noqa
# flip the wall so it faces inward
bm = bmesh.new(); bm.from_mesh(wall.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(wall.data); bm.free()
ceil = cyl('Ceiling', 62, 62, 0.3, (0, 0, 31.8), pmat('Ceil', '#141a22', 0.9))
# neon band around the wall
annulus_obj('WallBand', 61.4, 61.9, 8.0, pmat('WallNeon', '#35e8ff', 0.3, '#35e8ff', 7))
# floor beyond the walkway
fl = annulus_obj('RoomFloor', 45.9, 62, -1.02, pmat('RoomFloor', '#2a323d', 0.7))

# ---------- crowd ----------
shirt = [pmat(f'Shirt{i}', c, 0.8) for i, c in enumerate(('#d9453b', '#3b82d9', '#f2c230', '#46b86a', '#e07bc4', '#f08a2c', '#e9e9ea', '#7a5cd6', '#2fb7b0'))]
skin = [pmat(f'Skin{i}', c, 0.8) for i, c in enumerate(('#e8b894', '#c68a62', '#8d5b3b', '#f0c9a8'))]
bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=1); body_me = bpy.context.object.data; bpy.data.objects.remove(bpy.context.object, do_unlink=True)
for seg_o in [o for o in bpy.data.objects if o.name.startswith('StandSeg') and o.name.endswith('_c') and o.parent is None]:
    M = seg_o.matrix_world
    for i in range(6):
        for x in [-8.4 + k * 1.05 for k in range(17)]:
            if rnd.random() < 0.18: continue
            p = M @ Vector((x + rnd.uniform(-0.1, 0.1), i * 1.5 + 0.55, (i + 1) * 1.0 + 0.62))
            b = bpy.data.objects.new('P', body_me); bpy.context.scene.collection.objects.link(b); b.location = p; b.scale = (0.26, 0.2, 0.42); b.data.materials.clear() if False else None
            b.rotation_euler = (0, 0, seg_o.rotation_euler.z); b.active_material = rnd.choice(shirt)
            h = bpy.data.objects.new('H', body_me); bpy.context.scene.collection.objects.link(h); h.location = p + Vector((0, 0, 0.55)); h.scale = (0.17, 0.17, 0.17); h.active_material = rnd.choice(skin)
            if rnd.random() < 0.25:  # arms up
                pass

# ---------- the platform ----------
base = cyl('PlatBase', R0 + 0.5, R0 - 1, 2.4, (0, 0, -1.2), pmat('PlatBase', '#4a525a', 0.7))
floor = cyl('PlatFloor', R0, R0, 0.04, (0, 0, 0.0), pmat('PlatFloor', '#a4a9b0', 0.45))
for rr in range(12, 0, -2): annulus_obj(f'Ring{rr}', rr - 0.07, rr + 0.07, 0.03, pmat(f'RingM{rr}', '#7d838c', 0.5))
cyl('Centre', 1.8, 1.8, 0.05, (0, 0, 0.03), pmat('CentreY', '#f2b800', 0.5))
yel, blk = pmat('KerbY', '#f5b800', 0.6), pmat('KerbK', '#17181a', 0.7); seg = 56
for i in range(seg):
    a = 2 * math.pi * i / seg; w = 2 * math.pi * (R0 + 0.5) / seg
    bpy.ops.mesh.primitive_cube_add(size=1, location=((R0 + 0.5) * math.cos(a), (R0 + 0.5) * math.sin(a), 0.2)); o = bpy.context.object; o.scale = (1.0, w + 0.02, 0.4); o.rotation_euler = (0, 0, a); o.data.materials.append(yel if i % 2 else blk)
annulus_obj('Lip', R0 - 0.2, R0, 0.045, pmat('Lip', '#ffffff', 0.5))

# ---------- water ----------
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=34.2, fill_type='NGON', location=(0, 0, -4.0)); water = bpy.context.object; water.name = 'Water'
wm = bpy.data.materials.new('Water'); wm.use_nodes = True; nt = wm.node_tree; bs = nt.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value = (*srgb('#1d8fd8'), 1); bs.inputs['Roughness'].default_value = 0.06; bs.inputs['Specular IOR Level'].default_value = 0.9
tc = nt.nodes.new('ShaderNodeTexCoord'); vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.voronoi_dimensions = '3D'; vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = 0.55
vor2 = nt.nodes.new('ShaderNodeTexVoronoi'); vor2.voronoi_dimensions = '3D'; vor2.feature = 'DISTANCE_TO_EDGE'; vor2.inputs['Scale'].default_value = 0.9
nt.links.new(tc.outputs['Object'], vor.inputs['Vector']); nt.links.new(tc.outputs['Object'], vor2.inputs['Vector'])
def line_of(vnode):
    m = nt.nodes.new('ShaderNodeMapRange'); m.inputs['From Min'].default_value = 0.0; m.inputs['From Max'].default_value = 0.075; m.inputs['To Min'].default_value = 1.0; m.inputs['To Max'].default_value = 0.0; nt.links.new(vnode.outputs['Distance'], m.inputs['Value']); return m
l1, l2 = line_of(vor), line_of(vor2)
sm = nt.nodes.new('ShaderNodeMath'); sm.operation = 'ADD'; nt.links.new(l1.outputs['Result'], sm.inputs[0]); nt.links.new(l2.outputs['Result'], sm.inputs[1])
mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = float(os.environ.get('CAUSTIC', 0.9)); nt.links.new(sm.outputs[0], mul.inputs[0])
base_add = nt.nodes.new('ShaderNodeMath'); base_add.operation = 'ADD'; base_add.inputs[1].default_value = float(os.environ.get('WGLOW', 0.7)); nt.links.new(mul.outputs[0], base_add.inputs[0])
bs.inputs['Emission Color'].default_value = (*srgb('#2aa6f0'), 1); nt.links.new(base_add.outputs[0], bs.inputs['Emission Strength'])
noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 0.8; noise.inputs['Detail'].default_value = 4; nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25; bump.inputs['Distance'].default_value = 0.4; nt.links.new(noise.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
water.data.materials.append(wm)
print('WATER', water.location, len(water.data.polygons), [round(n,2) for n in water.data.polygons[0].normal])

# ---------- the menu hero: a yellow Blob Buddy (propeller beanie) beside a red bumper car ----------
E = os.environ.get
bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'client/public/models/bumper.glb')); bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'client/public/models/buddy.glb'))
bump_root = bpy.data.objects['BumpRoot']; buddy = bpy.data.objects.get('Buddy')
def paint(root, hexc):
    for o in tree(root):
        if o.type == 'MESH':
            for i, m in enumerate(o.data.materials):
                if m and m.name.startswith('Paint'):
                    mm = m.copy(); mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(hexc), 1); o.material_slots[i].link = 'OBJECT'; o.material_slots[i].material = mm
bump_root.rotation_mode = 'XYZ'; bump_root.location = (float(E('KX', 3.4)), float(E('KY', -3.0)), 0.0); bump_root.rotation_euler = (0, 0, math.radians(float(E('KR', 150)))); s_ = float(E('KS', 1.5)); bump_root.scale = (s_, s_, s_); paint(bump_root, '#e8262b')
buddy.rotation_mode = 'XYZ'; buddy.location = (float(E('BX', -0.6)), float(E('BY', -3.4)), 0.0); buddy.rotation_euler = (0, 0, math.radians(float(E('BR', 190)))); b_ = float(E('BS', 1.5)); buddy.scale = (b_, b_, b_); paint(buddy, '#ffcc1f')
for o in tree(buddy):
    if o.name.startswith('Hat') and not o.name.startswith('Hat3'):
        for c in [o] + list(o.children_recursive): c.hide_render = True; c.hide_viewport = True
    if o.name.startswith('Hat3'):
        for c in [o] + list(o.children_recursive): c.hide_render = False; c.hide_viewport = False

for o in list(ORIG):
    if o.name.endswith('_c'): continue
    try: bpy.data.objects.remove(o, do_unlink=True)
    except Exception: pass

# ---------- light and camera ----------
def area(loc, power, size, color=(1.0, 0.95, 0.88)):
    l = bpy.data.lights.new('A', 'AREA'); l.energy = power; l.size = size; l.color = color; o = bpy.data.objects.new('A', l); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (0, 0, 0)
for k in range(6): a = math.radians(60 * k + 30); area((20 * math.cos(a), 20 * math.sin(a), 22), 1500, 9)
area((0, 0, 23), 4000, 14, (0.85, 0.92, 1.0))
def spot(loc, aim, power, color, size=14):
    l = bpy.data.lights.new('S', 'AREA'); l.energy = power; l.size = size; l.color = color; o = bpy.data.objects.new('S', l); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
for k in range(8): a = math.radians(45 * k + 10); spot((38 * math.cos(a), 38 * math.sin(a), 20), (52 * math.cos(a), 52 * math.sin(a), 3), 9000, (0.55, 0.75, 1.0))
w = bpy.data.worlds.new('W'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.03, 0.05, 0.10, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
cam = bpy.data.cameras.new('Cam'); cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; cam.lens = 12 / math.tan(math.radians(31)); co = bpy.data.objects.new('Cam', cam); bpy.context.scene.collection.objects.link(co); bpy.context.scene.camera = co
def look(o, frm, to): o.location = frm; o.rotation_euler = (Vector(to) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()
if view == 'start': cam.lens = float(E('LENS', 26)); look(co, (float(E('CX', 0)), float(E('CY', -10.5)), float(E('CZ', 1.6))), (float(E('LX', 0.5)), float(E('LY', 4)), float(E('LZ', 2.4))))
elif view == 'ref': cam.lens = 12 / math.tan(math.radians(27)); look(co, (0, -23.5, 8.2), (0, 2.0, 0.6))
elif view == 'high': a = 0.6; look(co, (math.sin(a) * 16, math.cos(a) * 16, 19.5), (0, 0, 0))
else: look(co, (0, -30, 14), (0, 10, 4))
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 3; sc.cycles.transmission_bounces = 0; sc.cycles.volume_bounces = 0; sc.cycles.transparent_max_bounces = 2
sc.render.resolution_x, sc.render.resolution_y = RES; sc.render.resolution_percentage = 100; sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = float(os.environ.get('EXPO', 0.0)); sc.view_settings.look = 'None'
sc.render.filepath = os.path.join(HERE, out); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)
