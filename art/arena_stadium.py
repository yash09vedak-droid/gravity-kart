# Bumpy Karts indoor stadium props (v1.41.0).  Run: python3 art/arena_stadium.py  -> client/public/models/arena-stadium.glb + art/arena-stadium.blend
# Z is up, the platform top is z = 0 and the arena centre is the origin. Props that go around the room are built "as if placed at +Y": their FRONT looks toward -Y
# (toward the arena centre). The game clones them and rotates them round the ring. Materials are plain colours (baked to vertex colours by the game);
# names starting 'Neon' or 'Lamp' glow (drawn unlit by the game). 'Screen' and 'Arrow' are flat planes whose pictures the game draws as canvas textures.
#   PoolTank        pool wall (r 34 to 36), floor, stone coping and walkway to r 46, cyan wall strip, amber wall lamps. Water is drawn by the game at z = -4
#   PlatformLegs    8 steel legs and braces holding the platform (built for platform radius 13; the game scales x/y for other sizes) with cyan light strips
#   StandSeg        22 m wide tiered stand (6 rows), dark back wall, cyan front strip, yellow railing. Spectators look toward -Y. Base at z = 0
#   LedScreen       dark bezel 19 x 11 m with a 'Screen' plane, cyan tube underneath. Origin at the bottom centre
#   ArrowBoard      6 x 2.4 m dark panel with cyan trim and an 'Arrow' plane. Origin at the bottom centre
#   Pillar          dark steel column (26 m) with a base block, cyan strip, cross plates. Base at z = 0
#   Banner          orange hanging banner with three yellow chevrons (3.2 x 7.8 m). Origin at the top centre
#   FloodBank       six-lamp floodlight panel on a short arm, tilted 25 degrees down. Origin at the mount
#   Plant potted palm.  StarBoard three-star board.  Stage low deck under a screen.  CeilingRing two glowing rings.
#   RoofRing        ring truss (r 55), 16 bays.   RoofSpoke  one radial truss from r 6 to r 55 along +Y.   CeilingNeon  a 14 m cyan tube
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from bbb_common import reset, mat, obj, empty, bm_cyl, bm_box, merge, tris

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
reset()
M = dict(
    steel=mat('Steel', '#2c3540', 0.55, 0.35), steelL=mat('SteelLight', '#566170', 0.5, 0.4), conc=mat('Concrete', '#4a5662', 0.9), stone=mat('Stone', '#7b8794', 0.85), stoneD=mat('StoneDark', '#3c4651', 0.9),
    tile=mat('PoolTile', '#8fd0e8', 0.6), yel=mat('Yellow', '#f5b800', 0.6), blk=mat('Black', '#16181b', 0.8), orange=mat('Orange', '#ff8f1f', 0.7), chev=mat('Chevron', '#ffc928', 0.6),
    cream=mat('Cream', '#e9dfc9', 0.6), gold=mat('Gold', '#e0a93a', 0.4, 0.5), pot=mat('Pot', '#efe9de', 0.6), leaf=mat('Leaf', '#2f9a45', 0.7), leaf2=mat('Leaf2', '#52b94f', 0.7), soil=mat('Soil', '#4a3524', 0.9),
    seat=mat('Seat', '#2c4a7a', 0.8), seat2=mat('SeatAlt', '#a33a2a', 0.8),
    neon=mat('NeonCyan', '#35e8ff', 0.3, emit='#35e8ff'), lamp=mat('Lamp', '#fff1c4', 0.3, emit='#fff1c4'), amber=mat('LampAmber', '#ffb45a', 0.3, emit='#ffb45a'),
    screen=mat('Screen', '#173a9a', 0.3, emit='#173a9a'), arrow=mat('Arrow', '#ffb81c', 0.3, emit='#ffb81c'),
)
roots = []
def root(name): r = empty(name); roots.append(r); return r
def part(r, name, bm, m, smooth=False): return obj(name, bm, m, parent=r, smooth=smooth)
def xf(bm, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1)):
    bmesh.ops.transform(bm, matrix=Matrix.LocRotScale(Vector(loc), Euler(rot), Vector(sc)), verts=bm.verts); return bm
