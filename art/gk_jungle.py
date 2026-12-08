# Gravity Karts jungle props (v1.40.0).  Run: python3 art/gk_jungle.py  -> client/public/models/gk-jungle.glb + art/gk-jungle.blend
# Every prop is its own root at the origin, ground at z = 0, facing +Y. The client clones and places them (instanced where repeated).
#   TreeBig_A / TreeBig_B   big broadleaf jungle trees (~12 m), buttress roots, lumpy canopy.  *_Lite = the same silhouette, far fewer triangles
#   Palm_A                  curved palm with a crown of arching fronds (~7 m)
#   TreeThin_A              slim mid-layer tree (~8 m)
#   Fern_A / Fern_B         ground ferns (~1 m), solid arching fronds (double-sided)
#   BroadLeaf_A             big ground leaves on stalks (~1.4 m)
#   Hibiscus_A              red hibiscus flowers on a leafy bush (~1.1 m)
#   Flower_Pink_A           small pink flower cluster (~0.6 m)
#   Vine_A                  hanging vine strip, top at z = 0 hanging down to z = -5
#   RockMoss_A / RockMoss_B mossy boulders (~1.2 m); mesh 'Rock' + 'Moss' cap
#   StartGate               green START gantry over the road (posts at x = +-5.2, beam z 4.2-5.6); 'StartBoard' is the swappable text panel
#   FinishArch              same style with a chequered band and a hanging timing screen; 'FinishBoard' panel
#   Hut                     white marshal hut with a red flat roof and a dark window on the +Y side
#   TyreWall                3 x 3 stack of painted tyres, 3 m long along X
# Materials are plain colours (the game bakes them into vertex colours). Names starting 'Leaf' are double-sided.
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from bbb_common import reset, mat, obj, empty, bm_sphere, bm_cyl, bm_box, bm_lathe, merge, tris, srgb

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
reset()

def dsided(m): m.use_backface_culling = False; return m
M = dict(
    trunk=mat('Trunk', '#6a4a34', 0.9), trunk2=mat('TrunkDark', '#46382c', 0.9), bark=mat('BarkLight', '#7a634d', 0.9),
    leaf1=dsided(mat('LeafDark', '#0f4a28', 0.7)), leaf2=dsided(mat('LeafMid', '#17803a', 0.7)), leaf3=dsided(mat('LeafLight', '#3bb03c', 0.7)), leaf4=dsided(mat('LeafLime', '#9bdc3c', 0.7)),
    fern=dsided(mat('LeafFern', '#1d9a42', 0.7)), fern2=dsided(mat('LeafFern2', '#49b846', 0.7)), palm=dsided(mat('LeafPalm', '#14903f', 0.65)),
    red=mat('FlowerRed', '#d8212c', 0.5), redd=mat('FlowerRedDark', '#8e1119', 0.6), yel=mat('Stamen', '#ffd23a', 0.5), pink=mat('FlowerPink', '#f06aa8', 0.5), pink2=mat('FlowerPinkCentre', '#ffe48a', 0.5),
    vine=dsided(mat('LeafVine', '#1c7a34', 0.7)), rock=mat('Rock', '#8d8a82', 0.95), rock2=mat('RockDark', '#6f6c66', 0.95), moss=mat('Moss', '#3f9a36', 0.9),
    green=mat('GateGreen', '#0f6b45', 0.6), greenD=mat('GateGreenDark', '#0b4f34', 0.6), post=mat('GatePost', '#1d2024', 0.6), steel=mat('Steel', '#9aa2ab', 0.4, 0.6),
    board=mat('Board', '#0f6b45', 0.6), screen=mat('Screen', '#101820', 0.3, emit='#2a6a8a'), chW=mat('CheckWhite', '#f4f4f4', 0.6), chK=mat('CheckBlack', '#16181a', 0.6),
    hutW=mat('HutWall', '#ebe7da', 0.85), hutR=mat('HutRoof', '#b3262a', 0.7), glass=mat('HutGlass', '#223645', 0.2, 0.2), door=mat('HutDoor', '#5a3b22', 0.8),
    tyre=mat('Tyre', '#1b1c1f', 0.85), tyreW=mat('TyreWhite', '#f1f1ee', 0.7), tyreR=mat('TyreRed', '#d8342b', 0.7), lamp=mat('Lamp', '#fff0b8', 0.3, emit='#fff0b8'),
)
roots = []
def root(name): r = empty(name); roots.append(r); return r

