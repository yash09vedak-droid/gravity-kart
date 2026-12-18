# v1.67.0: the five shop karts from Yash's reference sheet (17 Dec): Classic Cruiser, Trailblazer, Striker GT, Jungle Rhino, Comet X.
# v1.67.2: rebuilt as five different vehicles like the sheet (own size, wheels, ride height; body up to the rider's chest; steering wheel).
# Run headless:  python3 art/gk_karts.py [id ...]   (bpy 4.x/5.x). Writes client/public/models/kart-<id>.glb and art/gk-kart-<id>.blend.
# Same contract as the toy kart (kart.glb, art/gk_kart_toy.py): KartRoot > Body (material Paint = the racer's colour), Dark, Chrome, Rubber,
# White, Light, plus fixed colours Accent / Accent2 / Glow; Bar = the steering wheel (tilted; game.js turns it with rotation.y, which spins it
# about its own column) > BarGrip (rim), BarChrome (column), BarMitts (gloves), GripL / GripR (empties: where the rider's hands go, read by
# game.js); Lever (hand brake, child of KartRoot: game.js sets its z). The rider sits where game.js puts it in every kart (mascot body
# x ±0.37, y -0.96..-0.10, z 0.32..1.11), so each body is built round that. Blender +Y = front, +Z up, tyre bottoms on z = 0.
import bpy, bmesh, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'client/public/models/kart.glb')
WX, WF, WR = 0.56, 0.62, -0.64

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

