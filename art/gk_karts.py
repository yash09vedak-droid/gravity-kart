# v1.67.0: the five shop karts from Yash's reference sheet (17 Dec): Classic Cruiser, Trailblazer, Striker GT, Jungle Rhino, Comet X.
# Run headless:  python3 art/gk_karts.py [id ...]   (bpy 4.x/5.x). Writes client/public/models/kart-<id>.glb and art/gk-kart-<id>.blend.
# Same contract as the toy kart (kart.glb, art/gk_kart_toy.py): KartRoot > Body (material Paint = the racer's colour), Dark, Chrome, Rubber,
# White, Light, plus fixed colours Accent / Accent2 / Glow; Bar (the rider's hands, taken from kart.glb) > BarChrome, BarGrip, BarMitts, Lever.
# Seat, steering column and Bar are where the toy kart has them, so the rider sits the same in every kart. Blender +Y = front, +Z up,
# tyre bottoms on z = 0, wheel spots at x ±0.56, front y +0.62, rear y -0.64 (WHEELS in game.js). Looks only: every kart drives the same.
import bpy, bmesh, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'client/public/models/kart.glb')
WX, WF, WR = 0.56, 0.62, -0.64

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

class Kart:
    def __init__(self, paint, accent='#ffffff', accent2='#ffcc22', glow='#26e6ff'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=SRC)
        for o in list(bpy.data.objects):  # keep only KartRoot and the Bar subtree from the toy kart
            if o.name != 'KartRoot' and not (o.name == 'Bar' or (o.parent and o.parent.name == 'Bar')): bpy.data.objects.remove(o, do_unlink=True)
        self.root = bpy.data.objects['KartRoot']; self.bar = bpy.data.objects['Bar']
        def mat(name, col, rough=0.45, metal=0.0, emit=None, strength=1.5):
            m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
            b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*srgb(col), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
            if emit: b.inputs['Emission Color'].default_value = (*srgb(emit), 1); b.inputs['Emission Strength'].default_value = strength
            return m
        self.M = {'Paint': mat('Paint', paint, 0.3), 'Dark': mat('Dark', '#1c1e24', 0.55), 'Chrome': mat('Chrome', '#c4c8d0', 0.25, 0.9),
                  'Rubber': mat('Rubber', '#141416', 0.85), 'White': mat('White', '#f4f4f4', 0.4), 'Light': mat('Light', '#fff7d8', 0.2, 0, '#fff2c0'),
                  'Accent': mat('Accent', accent, 0.4), 'Accent2': mat('Accent2', accent2, 0.35), 'Glow': mat('Glow', glow, 0.25, 0, glow, 3.0)}
        self.parts = {k: [] for k in self.M}; self.shell = []

    # ---- primitive helpers (each adds a mesh to a material group, or to the soft body shell) ----
    def _put(self, kind, o):
        if kind == 'shell': self.shell.append(o)
        else: self.parts[kind].append(o)
        return o
    def rbox(self, kind, size, loc, bev=0.08, seg=3, rot=(0, 0, 0)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=[math.radians(a) for a in rot]); o = bpy.context.object; o.scale = size
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        if bev > 0:
            m = o.modifiers.new('b', 'BEVEL'); m.width = bev; m.segments = seg; m.limit_method = 'NONE'; bpy.ops.object.modifier_apply(modifier='b')
        return self._put(kind, o)
    def cyl(self, kind, r, depth, loc, rot=(0, 0, 0), verts=20, r2=None):
        if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=[math.radians(a) for a in rot], vertices=verts)
        else: bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=depth, location=loc, rotation=[math.radians(a) for a in rot], vertices=verts)
        bpy.ops.object.transform_apply(rotation=True); return self._put(kind, bpy.context.object)
    def sph(self, kind, r, loc, scale=(1, 1, 1), seg=16):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=max(6, seg // 2)); o = bpy.context.object; o.scale = scale
        bpy.ops.object.transform_apply(scale=True); return self._put(kind, o)
    def tube(self, kind, a, b, r, verts=10):
        a, b = Vector(a), Vector(b); d = b - a
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, location=(a + b) / 2, vertices=verts); o = bpy.context.object
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); bpy.ops.object.transform_apply(rotation=True); return self._put(kind, o)
    def path(self, kind, pts, r, verts=10):
        for a, b in zip(pts, pts[1:]): self.tube(kind, a, b, r, verts)
        for p in pts[1:-1]: self.sph(kind, r, p, seg=8)
    def torus(self, kind, R, r, loc, axis='X', seg=24):
        rot = (0, 90, 0) if axis == 'X' else (90, 0, 0) if axis == 'Y' else (0, 0, 0)
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=6, location=loc, rotation=[math.radians(a) for a in rot])
        bpy.ops.object.transform_apply(rotation=True); return self._put(kind, bpy.context.object)
    def prism(self, kind, pts_yz, x, w):
        """A flat shape in the side (y, z) plane, w thick in x, centred at x."""
        bm = bmesh.new(); a = [bm.verts.new((x - w / 2, y, z)) for y, z in pts_yz]; b = [bm.verts.new((x + w / 2, y, z)) for y, z in pts_yz]
        bm.faces.new(a[::-1]); bm.faces.new(b); n = len(pts_yz)
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('prism'); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('prism', me); bpy.context.scene.collection.objects.link(o); return self._put(kind, o)
    def star(self, kind, c, r, thick, n=5):
        bm = bmesh.new(); top, bot = [], []
        for i in range(2 * n):
            a = math.pi / 2 + i * math.pi / n; rr = r if i % 2 == 0 else r * 0.45; p = (c[0] + rr * math.cos(a), c[1] + rr * math.sin(a))
            top.append(bm.verts.new((p[0], p[1], c[2] + thick))); bot.append(bm.verts.new((p[0], p[1], c[2])))
        bm.faces.new(top); bm.faces.new(bot[::-1])
        for i in range(2 * n): bm.faces.new((bot[i], bot[(i + 1) % (2 * n)], top[(i + 1) % (2 * n)], top[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('star'); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('star', me); bpy.context.scene.collection.objects.link(o); return self._put(kind, o)
    def arch(self, x, y, R, r0, r1, w, a0=-20, a1=200, n=18, kind='shell'):
        """Curved mudguard round a wheel: an arc of a thick tube round the axle, from a0 to a1 degrees (0 = front)."""
        bm = bmesh.new(); rings = []
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n); cy, cz = math.cos(a), math.sin(a)
            rings.append([bm.verts.new((x + dx, y + rr * cy, R + rr * cz)) for dx, rr in ((-w / 2, r0), (w / 2, r0), (w / 2, r1), (-w / 2, r1))])
        for A, B in zip(rings, rings[1:]):
            for k in range(4): bm.faces.new((A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('arch'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('arch', me); bpy.context.scene.collection.objects.link(o)
        return self._put(kind, o)

    # ---- shared pieces ----
    def cockpit(self, seat_kind='Dark'):
        """Seat, backrest, bolsters, steering column and floor exactly where the toy kart has them (the rider is placed for these)."""
        self.rbox(seat_kind, (0.50, 0.48, 0.12), (0, -0.42, 0.50), 0.05)
        self.rbox(seat_kind, (0.52, 0.12, 0.46), (0, -0.70, 0.72), 0.05, 3, rot=(-14, 0, 0))
        for sx in (-1, 1): self.rbox(seat_kind, (0.08, 0.42, 0.20), (sx * 0.27, -0.46, 0.60), 0.03, 2)
        self.tube('Dark', (0, 0.34, 0.44), (0, 0.10, 0.60), 0.035)
        self.rbox('Dark', (0.70, 1.20, 0.05), (0, -0.05, 0.17), 0.02, 1)
    def wheels(self, R=0.215, W=0.22, hub='Chrome', spokes=0, whitewall=False, knobs=0, rim=None, x=WX):
        z = R + (0.034 if knobs else 0)  # tread blocks stick out: lift the axle so they stand on the road, not in it
        for (y) in (WF, WR):
            for sx in (-1, 1):
                t = self.cyl('Rubber', R, W, (sx * x, y, z), rot=(0, 90, 0), verts=22)
                m = t.modifiers.new('b', 'BEVEL'); m.width = min(0.06, R * 0.25); m.segments = 2; m.limit_method = 'NONE'
                bpy.context.view_layer.objects.active = t; bpy.ops.object.modifier_apply(modifier='b')
                fx = sx * (x + W / 2)
                if whitewall: self.cyl('White', R * 0.78, 0.012, (fx + sx * 0.003, y, z), rot=(0, 90, 0), verts=22)
                self.cyl(hub, R * 0.52, 0.035, (fx + sx * 0.01, y, z), rot=(0, 90, 0), verts=16)
                self.cyl(hub if hub != 'Chrome' else 'Chrome', R * 0.18, 0.06, (fx + sx * 0.025, y, z), rot=(0, 90, 0), verts=10)
                for k in range(spokes):
                    a = 2 * math.pi * k / spokes
                    self.tube('Chrome', (fx + sx * 0.02, y, z), (fx + sx * 0.02, y + R * 0.5 * math.cos(a), z + R * 0.5 * math.sin(a)), 0.012, 6)
                if rim: self.torus(rim, R * 0.62, 0.018, (fx + sx * 0.015, y, z), 'X', 24)
                for k in range(knobs):  # chunky tread blocks round an off-road tyre
                    a = 2 * math.pi * (k + 0.5) / knobs
                    self.rbox('Rubber', (W * 0.86, 0.07, 0.05), (sx * x, y + (R + 0.01) * math.cos(a), z + (R + 0.01) * math.sin(a)), 0.012, 1, rot=(-math.degrees(a) + 90, 0, 0))
    def lamp(self, loc, r=0.085, scale=(1, 0.45, 1), rim=True):
        self.sph('Light', r, loc, scale, 12)
        if rim: self.torus('Chrome', r * 1.05, 0.014, (loc[0], loc[1] - 0.005, loc[2]), 'Y', 18)

    # ---- finish: fuse the shell, join by material, export ----
    def build(self, out_id, shell_faces=1150, voxel=0.019):
        if self.shell:
            bpy.ops.object.select_all(action='DESELECT')
            for o in self.shell: o.select_set(True)
            bpy.context.view_layer.objects.active = self.shell[0]; bpy.ops.object.join(); sh = bpy.context.object
            for kind, cfg in (('REMESH', dict(mode='VOXEL', voxel_size=voxel)), ('SMOOTH', dict(factor=0.6, iterations=3))):
                m = sh.modifiers.new(kind, kind)
                for k, v in cfg.items(): setattr(m, k, v)
                bpy.ops.object.modifier_apply(modifier=m.name)
            m = sh.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, shell_faces / len(sh.data.polygons)); bpy.ops.object.modifier_apply(modifier='dec')
            self.parts['Paint'].append(sh)
        names = {'Paint': 'Body'}
        for kind, objs in self.parts.items():
            if not objs: continue
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs: o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            if len(objs) > 1: bpy.ops.object.join()
            o = bpy.context.object; o.name = names.get(kind, kind); o.data.name = o.name
            o.data.materials.clear(); o.data.materials.append(self.M[kind])
            for p in o.data.polygons: p.use_smooth = True
            nt = sum(len(p.vertices) - 2 for p in o.data.polygons)  # file-size budget (~250 KB): thin out heavy parts, tyres most
            if kind != 'Paint' and nt > 900:
                d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = max(0.5, (1200 if kind == 'Rubber' else 900) / nt); bpy.ops.object.modifier_apply(modifier='dec')
            if kind != 'Paint':
                wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; bpy.ops.object.modifier_apply(modifier='wn')
            o.parent = self.root
        for o in self.bar.children_recursive:  # the bar's own materials -> ours, so colours match
            if o.type == 'MESH':
                for s in o.material_slots:
                    nm = s.material.name.split('.')[0] if s.material else ''
                    if nm in self.M: s.material = self.M[nm]
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
        out = os.path.join(ROOT, f'client/public/models/kart-{out_id}.glb')
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'gk-kart-{out_id}.blend'))
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True)
        print(f'{out_id}: {tris} triangles, {os.path.getsize(out) // 1024} KB', flush=True)

# ======================================================================================================================
def cruiser():  # 4 Classic Cruiser: teal retro roadster, cream bonnet with a star, round chrome lamps, chrome grille and bumpers, white walls
    k = Kart('#1aa595', accent='#f4e6c4', accent2='#ffc21a'); k.cockpit()
    k.rbox('shell', (1.00, 1.95, 0.32), (0, -0.05, 0.40), 0.16)
    for sx in (-1, 1):
        for y in (WF, WR): k.sph('shell', 1, (sx * 0.5, y, 0.40), (0.24, 0.44, 0.24), 20)  # round fenders
    k.rbox('shell', (0.92, 0.42, 0.26), (0, -0.9, 0.50), 0.13)       # rounded tail
    k.rbox('shell', (0.86, 0.36, 0.20), (0, -0.72, 0.62), 0.10)      # rear cowl behind the seat
    k.rbox('shell', (0.66, 0.78, 0.14), (0, 0.6, 0.53), 0.07)       # raised bonnet
    k.rbox('Accent', (0.56, 0.7, 0.02), (0, 0.6, 0.592), 0.01, 1)   # cream panel on it
    k.star('Accent2', (0, 0.62, 0.6), 0.1, 0.018)
    for sx in (-1, 1): k.lamp((sx * 0.5, 0.86, 0.58), 0.1, (1, 0.55, 1))
    for i in range(7): k.tube('Chrome', (-0.21 + i * 0.07, 1.0, 0.26), (-0.21 + i * 0.07, 1.0, 0.44), 0.014, 6)  # grille bars
    k.rbox('Dark', (0.5, 0.05, 0.2), (0, 0.985, 0.35), 0.02, 1)
    k.path('Chrome', [(-0.64, 0.92, 0.22), (-0.55, 1.08, 0.22), (0.55, 1.08, 0.22), (0.64, 0.92, 0.22)], 0.035)   # bumpers
    k.path('Chrome', [(-0.6, -1.0, 0.26), (-0.5, -1.13, 0.26), (0.5, -1.13, 0.26), (0.6, -1.0, 0.26)], 0.03)
    k.tube('Chrome', (0.38, -0.85, 0.7), (0.4, -0.92, 1.3), 0.01, 6); k.sph('White', 0.045, (0.4, -0.92, 1.33), seg=10)  # antenna
    k.wheels(0.215, 0.2, hub='Chrome', whitewall=True)
    k.build('cruiser')

def trailblazer():  # 2 Trailblazer: yellow buggy, roll cage with a 3-lamp light bar, bull bar, knobby tyres, mountain decal
    R = 0.27; k = Kart('#ffc21a', accent='#ff8a1a'); k.cockpit()
    k.rbox('shell', (0.86, 1.35, 0.26), (0, -0.2, 0.42), 0.1)
    k.rbox('shell', (0.86, 0.55, 0.30), (0, 0.78, 0.55), 0.1)       # bonnet
    for sx in (-1, 1):
        for y in (WF, WR): k.arch(sx * WX, y, R, R + 0.03, R + 0.09, 0.36, a0=-10, a1=190)   # fender flares
        k.prism('White', [(0.6, 0.48), (0.78, 0.66), (0.96, 0.48)], sx * 0.435, 0.012)      # mountain decal
        k.prism('Dark', [(0.62, 0.48), (0.68, 0.54), (0.74, 0.48)], sx * 0.44, 0.012)
    for i in range(5): k.rbox('Dark', (0.05, 0.03, 0.2), (-0.2 + i * 0.1, 1.06, 0.52), 0.01, 1)  # grille slots
    for sx in (-1, 1): k.lamp((sx * 0.32, 1.06, 0.6), 0.075, (1, 0.5, 1))
    k.path('Chrome', [(-0.48, 1.1, 0.28), (-0.4, 1.2, 0.3), (0.4, 1.2, 0.3), (0.48, 1.1, 0.28)], 0.03)   # bull bar
    k.tube('Chrome', (-0.36, 1.2, 0.3), (-0.36, 1.18, 0.56), 0.025); k.tube('Chrome', (0.36, 1.2, 0.3), (0.36, 1.18, 0.56), 0.025)
    k.tube('Chrome', (-0.36, 1.18, 0.56), (0.36, 1.18, 0.56), 0.025)
    for sx in (-1, 1):  # roll cage, clear of the rider's head
        k.path('Dark', [(sx * 0.46, -0.8, 0.5), (sx * 0.46, -0.78, 1.38), (sx * 0.42, -0.62, 1.56), (sx * 0.42, 0.08, 1.56), (sx * 0.46, 0.34, 1.3), (sx * 0.47, 0.6, 0.7)], 0.034)
    k.tube('Dark', (-0.42, -0.62, 1.56), (0.42, -0.62, 1.56), 0.034); k.tube('Dark', (-0.42, 0.08, 1.56), (0.42, 0.08, 1.56), 0.034)
    k.rbox('Dark', (0.8, 0.12, 0.1), (0, 0.12, 1.64), 0.03, 2)
    for x in (-0.24, 0, 0.24): k.lamp((x, 0.19, 1.67), 0.07, (1, 0.6, 1))
    k.wheels(R, 0.3, hub='Chrome', knobs=12)
    k.build('trailblazer')

def striker():  # 1 Striker GT: red sports car, twin white stripes, big rear wing, splitter, chequered flank
    k = Kart('#d81e1e'); k.cockpit()
    k.rbox('shell', (1.22, 2.15, 0.24), (0, 0, 0.30), 0.11)
    k.rbox('shell', (1.08, 0.80, 0.16), (0, 0.70, 0.42), 0.08, rot=(-8, 0, 0))   # long low bonnet
    for sx in (-1, 1):
        k.arch(sx * WX, WF, 0.215, 0.24, 0.31, 0.32, a0=-10, a1=185); k.arch(sx * WX, WR, 0.215, 0.24, 0.32, 0.34, a0=0, a1=200)
        k.rbox('shell', (0.28, 0.66, 0.22), (sx * 0.5, -0.62, 0.42), 0.1)    # rear haunches
        k.rbox('shell', (0.12, 0.86, 0.14), (sx * 0.39, -0.32, 0.52), 0.05)   # cockpit sides
    k.rbox('shell', (0.92, 0.44, 0.22), (0, -0.92, 0.44), 0.1)
    for sx in (-1, 1):
        k.rbox('White', (0.1, 0.82, 0.02), (sx * 0.11, 0.70, 0.507), 0.008, 1, rot=(-8, 0, 0))   # stripes on the bonnet
        k.rbox('White', (0.1, 0.40, 0.02), (sx * 0.11, -0.92, 0.555), 0.008, 1)
        for i in range(3):   # chequered flank
            for j in range(2): k.rbox('White' if (i + j) % 2 else 'Dark', (0.012, 0.07, 0.07), (sx * 0.646, -0.42 - i * 0.07, 0.34 + j * 0.07), 0, 1)
        k.lamp((sx * 0.36, 1.05, 0.38), 0.075, (1.5, 0.4, 0.5), rim=False)
        k.rbox('Glow', (0.2, 0.03, 0.06), (sx * 0.36, -1.12, 0.44), 0.01, 1)   # tail lights
    k.M['Glow'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb('#ff3b3b'), 1)
    k.M['Glow'].node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*srgb('#ff2020'), 1)
    k.rbox('Dark', (1.2, 0.24, 0.04), (0, 1.1, 0.13), 0.015, 1)    # splitter
    k.rbox('Dark', (0.62, 0.05, 0.1), (0, 1.09, 0.3), 0.02, 1)     # grille
    k.rbox('Dark', (1.24, 0.32, 0.05), (0, -1.1, 1.0), 0.02, 2, rot=(-8, 0, 0))   # wing
    for sx in (-1, 1):
        k.rbox('Paint', (0.04, 0.38, 0.24), (sx * 0.62, -1.1, 1.0), 0.012, 2)
        k.tube('Dark', (sx * 0.3, -0.98, 0.55), (sx * 0.3, -1.08, 0.98), 0.03)
    k.wheels(0.215, 0.24, hub='Chrome', spokes=5)
    k.build('striker')