# ---------------- little helpers ----------------
def xf(bm, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1)):
    m = Matrix.LocRotScale(Vector(loc), __import__('mathutils').Euler(rot), Vector(sc)); bmesh.ops.transform(bm, matrix=m, verts=bm.verts); return bm

def lumpy(bm, amt, seed):
    rnd = random.Random(seed)
    for v in bm.verts:
        d = v.co.normalized() if v.co.length > 1e-6 else Vector((0, 0, 1)); v.co += d * rnd.uniform(-amt, amt) * v.co.length * 0.5
    return bm

def blob(r, loc, sc=(1, 1, 1), seg=10, ring=7, seed=0, amt=0.18):
    return lumpy(xf(bm_sphere(r, seg, ring), loc, (0, 0, 0), sc), amt, seed)

def ribbon(pts, widths, side, fold=0.0):
    """A leaf strip along pts. `side` is the horizontal direction across the strip (unit Vector). Centre vein raised by fold."""
    bm = bmesh.new(); rows = []
    for p, w in zip(pts, widths):
        p = Vector(p); rows.append((bm.verts.new(p - side * w), bm.verts.new(p + Vector((0, 0, fold * w))), bm.verts.new(p + side * w)))
    for a, b in zip(rows, rows[1:]):
        for k in (0, 1):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def frond(angle, length, w0, rise, droop, n=4, base=(0, 0, 0), fold=0.12):
    d = Vector((math.cos(angle), math.sin(angle), 0)); side = Vector((-d.y, d.x, 0))
    pts, ws = [], []
    for i in range(n + 1):
        t = i / n; pts.append(Vector(base) + d * (length * t) + Vector((0, 0, rise * math.sin(t * math.pi * 0.55) - droop * t * t))); ws.append(w0 * (math.sin(min(1, t * 1.25 + 0.12) * math.pi) ** 0.75) + 0.01)
    return ribbon(pts, ws, side, fold)

def trunk_lathe(h, r0, r1, flare, seg=8):
    prof = [(r0 * flare, 0.0), (r0 * 1.05, 0.35), (r0 * 0.8, 1.1), (r0 * 0.72, h * 0.3), (r1, h * 0.8), (r1 * 0.9, h)]
    return bm_lathe(prof + [(0, h)], seg)