class Kart:
    def __init__(self, paint, accent='#ffffff', accent2='#ffcc22', glow='#26e6ff', glow2='#b04dff', light='#fff2c0'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=SRC)
        for o in list(bpy.data.objects):  # keep only KartRoot from the toy kart (v1.67.2: the steering wheel is built here)
            if o.name != 'KartRoot': bpy.data.objects.remove(o, do_unlink=True)
        self.root = bpy.data.objects['KartRoot']
        def mat(name, col, rough=0.45, metal=0.0, emit=None, strength=1.5):
            m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
            b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*srgb(col), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
            if emit: b.inputs['Emission Color'].default_value = (*srgb(emit), 1); b.inputs['Emission Strength'].default_value = strength
            return m
        self.M = {'Paint': mat('Paint', paint, 0.3), 'Dark': mat('Dark', '#1c1e24', 0.55), 'Chrome': mat('Chrome', '#c4c8d0', 0.25, 0.9),
                  'Rubber': mat('Rubber', '#141416', 0.85), 'White': mat('White', '#f4f4f4', 0.4), 'Light': mat('Light', light, 0.2, 0, light, 2.0),
                  'Accent': mat('Accent', accent, 0.4), 'Accent2': mat('Accent2', accent2, 0.35), 'Glow': mat('Glow', glow, 0.25, 0, glow, 3.0), 'Glow2': mat('Glow2', glow2, 0.25, 0, glow2, 3.0)}
        self.parts = {k: [] for k in self.M}; self.shell = []; self.cuts = []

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
        out = [self.tube(kind, a, b, r, verts) for a, b in zip(pts, pts[1:])]
        return out + [self.sph(kind, r, p, seg=8) for p in pts[1:-1]]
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

    def loft(self, kind, secs, n=24, ex=2.6, x=0.0):
        """A rounded body swept along y: secs = [(y, half width, z bottom, z top), ...] front to back or back to front; each cross-section
        is a superellipse (ex 2 = ellipse, bigger = boxier). x shifts it sideways (pods, fenders)."""
        bm = bmesh.new(); rings = []
        for (y, w, zb, zt) in secs:
            zc, h = (zb + zt) / 2, (zt - zb) / 2; ring = []
            for i in range(n):
                a = 2 * math.pi * i / n; c, sn = math.cos(a), math.sin(a)
                ring.append(bm.verts.new((x + w * math.copysign(abs(c) ** (2 / ex), c), y, zc + h * math.copysign(abs(sn) ** (2 / ex), sn))))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        bm.faces.new(rings[0]); bm.faces.new(rings[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('loft'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('loft', me); bpy.context.scene.collection.objects.link(o)
        return self._put(kind, o)
    def cut(self, size, loc, bev=0.12, rot=(0, 0, 0)):
        """A rounded box taken out of the body shell (the cockpit opening) before it is smoothed."""
        o = self.rbox('Dark', size, loc, bev, 3, rot); self.parts['Dark'].remove(o); self.cuts.append(o); return o

    def wells(self, R, W, x, ys, gap=0.05):
        """Wheel wells: cylinders cut out of the body round each wheel, so the tyres sit in arches."""
        for y in ys:
            for sx in (-1, 1):
                bpy.ops.mesh.primitive_cylinder_add(radius=R + gap, depth=W + 0.3, location=(sx * (x + 0.1), y, R), rotation=(0, math.radians(90), 0), vertices=28)
                self.cuts.append(bpy.context.object)
    @staticmethod
    def top(secs, y):
        """Height of a loft's top at y (straight between sections)."""
        pts = sorted((a[0], a[3]) for a in secs)
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            if y0 <= y <= y1: return z0 + (z1 - z0) * (y - y0) / (y1 - y0)
        return pts[0][1] if y < pts[0][0] else pts[-1][1]
    def stripe(self, kind, secs, x, y0, y1, w=0.09, lift=0.006, n=10):
        """A thin strip lying on a loft's top from y0 to y1 at side offset x."""
        for i in range(n):
            ya, yb = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n; za, zb = self.top(secs, ya) + lift, self.top(secs, yb) + lift
            self.tube(kind, (x, ya, za), (x, yb, zb), 0.001) if False else None
            d = math.hypot(yb - ya, zb - za); ang = math.degrees(math.atan2(zb - za, yb - ya))
            self.rbox(kind, (w, d + 0.004, 0.014), (x, (ya + yb) / 2, (za + zb) / 2), 0.004, 1, rot=(ang, 0, 0))

    # ---- shared pieces ----
    def seat(self, kind='Dark', back=1.0):
        """Seat cushion under the rider and a backrest behind its backpack (the rider is placed by game.js, the same in every kart)."""
        self.rbox(kind, (0.70, 0.62, 0.10), (0, -0.52, 0.27), 0.04)
        self.rbox(kind, (0.74, 0.12, 0.62 * back), (0, -1.03, 0.32 + 0.31 * back), 0.05, 3, rot=(-10, 0, 0))
        self.rbox('Dark', (0.84, 1.0, 0.04), (0, -0.45, 0.22), 0.01, 1)   # cockpit floor
    def steering(self, loc=(0, 0.12, 0.70), tilt=58, R=0.17, rim='Dark', col_len=0.4):
        """The steering wheel on node Bar, tilted so it faces the rider; Bar's local Z is the column, so game.js's rotation.y turns it."""
        bar = bpy.data.objects.new('Bar', None); bpy.context.scene.collection.objects.link(bar)
        bar.location = loc; bar.rotation_euler = (math.radians(tilt), 0, 0); bar.parent = self.root; bpy.context.view_layer.update()
        M = bar.matrix_world; rot = (tilt, 0, 0); W = lambda p: tuple(M @ Vector(p))
        def into(objs, name, kind):
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs: o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            if len(objs) > 1: bpy.ops.object.join()
            o = bpy.context.object; o.name = name; o.data.name = name; o.data.materials.clear(); o.data.materials.append(self.M[kind])
            for f in o.data.polygons: f.use_smooth = True
            mw = o.matrix_world.copy(); o.parent = bar; o.matrix_world = mw
        n0 = {k: len(v) for k, v in self.parts.items()}
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=0.026, major_segments=28, minor_segments=8, location=loc, rotation=[math.radians(r) for r in rot]); ring = [bpy.context.object]
        bpy.ops.object.transform_apply(rotation=True)
        ring.append(self.cyl(rim, 0.055, 0.05, W((0, 0, 0.0)), rot=(tilt, 0, 0), verts=16))
        for ang in (180, 0, 270): ring.append(self.tube(rim, W((0, 0, 0)), W((R * math.cos(math.radians(ang)), R * math.sin(math.radians(ang)), 0)), 0.018, 8))
        col = [self.tube('Dark', W((0, 0, -0.02)), W((0, 0, -col_len)), 0.03, 10)]
        mitts = [self.sph('White', 1, W((sx * R, 0.01, 0.025)), (0.07, 0.085, 0.06), 12) for sx in (-1, 1)]
        for k, v in self.parts.items(): del v[n0[k]:]   # these belong to the wheel, not the kart body
        into(ring, 'BarGrip', rim); into(col, 'BarChrome', 'Dark'); into(mitts, 'BarMitts', 'White')
        for g, sx in (('GripL', -1), ('GripR', 1)):
            e = bpy.data.objects.new(g, None); bpy.context.scene.collection.objects.link(e); e.parent = bar; e.location = (sx * R, 0.01, 0.025)
        self.bar = bar
    def lever(self, x=0.36, z=0.46):
        """Hand brake beside the rider; game.js sets its z (three) to -0.07 + 0.05 * brake, so it sits at Blender y = 0.07."""
        o = self.tube('Dark', (x, 0.07, z - 0.16), (x, 0.07, z), 0.022, 8); k = self.sph('Accent2', 0.04, (x, 0.07, z), seg=10)
        for v in (o, k): self.parts['Dark' if v is o else 'Accent2'].remove(v)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); k.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
        o = bpy.context.object; o.name = 'Lever'; o.data.name = 'Lever'; o.data.materials.clear(); o.data.materials.append(self.M['Dark'])
        mw = o.matrix_world.copy(); o.parent = self.root; o.matrix_world = mw
    def wheels(self, R=0.215, W=0.22, hub='Chrome', spokes=0, whitewall=False, knobs=0, rim=None, x=WX, wf=WF, wr=WR, tyre_rim=None, hubR=0.52):
        z = R + (0.034 if knobs else 0)  # tread blocks stick out: lift the axle so they stand on the road, not in it
        for (y) in (wf, wr):
            for sx in (-1, 1):
                n0 = {k: len(v) for k, v in self.parts.items()}
                t = self.cyl('Rubber', R, W, (sx * x, y, z), rot=(0, 90, 0), verts=22)
                m = t.modifiers.new('b', 'BEVEL'); m.width = min(0.06, R * 0.25); m.segments = 2; m.limit_method = 'NONE'
                bpy.context.view_layer.objects.active = t; bpy.ops.object.modifier_apply(modifier='b')
                fx = sx * (x + W / 2)
                if whitewall: self.cyl('White', R * 0.78, 0.012, (fx + sx * 0.003, y, z), rot=(0, 90, 0), verts=22)
                self.cyl(hub, R * hubR, 0.035, (fx + sx * 0.01, y, z), rot=(0, 90, 0), verts=20)
                self.cyl(hub if hub != 'Chrome' else 'Chrome', R * 0.18, 0.06, (fx + sx * 0.025, y, z), rot=(0, 90, 0), verts=10)
                for k in range(spokes):
                    a = 2 * math.pi * k / spokes
                    self.tube('Dark' if hub == 'Chrome' else 'Chrome', (fx + sx * 0.03, y, z), (fx + sx * 0.03, y + R * hubR * 0.95 * math.cos(a), z + R * hubR * 0.95 * math.sin(a)), 0.016, 6)
                if rim: self.torus(rim, R * 0.62, 0.018, (fx + sx * 0.015, y, z), 'X', 24)
                if tyre_rim: self.torus(tyre_rim, R * 0.9, 0.022, (fx + sx * 0.004, y, z), 'X', 28)   # glowing ring on the tyre wall
                for k in range(knobs):  # chunky tread blocks round an off-road tyre
                    a = 2 * math.pi * (k + 0.5) / knobs
                    self.rbox('Rubber', (W * 0.86, 0.07, 0.05), (sx * x, y + (R + 0.01) * math.cos(a), z + (R + 0.01) * math.sin(a)), 0.012, 1, rot=(-math.degrees(a) + 90, 0, 0))
                self.wheel_node(n0, (sx * x, y, z), ('F' if y == wf else 'R') + ('L' if sx < 0 else 'R'))
    def wheel_node(self, n0, axle, tag):
        """v1.67.5: one wheel as its own part, pivot at the axle, so game.js can spin it (WheelFL ... local X = axle); the front ones sit in a
        SteerFL / SteerFR node that game.js turns with the steering."""
        objs = []
        for k, v in self.parts.items():
            for o in v[n0[k]:]: o.data.materials.clear(); o.data.materials.append(self.M[k]); objs.append(o)
            del v[n0[k]:]
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        w = bpy.context.object; w.name = 'Wheel' + tag; w.data.name = w.name
        for p in w.data.polygons: p.use_smooth = True
        nt = sum(len(p.vertices) - 2 for p in w.data.polygons)
        if nt > 420: d = w.modifiers.new('dec', 'DECIMATE'); d.ratio = max(0.35, 420 / nt); bpy.ops.object.modifier_apply(modifier='dec')
        bpy.context.scene.cursor.location = axle; bpy.ops.object.origin_set(type='ORIGIN_CURSOR'); bpy.context.scene.cursor.location = (0, 0, 0)
        if tag[0] == 'F':
            st = bpy.data.objects.new('Steer' + tag[1], None); bpy.context.scene.collection.objects.link(st); st.location = axle; st.parent = self.root
            bpy.context.view_layer.update(); mw = w.matrix_world.copy(); w.parent = st; w.matrix_world = mw
        else:
            mw = w.matrix_world.copy(); w.parent = self.root; w.matrix_world = mw
    def lamp(self, loc, r=0.085, scale=(1, 0.45, 1), rim=True):
        self.sph('Light', r, loc, scale, 12)
        if rim: self.torus('Chrome', r * 1.05, 0.014, (loc[0], loc[1] - 0.005, loc[2]), 'Y', 18)

    # ---- finish: fuse the shell, join by material, export ----
    def build(self, out_id, shell_faces=1500, voxel=0.02):
        if self.shell:
            bpy.ops.object.select_all(action='DESELECT')
            for o in self.shell: o.select_set(True)
            bpy.context.view_layer.objects.active = self.shell[0]; bpy.ops.object.join(); sh = bpy.context.object
            m = sh.modifiers.new('fuse', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='fuse')   # one closed solid
            for c in self.cuts:   # cockpit openings
                b = sh.modifiers.new('cut', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = c; b.solver = 'EXACT'; bpy.ops.object.modifier_apply(modifier='cut')
                bpy.data.objects.remove(c, do_unlink=True)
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
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
        out = os.path.join(ROOT, 'client/public/models/kart.glb' if out_id == 'toy' else f'client/public/models/kart-{out_id}.glb')  # v1.67.3: 'toy' is the default kart
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'gk-kart-{out_id}.blend'))
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True)
        print(f'{out_id}: {tris} triangles, {os.path.getsize(out) // 1024} KB', flush=True)