def rhino():  # 5 Jungle Rhino: green off-roader with two horns, orange bars and hubs, fog lamps, big knobby tyres
    R = 0.28; k = Kart('#6cc22a', accent='#ff8a1a', accent2='#f1e6cf'); k.cockpit()
    k.rbox('shell', (1.0, 1.55, 0.30), (0, -0.15, 0.46), 0.08)
    k.rbox('shell', (0.95, 0.62, 0.28), (0, 0.76, 0.58), 0.07, rot=(-7, 0, 0))   # angled bonnet
    for sx in (-1, 1):
        for y in (WF, WR): k.arch(sx * 0.58, y, R, R + 0.03, R + 0.1, 0.38, a0=-5, a1=185)
        k.rbox('Dark', (0.04, 0.9, 0.08), (sx * 0.51, -0.05, 0.36), 0.02, 1)       # rock sliders
    for sx in (-1, 1):  # the horns, curving up and forward
        k.cyl('Accent2', 0.1, 0.42, (sx * 0.2, 0.98, 0.86), rot=(-28, 0, 0), verts=14, r2=0.0)
        k.cyl('Accent2', 0.07, 0.22, (sx * 0.2, 0.74, 0.8), rot=(-18, 0, 0), verts=12, r2=0.0)
    for i in range(4): k.rbox('Dark', (0.12, 0.03, 0.06), (-0.22 + i * 0.147, 1.07, 0.55), 0.01, 1)
    k.rbox('Accent', (1.1, 0.14, 0.14), (0, 1.14, 0.32), 0.04, 2)    # bumper
    for sx in (-1, 1): k.lamp((sx * 0.32, 1.22, 0.33), 0.055, (1, 0.5, 1)); k.lamp((sx * 0.36, 1.07, 0.66), 0.07, (1, 0.5, 1))
    for sx in (-1, 1): k.path('Accent', [(sx * 0.42, -0.82, 0.55), (sx * 0.42, -0.82, 1.38), (sx * 0.2, -0.82, 1.48)], 0.035)
    k.tube('Accent', (-0.2, -0.82, 1.48), (0.2, -0.82, 1.48), 0.035)
    k.rbox('Accent', (1.0, 0.12, 0.12), (0, -1.0, 0.36), 0.04, 2)
    k.wheels(R, 0.32, hub='Accent', knobs=12, x=0.58)
    k.build('rhino')