def buttress(bm_list, r, h, count, seed, thick=0.1):
    rnd = random.Random(seed)
    for i in range(count):
        a = i * 2 * math.pi / count + rnd.uniform(-0.3, 0.3); bm = bmesh.new()
        L = r * rnd.uniform(1.8, 2.5); H = h * rnd.uniform(0.7, 1.0)
        v = [bm.verts.new(p) for p in ((r * 0.4, -thick, 0), (L, -thick * 0.4, 0), (r * 0.6, -thick, H), (r * 0.4, thick, 0), (L, thick * 0.4, 0), (r * 0.6, thick, H))]
        bm.faces.new((v[0], v[1], v[2])); bm.faces.new((v[3], v[5], v[4])); bm.faces.new((v[0], v[2], v[5], v[3])); bm.faces.new((v[1], v[4], v[5], v[2])); bm.faces.new((v[0], v[3], v[4], v[1]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm_list.append(xf(bm, (0, 0, 0), (0, 0, a)))

# ---------------- big trees ----------------
def big_tree(name, seed, lite):
    r = root(name); rnd = random.Random(seed); H = rnd.uniform(10, 12.5); r0 = 0.62
    bm = [trunk_lathe(H, r0, 0.38, 1.35, 6 if lite else 8)]
    if not lite: buttress(bm, r0, 3.2, 4, seed)
    obj(name + 'Trunk', merge(*bm), M['trunk'], r)
    lumps = [[], [], []]; n = 4 if lite else 6
    for i in range(n):
        a = i * 2 * math.pi / n + rnd.uniform(-0.4, 0.4); rad = rnd.uniform(1.6, 3.2) if i else 0.2; z = H + rnd.uniform(-1.8, 1.4) + (0.8 if i == 0 else 0)
        s = rnd.uniform(2.6, 3.6) if i else 4.1
        lumps[i % 3].append(blob(s, (math.cos(a) * rad, math.sin(a) * rad, z), (1, 1, 0.72), 7 if lite else 10, 5 if lite else 7, seed * 10 + i))
    for k, mk in enumerate(('leaf1', 'leaf2', 'leaf3')):
        if lumps[k]: obj(f'{name}Crown{k}', merge(*lumps[k]), M[mk], r)
    if not lite:  # a couple of side branches with small leaf clumps, for the layered look
        br = []
        for i in range(2):
            a = rnd.uniform(0, 6.28); br.append(blob(1.5, (math.cos(a) * 3.8, math.sin(a) * 3.8, H * 0.62 + i * 1.2), (1, 1, 0.6), 8, 6, seed + 50 + i))
        obj(name + 'Side', merge(*br), M['leaf4'], r)
    return r
for nm, sd in (('TreeBig_A', 3), ('TreeBig_B', 11)):
    big_tree(nm, sd, False); big_tree(nm + '_Lite', sd, True)

# ---------------- palm ----------------
r = root('Palm_A'); pts = [(0, 0, 0), (0.25, 0, 2.0), (0.55, 0.1, 4.0), (0.6, 0.15, 6.0), (0.4, 0.15, 7.0)]
from bbb_common import bm_tube
obj('PalmTrunk', bm_tube(pts, lambda t: 0.26 - 0.1 * t, 6), M['trunk'], r)
obj('PalmCrown', merge(*[xf(frond(i * 2 * math.pi / 8 + 0.2, 3.4, 0.5, 1.2, 1.6, 4, (0, 0, 0), 0.25), (0.4, 0.15, 7.0)) for i in range(8)]), M['palm'], r)

# ---------------- slim tree ----------------
r = root('TreeThin_A')
obj('ThinTrunk', bm_lathe([(0.3, 0), (0.2, 1.5), (0.14, 6), (0.1, 8.0), (0, 8.0)], 6), M['trunk2'], r)
obj('ThinCrown', merge(blob(1.7, (0, 0, 7.4), (1, 1, 0.9), 8, 6, 5), blob(1.2, (0.9, 0.3, 6.4), (1, 1, 0.8), 8, 6, 6), blob(1.1, (-0.8, -0.4, 6.0), (1, 1, 0.8), 8, 6, 7)), M['leaf2'], r)

# ---------------- ferns and ground plants ----------------
def fern(name, seed, n, L, mk):
    r = root(name); rnd = random.Random(seed)
    obj(name + 'Fronds', merge(*[frond(i * 2 * math.pi / n + rnd.uniform(-0.2, 0.2), L * rnd.uniform(0.8, 1.15), 0.16 * L, 0.5 * L * rnd.uniform(0.7, 1.2), 0.55 * L, 4, (0, 0, 0.05), 0.2) for i in range(n)]), M[mk], r)
fern('Fern_A', 1, 9, 1.0, 'fern'); fern('Fern_B', 2, 7, 1.25, 'fern2')

r = root('BroadLeaf_A'); rnd = random.Random(4); parts = []
for i in range(5):
    a = i * 1.26 + rnd.uniform(-0.2, 0.2); parts.append(frond(a, 1.35 * rnd.uniform(0.85, 1.1), 0.5, 0.9, 0.5, 3, (0, 0, 0.05), 0.15))
obj('BroadLeaves', merge(*parts), M['leaf3'], r)

r = root('Hibiscus_A'); rnd = random.Random(8)
obj('BushLeaves', merge(*[blob(0.45, (rnd.uniform(-0.5, 0.5), rnd.uniform(-0.5, 0.5), 0.35 + rnd.uniform(0, 0.3)), (1, 1, 0.7), 7, 5, i) for i in range(5)]), M['leaf2'], r)
fl = []; ct = []
for i, (x, y, z) in enumerate(((0.3, 0.1, 0.95), (-0.35, 0.25, 0.85), (0.05, -0.4, 1.05))):
    fl.append(xf(bm_cyl(0.3, 0.06, 0.12, 7, (0, 0, 0)), (x, y, z), (0.35 * (i - 1), 0.3, i)))
    ct.append(bm_cyl(0.03, 0.02, 0.3, 4, (x, y, z + 0.14)))
obj('Petals', merge(*fl), M['red'], r); obj('Stamens', merge(*ct), M['yel'], r)

r = root('Flower_Pink_A'); rnd = random.Random(9)
obj('PinkLeaves', merge(*[frond(i * 1.57, 0.4, 0.1, 0.2, 0.2, 2, (0, 0, 0.02)) for i in range(4)]), M['leaf3'], r)
pf = []
for i, (x, y, z) in enumerate(((0, 0, 0.45), (0.25, 0.12, 0.34), (-0.2, 0.2, 0.38))):
    pf.append(xf(bm_cyl(0.16, 0.03, 0.08, 6, (0, 0, 0)), (x, y, z), (0.3 * (i - 1), 0.25, i)))
obj('PinkPetals', merge(*pf), M['pink'], r); obj('PinkCentres', merge(*[xf(bm_cyl(0.05, 0.05, 0.05, 5), (x, y, z + 0.05)) for (x, y, z) in ((0, 0, 0.45), (0.25, 0.12, 0.34), (-0.2, 0.2, 0.38))]), M['pink2'], r)

# ---------------- vine, rocks ----------------
r = root('Vine_A')
obj('VineStem', bm_tube([(0, 0, 0), (0.1, 0.05, -1.6), (-0.08, 0, -3.2), (0.05, -0.04, -4.8)], 0.03, 5), M['trunk2'], r)
obj('VineLeaves', merge(*[xf(frond(i * 2.1 + z, 0.28, 0.1, 0.1, 0.1, 2, (0, 0, z)), (0, 0, 0)) for i, z in enumerate((-0.8, -1.6, -2.2, -3.0, -3.7, -4.4))]), M['vine'], r)

def rock(name, seed, sx, sy, sz):
    r = root(name); rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * sx * rnd.uniform(0.82, 1.15), v.co.y * sy * rnd.uniform(0.82, 1.15), max(v.co.z, -0.35) * sz * rnd.uniform(0.85, 1.1)))
    bmesh.ops.translate(bm, vec=(0, 0, 0.35 * sz), verts=bm.verts)
    obj('Rock', bm, M['rock'] if seed % 2 else M['rock2'], r, smooth=False)
    obj('Moss', xf(bm_sphere(0.8, 8, 4), (0.05 * sx, 0, 0.75 * sz), (0, 0, 0), (sx * 0.95, sy * 0.95, sz * 0.38)), M['moss'], r)