# ======================================================================================================================
# v1.67.2: the sheet's karts, each built round the seated rider. Every body: a loft (Paint shell), wheel wells and the cockpit cut out of it.
def striker():  # 1 Striker GT: low wide red sports car, high rear haunches, swept headlights, twin white stripes, chequered flank, big wing
    R, W, X, WF2, WR2 = 0.27, 0.27, 0.62, 0.68, -0.70
    k = Kart('#d81e1e', glow='#ff2a2a', light='#ffc83a'); k.seat('Dark'); k.steering((0, 0.14, 0.63), 64, 0.18); k.lever()
    body = [(-1.12, 0.46, 0.22, 0.58), (-1.02, 0.60, 0.15, 0.70), (-0.80, 0.67, 0.13, 0.74), (-0.45, 0.66, 0.13, 0.70), (-0.05, 0.66, 0.13, 0.69),
            (0.30, 0.66, 0.13, 0.67), (0.62, 0.67, 0.13, 0.62), (0.88, 0.64, 0.13, 0.56), (1.04, 0.58, 0.14, 0.48), (1.13, 0.46, 0.16, 0.38)]
    k.loft('shell', body, 28, 2.8)
    for sx in (-1, 1):
        k.loft('shell', [(-0.98, 0.10, 0.34, 0.66), (-0.74, 0.15, 0.30, 0.82), (-0.50, 0.14, 0.30, 0.78), (-0.34, 0.08, 0.34, 0.66)], 16, 2.2, x=sx * 0.56)   # rear haunch
        k.loft('shell', [(0.40, 0.08, 0.30, 0.62), (0.66, 0.13, 0.28, 0.72), (0.92, 0.11, 0.28, 0.62), (1.06, 0.06, 0.30, 0.50)], 16, 2.2, x=sx * 0.56)      # front fender
    k.wells(R, W, X, (WF2, WR2)); k.cut((0.86, 1.02, 1.0), (0, -0.50, 0.86), 0.16)
    k.rbox('Dark', (0.76, 0.26, 0.06), (0, 0.16, 0.62), 0.03, 2, rot=(-14, 0, 0))   # dash
    for sx in (-1, 1):
        k.stripe('White', body, sx * 0.12, 0.05, 1.10, 0.11)
        k.rbox('Light', (0.36, 0.13, 0.08), (sx * 0.37, 0.99, 0.52), 0.025, 2, rot=(-32, 0, sx * -28))   # swept headlights
        for i in range(4):   # chequered flag on the rear haunch
            for j in range(3): k.rbox('White' if (i + j) % 2 else 'Dark', (0.012, 0.07, 0.07), (sx * 0.705, -0.52 - i * 0.07, 0.48 + j * 0.07), 0, 1)
        k.rbox('Glow', (0.24, 0.04, 0.07), (sx * 0.32, -1.13, 0.50), 0.015, 1)           # tail lights
        k.tube('Dark', (sx * 0.34, -0.96, 0.66), (sx * 0.36, -1.06, 1.08), 0.032, 10)     # wing stalks
        k.rbox('Paint', (0.04, 0.40, 0.26), (sx * 0.66, -1.08, 1.12), 0.012, 2)            # end plates
    k.rbox('Paint', (1.30, 0.36, 0.05), (0, -1.08, 1.14), 0.02, 2, rot=(-8, 0, 0))          # wing
    k.rbox('White', (0.34, 0.20, 0.01), (0, -1.08, 1.168), 0.004, 1, rot=(-8, 0, 0))
    k.rbox('Dark', (0.96, 0.10, 0.20), (0, 1.10, 0.28), 0.04, 2)                           # wide grille
    for z in (0.24, 0.31): k.rbox('Paint', (0.80, 0.03, 0.02), (0, 1.155, z), 0.006, 1)
    k.rbox('Dark', (1.04, 0.18, 0.03), (0, 1.12, 0.13), 0.012, 1)                          # splitter
    k.wheels(R, W, hub='Chrome', spokes=6, x=X, wf=WF2, wr=WR2, hubR=0.66)
    k.build('striker')