def comet():  # 3 Comet X: blue future racer, neon strips and glowing wheel rims, swept fins
    k = Kart('#2f5bff', glow='#26e6ff'); k.cockpit()
    k.rbox('shell', (1.16, 2.15, 0.20), (0, -0.05, 0.30), 0.1)
    k.rbox('shell', (0.98, 0.72, 0.13), (0, 0.84, 0.34), 0.06, rot=(-6, 0, 0))   # wedge nose
    for sx in (-1, 1):
        k.arch(sx * WX, WF, 0.215, 0.24, 0.30, 0.30, a0=-15, a1=190); k.arch(sx * WX, WR, 0.215, 0.24, 0.30, 0.32, a0=-5, a1=200)
        k.rbox('shell', (0.30, 0.74, 0.24), (sx * 0.5, -0.6, 0.42), 0.1)
    k.rbox('shell', (0.8, 0.5, 0.18), (0, -0.95, 0.44), 0.08)
    k.rbox('shell', (0.86, 0.5, 0.2), (0, 0.32, 0.44), 0.09, rot=(-12, 0, 0))   # cowl in front of the cockpit
    for sx in (-1, 1): k.rbox('shell', (0.2, 0.9, 0.2), (sx * 0.47, 0.1, 0.40), 0.09)   # side pods
    for sx in (-1, 1):
        k.rbox('Paint', (0.04, 0.78, 0.26), (sx * 0.44, -0.98, 0.74), 0.015, 2, rot=(32, 0, 0))   # swept fins
        k.rbox('Glow', (0.022, 1.5, 0.028), (sx * 0.605, -0.08, 0.40), 0.008, 1)                 # neon side strips
        k.rbox('Glow', (0.02, 0.7, 0.02), (sx * 0.44, -0.86, 0.95), 0.006, 1, rot=(32, 0, 0))     # neon fin edges
        k.rbox('Glow', (0.03, 0.52, 0.02), (sx * 0.18, 0.86, 0.425), 0.006, 1, rot=(-6, 0, sx * 22))  # V on the nose
        k.rbox('Glow', (0.24, 0.03, 0.04), (sx * 0.33, 1.06, 0.36), 0.01, 1)                    # slit headlights
    k.rbox('Dark', (0.6, 0.06, 0.08), (0, 1.12, 0.25), 0.02, 1)
    k.wheels(0.215, 0.24, hub='Dark', rim='Glow')
    k.build('comet')

DESIGNS = {'cruiser': cruiser, 'trailblazer': trailblazer, 'striker': striker, 'rhino': rhino, 'comet': comet}
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a in DESIGNS] or list(DESIGNS)
    for n in args: DESIGNS[n]()