rock('RockMoss_A', 1, 0.8, 0.65, 0.55); rock('RockMoss_B', 2, 0.6, 0.85, 0.7)

# ---------------- gates, hut, tyres ----------------
def gantry(name, board_name, board_mat, finish):
    r = root(name)
    posts = merge(bm_box(0.45, 0.45, 5.8, (-5.3, 0, 2.9)), bm_box(0.45, 0.45, 5.8, (5.3, 0, 2.9)), bm_box(0.9, 0.9, 0.3, (-5.3, 0, 0.15)), bm_box(0.9, 0.9, 0.3, (5.3, 0, 0.15)))
    obj(name + 'Posts', posts, M['post'], r)
    obj(name + 'Beam', bm_box(11.6, 0.55, 1.5, (0, 0, 4.9), 0.04), M['greenD'], r)
    obj(board_name, bm_box(10.6, 0.08, 1.15, (0, 0.31, 4.9)), board_mat, r, smooth=False)
    obj(board_name + 'Back', bm_box(10.6, 0.08, 1.15, (0, -0.31, 4.9)), board_mat, r, smooth=False)
    obj(name + 'Lamps', merge(*[bm_box(0.3, 0.2, 0.12, (x, 0.2, 5.72)) for x in (-3.6, -1.2, 1.2, 3.6)]), M['lamp'], r)
    if finish:
        w = [bm_box(0.55, 0.57, 0.28, (-5.2 + i * 0.55 + 0.27, 0, 4.0 + (0.14 if i % 2 else -0.0))) for i in range(0, 20, 2)]
        k = [bm_box(0.55, 0.57, 0.28, (-5.2 + i * 0.55 + 0.27, 0, 4.0 + (0.14 if i % 2 else -0.0))) for i in range(1, 20, 2)]
        obj('FinishCheckW', merge(*[xf(bm_box(0.55, 0.57, 0.2, (-5.2 + i * 0.55 + 0.27, 0, 4.07 if i % 2 else 4.07 + 0.0))) for i in range(0, 20, 2)]), M['chW'], r)
        obj('FinishCheckK', merge(*[xf(bm_box(0.55, 0.57, 0.2, (-5.2 + i * 0.55 + 0.27, 0, 4.07))) for i in range(1, 20, 2)]), M['chK'], r)
        obj('TimerBoard', bm_box(3.0, 0.2, 0.9, (0, 0.2, 3.35), 0.03), M['screen'], r)
        obj('TimerRods', merge(bm_cyl(0.03, 0.03, 0.4, 5, (-1.2, 0.2, 3.95)), bm_cyl(0.03, 0.03, 0.4, 5, (1.2, 0.2, 3.95))), M['steel'], r)
    return r