def trailblazer():  # 2 Trailblazer: tall yellow buggy, narrow tub between big knobbly tyres, flat bonnet, round lamps, bull bar, roll cage + 3-lamp bar
    R, W, X, WF2, WR2 = 0.33, 0.30, 0.66, 0.70, -0.72
    k = Kart('#ffc21a', accent='#f0a818', accent2='#ff8a1a', light='#fff1b0'); k.seat('Dark'); k.steering((0, 0.12, 0.66), 62, 0.18); k.lever(0.34, 0.52)
    body = [(-1.02, 0.46, 0.40, 0.70), (-0.94, 0.51, 0.36, 0.72), (-0.30, 0.51, 0.36, 0.70), (0.14, 0.51, 0.36, 0.68), (0.38, 0.52, 0.38, 0.78),
            (1.02, 0.50, 0.38, 0.80), (1.12, 0.46, 0.40, 0.74)]
    k.loft('shell', body, 28, 4.5); k.cut((0.82, 1.0, 1.0), (0, -0.50, 0.86), 0.12)
    k.rbox('Dark', (0.80, 1.90, 0.18), (0, -0.02, 0.30), 0.05, 2)                       # chassis under the tub
    k.rbox('Dark', (0.72, 0.22, 0.05), (0, 0.18, 0.69), 0.02, 2, rot=(-14, 0, 0))       # dash
    for sx in (-1, 1):
        for y in (WF2, WR2): k.arch(sx * X, y, R + 0.034, R + 0.04, R + 0.09, W + 0.04, a0=0, a1=180, kind='Dark')   # fender flares
        k.lamp((sx * 0.30, 1.13, 0.62), 0.095, (1, 0.5, 1))                                # round headlights
        k.prism('Dark', [(-0.30, 0.40), (0.30, 0.40), (0.30, 0.46), (-0.30, 0.46)], sx * 0.512, 0.012)      # mountain decal on the cockpit side
        k.prism('White', [(-0.28, 0.46), (-0.14, 0.64), (-0.04, 0.55), (0.06, 0.66), (0.24, 0.46)], sx * 0.512, 0.012)
        k.prism('Accent2', [(-0.18, 0.47), (-0.10, 0.57), (-0.02, 0.48)], sx * 0.52, 0.012)
        k.path('Dark', [(sx * 0.46, -0.98, 0.70), (sx * 0.42, -0.98, 1.30), (sx * 0.40, -0.84, 1.38), (sx * 0.40, 0.10, 1.38), (sx * 0.44, 0.26, 1.18), (sx * 0.48, 0.40, 0.78)], 0.034)   # roll cage
    k.tube('Dark', (-0.40, -0.84, 1.38), (0.40, -0.84, 1.38), 0.034); k.tube('Dark', (-0.40, 0.10, 1.38), (0.40, 0.10, 1.38), 0.034)
    k.tube('Dark', (-0.44, -0.98, 1.05), (0.44, -0.98, 1.05), 0.03)
    k.tube('Dark', (-0.47, 0.36, 0.90), (-0.58, 0.40, 0.98), 0.012); k.rbox('Dark', (0.04, 0.10, 0.07), (-0.60, 0.40, 1.00), 0.012, 1)   # mirror
    k.rbox('Dark', (0.76, 0.11, 0.08), (0, 0.14, 1.45), 0.03, 2)                         # light bar
    for x in (-0.25, 0, 0.25): k.sph('Light', 0.08, (x, 0.18, 1.54), (1, 0.75, 1), 14); k.torus('Dark', 0.083, 0.015, (x, 0.22, 1.54), 'Y', 18)
    for i in range(5): k.rbox('Dark', (0.05, 0.04, 0.22), (-0.16 + i * 0.08, 1.125, 0.60), 0.012, 1)   # vertical grille
    k.rbox('Dark', (0.92, 0.06, 0.07), (0, 1.12, 0.44), 0.02, 1)
    k.path('Chrome', [(-0.46, 1.10, 0.36), (-0.40, 1.24, 0.38), (0.40, 1.24, 0.38), (0.46, 1.10, 0.36)], 0.032)   # bull bar
    for sx in (-1, 1): k.tube('Chrome', (sx * 0.28, 1.24, 0.38), (sx * 0.28, 1.22, 0.56), 0.026)
    k.tube('Chrome', (-0.28, 1.22, 0.56), (0.28, 1.22, 0.56), 0.026)
    k.wheels(R, W, hub='Accent', knobs=10, x=X, wf=WF2, wr=WR2, hubR=0.62)
    k.build('trailblazer', 1250)