def box(sx, sy, sz, c=(0, 0, 0), rot=(0, 0, 0)): return xf(bm_box(sx, sy, sz), c, rot)
def beam(p0, p1, w=0.2, h=None):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; L = d.length; bm = bm_box(w, L, h or w)
    q = Vector((0, 1, 0)).rotation_difference(d.normalized())
    bmesh.ops.transform(bm, matrix=Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4(), verts=bm.verts); return bm
def annulus(r_in, r_out, z0, z1, seg=48):
    bm = bmesh.new(); ring = lambda r, z: [bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]
    ob, ot, it, ib = ring(r_out, z0), ring(r_out, z1), ring(r_in, z1), ring(r_in, z0)
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((ob[i], ob[j], ot[j], ot[i])); bm.faces.new((ot[i], ot[j], it[j], it[i])); bm.faces.new((it[i], it[j], ib[j], ib[i])); bm.faces.new((ib[i], ib[j], ob[j], ob[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def prism(pts, thick):  # a flat shape in the x-z plane (points (x, z)), thickness along y, centred on y = 0
    bm = bmesh.new(); f = [bm.verts.new((x, -thick / 2, z)) for x, z in pts]; b = [bm.verts.new((x, thick / 2, z)) for x, z in pts]
    bm.faces.new(f[::-1]); bm.faces.new(b)
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((f[i], f[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def plane_xz(w, h, c):  # a flat panel facing -Y with UVs (the game draws its picture)
    bm = bmesh.new(); v = [bm.verts.new((c[0] + sx * w / 2, c[1], c[2] + sz * h / 2)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = bm.faces.new(v[::-1]); lay = bm.loops.layers.uv.new('UV')
    for l, uv in zip(f.loops, ((0, 1), (1, 1), (1, 0), (0, 0))): l[lay].uv = uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.faces[0].normal.y > 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm

# ---------------- PoolTank ----------------
R_POOL, Z_FLOOR = 34.0, -10.0
r = root('PoolTank')
part(r, 'Wall', annulus(R_POOL, 36.0, Z_FLOOR, -1.3), M['conc'])
part(r, 'Floor', bm_cyl(R_POOL + 0.3, R_POOL + 0.3, 0.2, 48, (0, 0, Z_FLOOR - 0.1)), M['tile'])
part(r, 'Coping', annulus(R_POOL - 0.15, 38.4, -1.3, -0.85), M['stone'])
part(r, 'Walkway', annulus(38.4, 46.0, -1.3, -1.0), M['stoneD'])
part(r, 'WallStrip', annulus(R_POOL - 0.02, R_POOL + 0.12, -2.45, -2.25), M['neon'])
lamps = [box(0.9, 0.18, 0.4, ((R_POOL - 0.05) * math.cos(a), (R_POOL - 0.05) * math.sin(a), -3.6), (0, 0, a + math.pi / 2)) for a in [2 * math.pi * k / 16 for k in range(16)]]
part(r, 'WallLamps', merge(*lamps), M['amber'])

# ---------------- PlatformLegs ----------------
r = root('PlatformLegs'); LR, N = 10.5, 8
pt = lambda k, z, rad=LR: (rad * math.cos(2 * math.pi * (k + 0.5) / N), rad * math.sin(2 * math.pi * (k + 0.5) / N), z)
cols, braces, strips, collars = [], [], [], []
for k in range(N):
    x, y, _ = pt(k, 0); a = 2 * math.pi * (k + 0.5) / N
    cols.append(box(0.9, 0.9, 7.8, (x, y, -6.3), (0, 0, a))); collars.append(box(1.5, 1.5, 0.5, (x, y, -2.65), (0, 0, a))); collars.append(box(1.4, 1.4, 0.4, (x, y, Z_FLOOR + 0.2), (0, 0, a)))
    ox, oy, _ = pt(k, 0, LR + 0.47); strips.append(box(0.16, 0.12, 5.2, (ox, oy, -5.8), (0, 0, a + math.pi / 2)))
    n1 = (k + 1) % N; braces.append(beam(pt(k, -6.2), pt(n1, -6.2), 0.3)); braces.append(beam(pt(k, -9.4), pt(n1, -3.2), 0.18)); braces.append(beam(pt(n1, -9.4), pt(k, -3.2), 0.18))
part(r, 'Legs', merge(*cols), M['steel']); part(r, 'Braces', merge(*braces), M['steelL']); part(r, 'Collars', merge(*collars), M['steelL']); part(r, 'LegStrips', merge(*strips), M['neon'])

# ---------------- StandSeg ----------------
r = root('StandSeg'); W = 18.0
steps = [box(W, 1.5, (i + 1) * 1.0, (0, i * 1.5 + 0.75, (i + 1) * 0.5)) for i in range(6)]
part(r, 'Steps', merge(*steps), M['conc'])
part(r, 'Seats', merge(*[box(W - 0.6, 0.55, 0.08, (0, i * 1.5 + 0.5, (i + 1) * 1.0 + 0.04)) for i in range(6)]), M['seat'])
part(r, 'BackWall', merge(box(W, 0.5, 10.5, (0, 9.25, 5.25)), box(0.5, 9.0, 6.4, (-W / 2 + 0.25, 4.5, 3.2)), box(0.5, 9.0, 6.4, (W / 2 - 0.25, 4.5, 3.2))), M['steel'])
part(r, 'FrontWall', box(W, 0.3, 1.25, (0, -0.15, 0.62)), M['steelL'])
part(r, 'FrontStrip', box(W - 0.4, 0.08, 0.1, (0, -0.32, 0.9)), M['neon'])
rail = [box(0.09, 0.09, 1.1, (x, 0.05, 1.8)) for x in [-W / 2 + 0.3 + i * (W - 0.6) / 10 for i in range(11)]]
rail += [box(W - 0.4, 0.08, 0.08, (0, 0.05, 2.3)), box(W - 0.4, 0.08, 0.08, (0, 0.05, 1.75))]
part(r, 'Railing', merge(*rail), M['yel'])

# ---------------- LedScreen ----------------
r = root('LedScreen'); SW, SH = 19.0, 11.0
part(r, 'Bezel', merge(box(SW, 0.9, 0.7, (0, 0, 0.35)), box(SW, 0.9, 0.7, (0, 0, SH - 0.35)), box(0.7, 0.9, SH, (-SW / 2 + 0.35, 0, SH / 2)), box(0.7, 0.9, SH, (SW / 2 - 0.35, 0, SH / 2)), box(SW + 1.2, 0.5, 0.35, (0, 0.25, -0.2))), M['steel'])
part(r, 'Backing', box(SW - 1.2, 0.3, SH - 1.2, (0, 0.38, SH / 2)), M['blk'])
part(r, 'Screen', plane_xz(SW - 1.4, SH - 1.4, (0, -0.42, SH / 2)), M['screen'])
part(r, 'Tube', merge(box(SW + 0.4, 0.14, 0.14, (0, -0.5, -0.55)), box(SW + 0.4, 0.14, 0.14, (0, -0.5, SH + 0.55))), M['neon'])

# ---------------- ArrowBoard ----------------
r = root('ArrowBoard')
part(r, 'Panel', box(6.0, 0.5, 2.4, (0, 0, 1.2)), M['steel'])
part(r, 'Trim', merge(box(6.2, 0.1, 0.1, (0, -0.28, 0.05)), box(6.2, 0.1, 0.1, (0, -0.28, 2.35)), box(0.1, 0.1, 2.3, (-3.05, -0.28, 1.2)), box(0.1, 0.1, 2.3, (3.05, -0.28, 1.2))), M['neon'])
part(r, 'Arrow', plane_xz(5.2, 1.7, (0, -0.27, 1.2)), M['arrow'])

# ---------------- Pillar ----------------
r = root('Pillar'); PH = 26.0
part(r, 'Column', merge(box(1.6, 1.6, PH, (0, 0, PH / 2)), box(2.3, 2.3, 1.4, (0, 0, 0.7)), box(2.0, 2.0, 0.4, (0, 0, 9.0)), box(2.0, 2.0, 0.4, (0, 0, 17.5)), box(2.2, 2.2, 0.8, (0, 0, PH - 0.4))), M['cream'])
part(r, 'Ribs', merge(box(0.35, 1.7, PH - 2, (-0.6, 0, PH / 2)), box(0.35, 1.7, PH - 2, (0.6, 0, PH / 2))), M['gold'])
part(r, 'Strip', merge(box(0.18, 0.1, 6.0, (0, -0.86, 5.5)), box(0.18, 0.1, 6.0, (0, -0.86, 21.0))), M['amber'])

# ---------------- Banner ----------------
r = root('Banner')
part(r, 'Rod', box(3.7, 0.18, 0.18, (0, 0, 0.1)), M['steel'])
part(r, 'Flag', prism([(-1.6, 0.0), (1.6, 0.0), (1.6, -7.0), (0, -7.9), (-1.6, -7.0)], 0.1), M['orange'])
chev = lambda z: prism([(-1.3, z), (0, z + 1.3), (1.3, z), (1.3, z - 0.75), (0, z + 0.55), (-1.3, z - 0.75)], 0.06)
cs = []
for z in (-2.6, -4.1, -5.6):
    b = chev(z); xf(b, (0, -0.07, 0)); cs.append(b)
part(r, 'Chevrons', merge(*cs), M['chev'])

# ---------------- FloodBank ----------------
r = root('FloodBank'); T = math.radians(25)
part(r, 'Housing', xf(merge(box(3.4, 0.5, 2.4, (0, -0.2, 0)), box(0.25, 0.25, 1.4, (0, 0.5, 0.9))), rot=(T, 0, 0)), M['steel'])
ls = [xf(box(0.8, 0.14, 0.8, (cx, -0.5, cz)), rot=(T, 0, 0)) for cx in (-1.1, 0, 1.1) for cz in (-0.6, 0.6)]
part(r, 'Lamps', merge(*ls), M['lamp'])

# ---------------- RoofRing ----------------
r = root('RoofRing'); RR, SEGS, TH = 55.0, 16, 1.8
bot, top, web = [], [], []
for i in range(SEGS):
    a0, a1 = 2 * math.pi * i / SEGS, 2 * math.pi * (i + 1) / SEGS; p0 = (RR * math.cos(a0), RR * math.sin(a0)); p1 = (RR * math.cos(a1), RR * math.sin(a1)); pm = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
    bot.append(beam((*p0, 0), (*p1, 0), 0.32)); top.append(beam((*p0, TH), (*p1, TH), 0.32)); web.append(beam((*p0, 0), (*p0, TH), 0.2)); web.append(beam((*p0, 0), (*pm, TH), 0.16)); web.append(beam((*pm, TH), (*p1, 0), 0.16))
part(r, 'Chords', merge(*(bot + top)), M['steel']); part(r, 'Web', merge(*web), M['steelL'])

# ---------------- RoofSpoke ----------------
r = root('RoofSpoke'); Y0, Y1, BAYS, TH2 = 6.0, 55.0, 10, 1.5
ys = [Y0 + (Y1 - Y0) * i / BAYS for i in range(BAYS + 1)]
ch = [beam((0, Y0, 0), (0, Y1, 0), 0.3), beam((0, Y0, TH2), (0, Y1, TH2), 0.3)]
web = [beam((0, y, 0), (0, y, TH2), 0.18) for y in ys] + [beam((0, ys[i], 0), (0, ys[i + 1], TH2), 0.14) for i in range(BAYS)]
part(r, 'Chords', merge(*ch), M['steel']); part(r, 'Web', merge(*web), M['steelL'])

# ---------------- CeilingNeon ----------------
r = root('CeilingNeon'); part(r, 'Tube', box(14.0, 0.2, 0.2, (0, 0, 0)), M['neon'])


# ---------------- Plant (potted palm for the stage corners; origin at the pot base) ----------------
r = root('Plant')
part(r, 'Pot', merge(bm_cyl(0.75, 0.95, 1.1, 10, (0, 0, 0.55)), bm_cyl(1.0, 1.0, 0.18, 10, (0, 0, 1.15))), M['pot'])
part(r, 'Soil', bm_cyl(0.85, 0.85, 0.06, 10, (0, 0, 1.22)), M['soil'])
fr = []
for i in range(7):
    a = 2 * math.pi * i / 7; L = 2.3 + 0.35 * (i % 2)
    b = beam((0, 0, 1.2), (math.cos(a) * 1.5, math.sin(a) * 1.5, 1.2 + L), 0.16); fr.append(b)
lv = []
for i in range(7):
    a = 2 * math.pi * i / 7; L = 2.3 + 0.35 * (i % 2); tip = (math.cos(a) * 1.5, math.sin(a) * 1.5, 1.2 + L)
    lv.append(xf(bm_cyl(0.0, 0.55, 2.0, 5, (0, 0, 0)), (tip[0] * 1.15, tip[1] * 1.15, tip[2] + 0.2), (math.radians(180 - 55), 0, a + math.pi / 2)))
part(r, 'Stems', merge(*fr), M['leaf'])
part(r, 'Leaves', merge(*lv), M['leaf2'])
part(r, 'Crown', xf(bm_cyl(0.0, 0.9, 1.6, 6, (0, 0, 0)), (0, 0, 3.9)), M['leaf'])

# ---------------- StarBoard (3.4 x 1.2 m dark panel, gold frame; the game paints three stars) ----------------
r = root('StarBoard')
part(r, 'Panel', box(3.4, 0.3, 1.2, (0, 0, 0.6)), M['steel'])
part(r, 'Frame', merge(box(3.5, 0.08, 0.08, (0, -0.2, 0.04)), box(3.5, 0.08, 0.08, (0, -0.2, 1.16)), box(0.08, 0.08, 1.1, (-1.71, -0.2, 0.6)), box(0.08, 0.08, 1.1, (1.71, -0.2, 0.6))), M['amber'])
part(r, 'Stars', plane_xz(3.0, 0.9, (0, -0.2, 0.6)), M['arrow'])

# ---------------- Stage (low stage under each LED screen; origin at the centre of its base) ----------------
r = root('Stage')
part(r, 'Deck', merge(box(24.0, 6.0, 1.2, (0, 0, 0.6)), box(16.0, 1.6, 0.6, (0, -3.6, 0.3))), M['stone'])
part(r, 'Edge', merge(box(24.2, 0.15, 0.14, (0, -3.0, 1.2)), box(16.2, 0.15, 0.14, (0, -4.4, 0.6))), M['amber'])
part(r, 'Plinth', box(24.4, 6.2, 0.3, (0, 0, 0.15)), M['stoneD'])

# ---------------- CeilingRing (glowing gold rings round the middle of the roof) ----------------
r = root('CeilingRing')
part(r, 'Rings', merge(annulus(11.7, 12.3, 0, 0.3, 64), annulus(7.2, 7.6, 0, 0.3, 48)), M['lamp'])

# ---------------- export ----------------
print('triangles:', {rt.name: sum(tris(o) for o in rt.children_recursive) for rt in roots})
bpy.ops.object.select_all(action='DESELECT')
for rt in roots:
    rt.select_set(True)
    for c in rt.children_recursive: c.select_set(True)
path = os.path.join(REPO, 'client/public/models/arena-stadium.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_texcoords=False, export_normals=False, export_materials='EXPORT', export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'arena-stadium.blend'))
print('wrote arena-stadium.glb', os.path.getsize(path) // 1024, 'KB')