gantry('StartGate', 'StartBoard', M['board'], False); gantry('FinishArch', 'FinishBoard', M['board'], True)

r = root('Hut')
obj('HutWalls', bm_box(5.0, 4.0, 3.0, (0, 0, 1.5), 0.03), M['hutW'], r); obj('HutRoof', bm_box(5.6, 4.6, 0.3, (0, 0, 3.15), 0.03), M['hutR'], r)
obj('HutWindow', bm_box(2.2, 0.08, 1.0, (-0.6, 2.02, 1.8)), M['glass'], r, smooth=False); obj('HutDoor', bm_box(0.9, 0.08, 2.0, (1.7, 2.02, 1.0)), M['door'], r, smooth=False)
obj('HutSill', bm_box(2.5, 0.2, 0.1, (-0.6, 2.08, 1.25)), M['hutR'], r, smooth=False)

r = root('TyreWall'); tw = []; tc = []; tr_ = []
for row in range(3):
    for col in range(3):
        x = -1.0 + col * 1.0 + (0.5 if row % 2 else 0) * 0.0; z = 0.27 + row * 0.54
        tw.append(xf(bm_cyl(0.5, 0.5, 0.5, 10, (x, 0, z))))
        (tc if (row + col) % 2 == 0 else tr_).append(xf(bm_cyl(0.505, 0.505, 0.1, 10, (x, 0, z + 0.2))))
obj('Tyres', merge(*tw), M['tyre'], r); obj('TyreBandW', merge(*tc), M['tyreW'], r); obj('TyreBandR', merge(*tr_), M['tyreR'], r)

# ---------------- export ----------------
print('triangles:', {rt.name: sum(tris(o) for o in rt.children_recursive) for rt in roots})
bpy.ops.object.select_all(action='DESELECT')
for rt in roots:
    rt.select_set(True)
    for c in rt.children_recursive: c.select_set(True)
path = os.path.join(REPO, 'client/public/models/gk-jungle.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_texcoords=False, export_normals=True, export_materials='EXPORT', export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'gk-jungle.blend'))
print('wrote gk-jungle.glb', os.path.getsize(path) // 1024, 'KB')