def comet():  # 3 Comet X: low blue wedge, purple neon lines, cyan slit lights, glowing cyan wheel rings, tall swept purple fins
    R, W, X, WF2, WR2 = 0.26, 0.26, 0.62, 0.70, -0.70
    k = Kart('#2f5bff', accent='#111522', glow='#2ef0ff', glow2='#b44dff'); k.seat('Dark'); k.steering((0, 0.14, 0.62), 64, 0.18); k.lever()
    body = [(-1.14, 0.48, 0.22, 0.52), (-1.02, 0.62, 0.15, 0.64), (-0.72, 0.67, 0.13, 0.68), (-0.30, 0.66, 0.13, 0.66), (0.10, 0.65, 0.13, 0.63),
            (0.45, 0.64, 0.13, 0.57), (0.80, 0.60, 0.13, 0.46), (1.04, 0.50, 0.14, 0.36), (1.18, 0.34, 0.16, 0.27)]
    k.loft('shell', body, 28, 3.0)
    for sx in (-1, 1):
        k.loft('shell', [(-1.02, 0.08, 0.32, 0.62), (-0.74, 0.15, 0.28, 0.76), (-0.48, 0.13, 0.28, 0.72), (-0.30, 0.06, 0.32, 0.62)], 16, 2.4, x=sx * 0.56)
        k.loft('shell', [(0.42, 0.07, 0.28, 0.56), (0.70, 0.13, 0.26, 0.64), (0.98, 0.09, 0.26, 0.50), (1.10, 0.05, 0.28, 0.40)], 16, 2.4, x=sx * 0.56)
    k.wells(R, W, X, (WF2, WR2)); k.cut((0.86, 1.02, 1.0), (0, -0.50, 0.84), 0.16)
    k.loft('Accent', [(0.02, 0.36, 0.58, 0.66), (0.30, 0.30, 0.55, 0.64), (0.55, 0.16, 0.52, 0.58)], 18, 2.4)   # black glossy cowl in front of the rider
    for sx in (-1, 1):
        k.rbox('Glow', (0.36, 0.07, 0.045), (sx * 0.38, 1.0, 0.40), 0.015, 1, rot=(-26, 0, sx * -30))          # cyan slit headlights
        k.rbox('Glow', (0.20, 0.05, 0.03), (sx * 0.30, 1.13, 0.24), 0.01, 1, rot=(0, 0, sx * -18))
        k.stripe('Glow2', body, sx * 0.26, 0.10, 0.95, 0.03, 0.01)                                              # purple neon lines on the bonnet
        k.rbox('Glow2', (0.025, 1.30, 0.03), (sx * 0.69, -0.20, 0.42), 0.008, 1)                                # neon along the sides
        k.rbox('Paint', (0.05, 0.95, 0.30), (sx * 0.52, -0.95, 0.86), 0.02, 2, rot=(-26, 0, sx * -6))          # big fins sweeping up and back
        k.rbox('Glow2', (0.035, 0.95, 0.035), (sx * 0.52, -0.884, 0.995), 0.01, 1, rot=(-26, 0, sx * -6))      # neon fin edges
        k.rbox('Glow', (0.22, 0.035, 0.05), (sx * 0.30, -1.15, 0.46), 0.01, 1)                                 # tail lights
    k.rbox('Dark', (0.70, 0.10, 0.14), (0, 1.10, 0.25), 0.03, 2)
    k.wheels(R, W, hub='Dark', x=X, wf=WF2, wr=WR2, hubR=0.66, rim='Glow2', tyre_rim='Glow')
    k.build('comet')

def cruiser():  # 4 Classic Cruiser: rounded teal roadster, big round fenders and lamps, cream bonnet with a gold star, chrome grille and bumper, white walls
    R, W, X, WF2, WR2 = 0.25, 0.24, 0.60, 0.66, -0.66
    k = Kart('#1aa595', accent='#f4e6c4', accent2='#6b2e57', glow='#ffc21a', light='#fff0b8'); k.seat('Accent2'); k.steering((0, 0.14, 0.64), 62, 0.18); k.lever()
    k.M['Glow'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.4
    body = [(-1.08, 0.46, 0.20, 0.56), (-0.98, 0.58, 0.15, 0.66), (-0.70, 0.62, 0.14, 0.68), (-0.30, 0.62, 0.14, 0.66), (0.10, 0.60, 0.14, 0.64),
            (0.50, 0.58, 0.15, 0.62), (0.88, 0.52, 0.17, 0.56), (1.05, 0.40, 0.20, 0.46)]
    k.loft('shell', body, 28, 2.3)
    for sx in (-1, 1):
        k.sph('shell', 1, (sx * 0.56, WF2 + 0.04, 0.44), (0.20, 0.42, 0.32), 24)    # big round front fenders
        k.sph('shell', 1, (sx * 0.56, WR2 - 0.02, 0.44), (0.19, 0.40, 0.30), 24)    # rear fenders
    k.wells(R, W, X, (WF2, WR2), 0.04); k.cut((0.86, 1.0, 1.0), (0, -0.50, 0.86), 0.18)
    k.loft('Accent', [(0.10, 0.30, 0.50, 0.68), (0.55, 0.32, 0.46, 0.66), (0.92, 0.26, 0.40, 0.58), (1.06, 0.16, 0.36, 0.50)], 22, 2.3)   # cream bonnet
    k.star('Glow', (0, 0.62, 0.665), 0.10, 0.02)
    for sx in (-1, 1): k.lamp((sx * 0.52, 1.02, 0.66), 0.12, (1, 0.5, 1))           # big round lamps on the fenders
    k.torus('Chrome', 0.20, 0.02, (0, 1.10, 0.34), 'Y', 28)                          # grille surround
    for i in range(4): k.tube('Chrome', (-0.17, 1.11, 0.25 + i * 0.06), (0.17, 1.11, 0.25 + i * 0.06), 0.014, 8)
    k.rbox('Dark', (0.34, 0.04, 0.26), (0, 1.09, 0.33), 0.03, 1)
    k.path('Chrome', [(-0.68, 0.92, 0.20), (-0.60, 1.18, 0.20), (0.60, 1.18, 0.20), (0.68, 0.92, 0.20)], 0.045)   # front bumper
    k.path('Chrome', [(-0.62, -1.00, 0.24), (-0.54, -1.16, 0.24), (0.54, -1.16, 0.24), (0.62, -1.00, 0.24)], 0.035)
    k.tube('Chrome', (-0.46, 0.62, 0.70), (-0.50, 0.66, 1.06), 0.011, 6); k.sph('White', 0.05, (-0.50, 0.66, 1.09), seg=12)   # antenna
    for sx in (-1, 1): k.rbox('Glow', (0.14, 0.04, 0.07), (sx * 0.34, -1.08, 0.50), 0.02, 1)
    k.wheels(R, W, hub='Accent', whitewall=False, x=X, wf=WF2, wr=WR2, hubR=0.62)
    k.build('cruiser')

def rhino():  # 5 Jungle Rhino: chunky green off-roader, narrow tub between big tyres, two cream horns, orange rims and roll bar, fog lamps
    R, W, X, WF2, WR2 = 0.34, 0.32, 0.645, 0.70, -0.72
    k = Kart('#6cc22a', accent='#ff8a1a', accent2='#f1e6cf', light='#ffc84a'); k.seat('Dark'); k.steering((0, 0.12, 0.66), 62, 0.18); k.lever(0.34, 0.52)
    body = [(-1.04, 0.46, 0.40, 0.72), (-0.94, 0.53, 0.36, 0.76), (-0.30, 0.53, 0.36, 0.72), (0.14, 0.53, 0.36, 0.70), (0.38, 0.55, 0.38, 0.82),
            (0.96, 0.55, 0.38, 0.80), (1.12, 0.48, 0.38, 0.66)]
    k.loft('shell', body, 28, 3.2); k.cut((0.82, 1.0, 1.0), (0, -0.50, 0.86), 0.12)
    k.rbox('Dark', (0.82, 1.90, 0.18), (0, -0.02, 0.30), 0.05, 2)
    k.rbox('Dark', (0.72, 0.22, 0.05), (0, 0.18, 0.69), 0.02, 2, rot=(-14, 0, 0))
    for sx in (-1, 1):
        for y in (WF2, WR2): k.arch(sx * X, y, R + 0.034, R + 0.04, R + 0.10, W + 0.05, a0=-4, a1=184, kind='Dark')
        k.cyl('Accent2', 0.13, 0.50, (sx * 0.30, 0.96, 1.02), rot=(-24, 0, sx * 8), verts=18, r2=0.0)   # horns, up and back
        k.lamp((sx * 0.40, 1.08, 0.68), 0.07, (1, 0.5, 1))
        k.lamp((sx * 0.30, 1.22, 0.36), 0.06, (1, 0.5, 1), rim=False)                                   # fog lamps
        k.rbox('Accent', (0.02, 0.62, 0.06), (sx * 0.535, -0.05, 0.60), 0.01, 1)                        # orange side stripe
        k.path('Accent', [(sx * 0.46, -0.98, 0.72), (sx * 0.42, -0.98, 1.30), (sx * 0.28, -0.98, 1.40)], 0.04)   # roll bar
    k.tube('Accent', (-0.28, -0.98, 1.40), (0.28, -0.98, 1.40), 0.04)
    for i in range(4): k.rbox('Dark', (0.13, 0.04, 0.07), (-0.24 + i * 0.16, 1.12, 0.56), 0.012, 1)
    k.rbox('Dark', (1.00, 0.16, 0.16), (0, 1.18, 0.34), 0.04, 2)                                       # bumper
    k.wheels(R, W, hub='Accent', knobs=10, x=X, wf=WF2, wr=WR2, hubR=0.62)
    k.build('rhino', 1300)

def handlebar(k, loc=(0, 0.10, 0.76), half=0.32):
    """The default kart's T handlebar on node Bar (upright: game.js turns it about the vertical), grips, gloves and hand markers."""
    bar = bpy.data.objects.new('Bar', None); bpy.context.scene.collection.objects.link(bar); bar.location = loc; bar.parent = k.root; bpy.context.view_layer.update()
    X, Y, Z = loc; n0 = {kk: len(v) for kk, v in k.parts.items()}
    col = [k.tube('Dark', (X, Y + 0.02, Z - 0.02), (X, Y + 0.16, Z - 0.40), 0.028, 10)]
    cross = k.path('Chrome', [(X - half + 0.08, Y - 0.04, Z + 0.03), (X - 0.08, Y, Z), (X + 0.08, Y, Z), (X + half - 0.08, Y - 0.04, Z + 0.03)], 0.02)
    grips = [k.cyl('Dark', 0.042, 0.16, (sx * half, Y - 0.05, Z + 0.03), rot=(0, 90, 0), verts=14) for sx in (-1, 1)]
    mitts = [k.sph('White', 1, (sx * half, Y - 0.05, Z + 0.06), (0.07, 0.08, 0.06), 12) for sx in (-1, 1)]
    for kk, v in k.parts.items(): del v[n0[kk]:]
    def into(objs, name, kind):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.object; o.name = name; o.data.name = name; o.data.materials.clear(); o.data.materials.append(k.M[kind])
        for f in o.data.polygons: f.use_smooth = True
        mw = o.matrix_world.copy(); o.parent = bar; o.matrix_world = mw
    into(col, 'BarChrome', 'Dark'); into(cross, 'BarBend', 'Chrome'); into(grips, 'BarGrip', 'Dark'); into(mitts, 'BarMitts', 'White')
    for g, sx in (('GripL', -1), ('GripR', 1)):
        e = bpy.data.objects.new(g, None); bpy.context.scene.collection.objects.link(e); e.parent = bar; e.location = (sx * half, -0.05, 0.05)
    k.bar = bar

def toy():  # the free default kart (Yash's 17 Dec picture): yellow tub, open cockpit, high-back grey seat, black roll hoop, T handlebar,
            # twin white stripes, chequered side decal, grey wrap-around bumper with amber light strips, grey side skirts, black wheels, grey rims
    R, W, X, WF2, WR2 = 0.235, 0.22, 0.58, 0.64, -0.66
    k = Kart('#ffb21a', accent='#4a4e57', light='#ffb43a')
    body = [(-1.14, 0.50, 0.17, 0.56), (-1.04, 0.60, 0.13, 0.67), (-0.75, 0.64, 0.13, 0.71), (-0.40, 0.64, 0.13, 0.67), (-0.05, 0.63, 0.13, 0.58),
            (0.35, 0.62, 0.13, 0.53), (0.70, 0.62, 0.13, 0.51), (0.98, 0.58, 0.14, 0.45), (1.14, 0.48, 0.16, 0.37), (1.20, 0.36, 0.19, 0.29)]
    k.loft('shell', body, 28, 2.6)
    k.wells(R, W, X, (WF2, WR2), 0.04); k.cut((0.92, 1.56, 1.0), (0, -0.22, 0.84), 0.16)   # long open cockpit, from the seat to the handlebar
    k.rbox('Accent', (0.62, 0.58, 0.12), (0, -0.50, 0.27), 0.05, 3)                        # seat cushion
    k.rbox('Accent', (0.66, 0.14, 0.54), (0, -1.01, 0.58), 0.07, 3, rot=(-12, 0, 0))       # seat back (v1.67.5: lower, so the rider shows from behind)
    for i in range(3): k.rbox('Dark', (0.46, 0.02, 0.025), (0, -0.935 - 0.012 * i, 0.46 + i * 0.12), 0.008, 1, rot=(-12, 0, 0))   # stitched ribs
    for sx in (-1, 1): k.rbox('Accent', (0.10, 0.50, 0.14), (sx * 0.30, -0.50, 0.36), 0.04, 2)   # side bolsters
    k.rbox('Dark', (0.84, 1.40, 0.04), (0, -0.20, 0.20), 0.01, 1)                          # cockpit floor
    k.path('Dark', [(-0.30, -1.12, 0.62), (-0.30, -1.13, 1.04), (-0.20, -1.13, 1.15), (0.20, -1.13, 1.15), (0.30, -1.13, 1.04), (0.30, -1.12, 0.62)], 0.035)   # roll hoop
    k.path('Accent', [(-0.62, 0.78, 0.22), (-0.58, 1.10, 0.22), (-0.36, 1.27, 0.22), (0.36, 1.27, 0.22), (0.58, 1.10, 0.22), (0.62, 0.78, 0.22)], 0.08)   # wrap bumper
    for sx in (-1, 1):
        k.stripe('White', body, sx * 0.075, 0.62, 1.16, 0.10)
        k.rbox('Light', (0.22, 0.03, 0.045), (sx * 0.30, 1.345, 0.22), 0.015, 1)          # amber light strips
        k.rbox('Accent', (0.05, 0.84, 0.09), (sx * 0.635, -0.01, 0.17), 0.02, 2)           # side skirts
        for i in range(4):
            for j in range(2): k.rbox('White' if (i + j) % 2 else 'Paint', (0.012, 0.07, 0.07), (sx * 0.648, -0.18 - i * 0.07, 0.42 + j * 0.07), 0, 1)
        k.rbox('Glow', (0.20, 0.03, 0.05), (sx * 0.30, -1.15, 0.46), 0.01, 1)             # tail lights
    handlebar(k); k.lever()
    k.wheels(R, W, hub='Accent', spokes=5, x=X, wf=WF2, wr=WR2, hubR=0.6)
    k.build('toy', 1100)

DESIGNS = {'toy': toy, 'cruiser': cruiser, 'trailblazer': trailblazer, 'striker': striker, 'rhino': rhino, 'comet': comet}
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a in DESIGNS] or list(DESIGNS)
    for n in args: DESIGNS[n]()
