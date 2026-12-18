# Gravity Karts intro video renderer: cairo frames piped to ffmpeg, one mp4 per scene, synced to timing.json (Kokoro voice).
# usage: python3 render.py <lesson> [--still scene:t ...]   lessons: basics, drag, corners, slipstream (timing-<lesson>.json from voice.py)
import json, math, subprocess, sys, os
import cairocffi as C
from PIL import Image

W, H, FPS = 1280, 720, 30
OS = 1.5; OW, OH = int(W * OS), int(H * OS)   # v1.67.3: drawn in 1280x720 units, output 1920x1080 (sharper on laptop screens)
HERE = os.path.dirname(os.path.abspath(__file__))
LESSON = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else 'basics'
T = json.load(open(f'{HERE}/timing-{LESSON}.json'))['scenes']
LIME, YEL, DG1, DG2, WHITE, RED, AQUA, ORG = (0.55, 1, 0.3), (1, 0.84, 0.16), (0.07, 0.32, 0.18), (0.03, 0.17, 0.1), (1, 1, 1), (0.92, 0.22, 0.2), (0.3, 0.85, 0.95), (1, 0.48, 0.1)
KART_ME, KART_BOT, MASCOT = (1, 0.5, 0.1), (0.25, 0.55, 1), (1, 0.82, 0.2)

def clamp(x, a=0, b=1): return max(a, min(b, x))
def ease(x): x = clamp(x); return x * x * (3 - 2 * x)
def pop(t, t0, d=0.35):  # 0..1 with a little overshoot
    x = clamp((t - t0) / d)
    return 0.001 if x <= 0 else 1 + 0.12 * math.sin(x * math.pi) * (1 - x) if x < 1 else 1
def rgba(c, col, a=1): c.set_source_rgba(*col, a)

def png(path, crop=None):
    im = Image.open(path).convert('RGB')
    if crop: im = im.crop(crop)
    im = im.resize((int(W * 1.12 * OS), int(H * 1.12 * OS)), Image.LANCZOS); p = path + '.png'; im.save(p); return C.ImageSurface.create_from_png(p)
STILL = {'menu': png(f'{HERE}/still-menu2.png'), 'grid': png(f'{HERE}/still-grid2.png', (360, 190, 2200, 1224))}  # v1.67.3: game captured at 2x on High (was 1x, half-res, enlarged)

def rrect(c, x, y, w, h, r):
    c.new_sub_path(); c.arc(x + w - r, y + r, r, -math.pi / 2, 0); c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi); c.arc(x + r, y + r, r, math.pi, 1.5 * math.pi); c.close_path()

def font(c, kind, size):
    if kind == 'title': c.select_font_face('Rubik Light Black', C.FONT_SLANT_ITALIC, C.FONT_WEIGHT_NORMAL)
    elif kind == 'bold': c.select_font_face('Barlow', C.FONT_SLANT_NORMAL, C.FONT_WEIGHT_BOLD)
    else: c.select_font_face('Barlow SemiBold', C.FONT_SLANT_NORMAL, C.FONT_WEIGHT_NORMAL)
    c.set_font_size(size)

def text(c, s, x, y, size, kind='bold', col=WHITE, align='c', a=1, outline=0, ocol=(0.02, 0.15, 0.08)):
    font(c, kind, size); e = c.text_extents(s); w = e[4]
    x0 = x - w / 2 if align == 'c' else x - w if align == 'r' else x
    c.move_to(x0, y); c.text_path(s)
    if outline: rgba(c, ocol, a); c.set_line_width(outline); c.set_line_join(C.LINE_JOIN_ROUND); c.stroke_preserve()
    rgba(c, col, a); c.fill(); return w

def chip(c, s, x, y, size=26, bg=DG1, fg=WHITE, a=1, border=LIME, align='c', kind='title'):
    font(c, kind, size); w = c.text_extents(s)[4] + size * 1.2; h = size * 1.6
    x0 = x - w / 2 if align == 'c' else x
    c.save(); c.translate(x0 + w / 2, y); c.transform(C.Matrix(1, 0, -0.2, 1, 0, 0)); rrect(c, -w / 2, -h / 2, w, h, 10)
    rgba(c, bg, 0.95 * a); c.fill_preserve(); rgba(c, border, a); c.set_line_width(3); c.stroke(); c.restore()
    text(c, s, x0 + w / 2, y + size * 0.36, size, kind, fg, a=a); return w

def arrow(c, x1, y1, x2, y2, col, w=8, a=1, head=22):
    ang = math.atan2(y2 - y1, x2 - x1); L = math.hypot(x2 - x1, y2 - y1)
    if L < 2: return
    c.save(); c.translate(x1, y1); c.rotate(ang); hl = min(head, L * 0.6)
    c.move_to(0, -w / 2); c.line_to(L - hl, -w / 2); c.line_to(L - hl, -w / 2 - hl * 0.45); c.line_to(L, 0); c.line_to(L - hl, w / 2 + hl * 0.45); c.line_to(L - hl, w / 2); c.line_to(0, w / 2); c.close_path()
    rgba(c, (0, 0, 0), 0.35 * a); c.set_line_width(4); c.stroke_preserve(); rgba(c, col, a); c.fill(); c.restore()

def bg(c, top=(0.08, 0.36, 0.2), bot=(0.02, 0.14, 0.08)):
    g = C.RadialGradient(W / 2, H * 0.35, 80, W / 2, H * 0.5, W * 0.8); g.add_color_stop_rgb(0, *top); g.add_color_stop_rgb(1, *bot); c.set_source(g); c.paint()
    rgba(c, WHITE, 0.035)
    for i in range(-10, 40):  # faint diagonal stripes
        c.move_to(i * 60, 0); c.line_to(i * 60 - 300, H); c.line_to(i * 60 - 280, H); c.line_to(i * 60 + 20, 0); c.close_path(); c.fill() if i % 2 else c.new_path()

def photo(c, name, t, dur, zoom=(1.0, 1.08), dark=0.35):
    s = STILL[name]; z = zoom[0] + (zoom[1] - zoom[0]) * ease(t / dur); c.save()
    sc = z / (1.12 * OS); c.translate(W / 2, H / 2); c.scale(sc, sc); c.translate(-s.get_width() / 2, -s.get_height() / 2); c.set_source_surface(s, 0, 0); c.paint(); c.restore()
    g = C.LinearGradient(0, 0, 0, H); g.add_color_stop_rgba(0, 0, 0, 0, dark * 0.4); g.add_color_stop_rgba(0.55, 0, 0, 0, dark * 0.3); g.add_color_stop_rgba(1, 0, 0, 0, dark + 0.35); c.set_source(g); c.paint()

def keycap(c, label, x, y, w=96, h=90, a=1, lit=0, crossed=0):
    c.save(); c.translate(x, y); rrect(c, -w / 2, -h / 2 + 8, w, h, 16); rgba(c, (0.02, 0.1, 0.05), a); c.fill()
    rrect(c, -w / 2, -h / 2, w, h, 16); rgba(c, YEL if lit else (0.93, 0.95, 0.93), a); c.fill_preserve(); rgba(c, LIME, a * (0.4 + 0.6 * lit)); c.set_line_width(4); c.stroke(); c.restore()
    text(c, label, x, y + (16 if len(label) < 3 else 11), 46 if len(label) < 3 else 30, 'title', (0.06, 0.1, 0.06), a=a)
    if crossed:
        k = clamp(crossed); c.set_line_width(10); c.set_line_cap(C.LINE_CAP_ROUND); rgba(c, RED, a)
        c.move_to(x - w * 0.6, y - h * 0.6); c.line_to(x - w * 0.6 + w * 1.2 * k, y - h * 0.6 + h * 1.2 * k); c.stroke()

# ---------- karts ----------
def kart_side(c, x, y, s, col, tuck=0.0, wheel_rot=0, cog=0, a=1):
    """Side view facing right. x,y = ground point under the kart's middle; s = pixels per metre."""
    c.save(); c.translate(x, y); c.scale(s, s); c.set_line_join(C.LINE_JOIN_ROUND)
    def P(px, py): return px, -py
    # rider (behind the body): hip, shoulder, head move between upright and tucked
    hip = (-0.3, 0.55); sh = (-0.34 + 0.5 * tuck, 1.18 - 0.4 * tuck); hd = (-0.32 + 0.66 * tuck, 1.42 - 0.56 * tuck)
    c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_width(0.34); rgba(c, MASCOT, a); c.move_to(*P(*hip)); c.line_to(*P(*sh)); c.stroke()
    c.set_line_width(0.11); rgba(c, (0.9, 0.7, 0.15), a); c.move_to(*P(*sh)); c.line_to(*P(0.32, 0.86)); c.stroke()   # arm to the bar
    c.arc(*P(*hd), 0.21, 0, 7); rgba(c, MASCOT, a); c.fill(); c.arc(*P(hd[0] + 0.02, hd[1] + 0.05), 0.215, math.pi, 2 * math.pi); rgba(c, (0.2, 0.55, 0.95), a); c.fill()  # helmet
    c.arc(*P(hd[0] + 0.12, hd[1] - 0.02), 0.045, 0, 7); rgba(c, (0.05, 0.05, 0.08), a); c.fill()
    # body
    c.move_to(*P(-1.0, 0.28)); c.line_to(*P(0.75, 0.28)); c.curve_to(*P(1.08, 0.28), *P(1.08, 0.62), *P(0.75, 0.62)); c.line_to(*P(0.2, 0.62)); c.line_to(*P(0.05, 0.5)); c.line_to(*P(-0.55, 0.5))
    c.line_to(*P(-0.62, 1.0)); c.line_to(*P(-0.82, 1.0)); c.line_to(*P(-0.86, 0.5)); c.line_to(*P(-1.0, 0.5)); c.close_path()
    rgba(c, col, a); c.fill_preserve(); rgba(c, (0, 0, 0), 0.35 * a); c.set_line_width(0.04); c.stroke()
    c.set_line_width(0.05); rgba(c, (0.15, 0.15, 0.18), a); c.move_to(*P(0.32, 0.86)); c.line_to(*P(0.3, 0.6)); c.stroke()
    for wx in (-0.62, 0.62):
        c.arc(*P(wx, 0.22), 0.22, 0, 7); rgba(c, (0.08, 0.08, 0.1), a); c.fill(); c.arc(*P(wx, 0.22), 0.1, 0, 7); rgba(c, (0.8, 0.82, 0.86), a); c.fill()
        c.set_line_width(0.035); rgba(c, (0.3, 0.3, 0.35), a); ang = wheel_rot
        for k in range(3): c.move_to(*P(wx, 0.22)); c.line_to(*P(wx + 0.1 * math.cos(ang + k * 2.1), 0.22 + 0.1 * math.sin(ang + k * 2.1))); c.stroke()
    if cog:
        gx, gy = -0.25 + 0.3 * tuck, 0.82 - 0.3 * tuck; c.arc(*P(gx, gy), 0.11, 0, 7); rgba(c, WHITE, a * cog); c.fill()
        c.arc(*P(gx, gy), 0.11, 0, 7); rgba(c, (0.05, 0.05, 0.05), a * cog); c.set_line_width(0.03); c.stroke()
        c.move_to(*P(gx, gy)); c.arc(*P(gx, gy), 0.11, 0, math.pi / 2); c.close_path(); c.fill(); c.move_to(*P(gx, gy)); c.arc(*P(gx, gy), 0.11, math.pi, 1.5 * math.pi); c.close_path(); c.fill()
    c.restore()

def kart_top(c, x, y, s, col, ang=0, a=1):
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s)
    for wx, wy in ((0.62, -0.58), (0.62, 0.58), (-0.64, -0.58), (-0.64, 0.58)): rrect(c, wx - 0.21, wy - 0.12, 0.42, 0.24, 0.06); rgba(c, (0.06, 0.06, 0.08), a); c.fill()
    rrect(c, -1.0, -0.46, 2.05, 0.92, 0.3); rgba(c, col, a); c.fill_preserve(); rgba(c, (0, 0, 0), 0.35 * a); c.set_line_width(0.05); c.stroke()
    c.arc(-0.3, 0, 0.27, 0, 7); rgba(c, MASCOT, a); c.fill(); c.arc(-0.3, 0, 0.17, 0, 7); rgba(c, (0.2, 0.55, 0.95), a); c.fill()
    c.restore()

def kart_rear(c, x, y, s, col, tuck=0.0, tip=0.0, cog=1, a=1, side=1):
    """Rear view. Tips about the outer wheel (side +1 = right) by `tip` radians."""
    c.save(); c.translate(x + side * 0.72 * s, y); c.rotate(side * tip); c.translate(-side * 0.72 * s, 0); c.scale(s, s)
    def R(x0, y0, w, h, col2, r=0.06): rrect(c, x0, -y0 - h, w, h, r); rgba(c, col2, a); c.fill()
    for wx in (-0.72, 0.5): R(wx, 0, 0.22, 0.44, (0.07, 0.07, 0.09), 0.08)
    th = 0.8 * (1 - tuck) + 0.32 * tuck; R(-0.22, 0.5, 0.44, th, MASCOT, 0.18)
    hy = 0.5 + th + 0.2; c.arc(0, -hy, 0.22, 0, 7); rgba(c, MASCOT, a); c.fill(); c.arc(0, -hy - 0.03, 0.225, math.pi, 2 * math.pi); rgba(c, (0.2, 0.55, 0.95), a); c.fill()
    R(-0.6, 0.2, 1.2, 0.36, col, 0.14)
    if cog:
        gy = 0.5 + th * 0.55; c.arc(0, -gy, 0.11, 0, 7); rgba(c, WHITE, a * cog); c.fill(); rgba(c, (0.05, 0.05, 0.05), a * cog)
        c.move_to(0, -gy); c.arc(0, -gy, 0.11, 0, math.pi / 2); c.close_path(); c.fill(); c.move_to(0, -gy); c.arc(0, -gy, 0.11, math.pi, 1.5 * math.pi); c.close_path(); c.fill()
        c.arc(0, -gy, 0.11, 0, 7); c.set_line_width(0.03); c.stroke()
    c.restore()

def wind(c, t, x0, x1, ys, speed=600, col=AQUA, a=0.8, length=70, block=None):
    """Streak lines moving left. block = (bx, by, br): lines bend around a circle-ish obstacle and leave a calm pocket behind it."""
    c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_width(4)
    span = x1 - x0
    for i, y in enumerate(ys):
        for k in range(3):
            xx = x1 - ((t * speed + i * 97 + k * span / 3) % span)
            yy = y
            if block:
                bx, by, br, wake = block
                dx = xx - bx
                if -wake < dx < br * 1.5 and abs(y - by) < br * 1.6:
                    if dx < -br * 0.5: continue  # calm pocket behind the obstacle
                    push = (br * 1.7 - abs(y - by)) * math.exp(-max(0, dx) / (br * 1.2)) * (1 if y >= by else -1); yy = y + push * 0.9
            g = C.LinearGradient(xx, 0, xx + length, 0); g.add_color_stop_rgba(0, *col, a); g.add_color_stop_rgba(1, *col, 0); c.set_source(g)
            c.move_to(xx, yy); c.line_to(xx + length, yy); c.stroke()

def meter(c, x, y, w, label, val, col, a=1, txt=None):
    text(c, label, x, y - 12, 24, 'bold', WHITE, 'l', a=a)
    rrect(c, x, y, w, 26, 13); rgba(c, (0, 0, 0), 0.45 * a); c.fill()
    if val > 0.001: rrect(c, x, y, max(26, w * clamp(val, 0, 1)), 26, 13); rgba(c, col, a); c.fill()
    if txt: text(c, txt, x + w + 14, y + 22, 26, 'title', col, 'l', a=a)

def panel(c, x, y, w, h, a=1):
    rrect(c, x, y, w, h, 22); rgba(c, DG2, 0.82 * a); c.fill_preserve(); rgba(c, LIME, 0.85 * a); c.set_line_width(3); c.stroke()

def header(c, n, s, t):
    k = ease(t / 0.4); chip(c, s, 40, 52, 28, a=k, align='l')  # v1.65.2: no numbers, each lesson stands alone

def captions(c, sc, t_abs):
    """Caption strip under the picture: the line being spoken, up to two rows, shrinking the font if needed."""
    cur = None
    for l in sc['lines']:
        if l['start'] - 0.15 <= t_abs: cur = l
    if not cur: return
    a = ease((t_abs - cur['start'] + 0.15) / 0.2); top, bot = BAND, H - 10
    for size in (30, 27, 24, 22):
        font(c, 'cap', size); words = cur['text'].split(); lines, ln = [], ''
        for wd in words:
            trial = (ln + ' ' + wd).strip()
            if c.text_extents(trial)[4] > W - 90 and ln: lines.append(ln); ln = wd
            else: ln = trial
        lines.append(ln)
        if len(lines) <= 2: break
    lh = size * 1.25; y = (top + bot) / 2 - lh * len(lines) / 2 + size * 0.95
    for i, l in enumerate(lines): text(c, l, W / 2, y + lh * i, size, 'cap', WHITE, a=a, outline=5, ocol=(0, 0, 0))

def progress(c, t_abs, total):
    rgba(c, WHITE, 0.12); c.rectangle(0, H - 5, W, 5); c.fill(); rgba(c, YEL, 0.9); c.rectangle(0, H - 5, W * t_abs / total, 5); c.fill()

# ---------- scenes: f(c, t, L, D) with t = seconds into the scene, L = start of each voice line (scene time), D = scene length ----------
def s_title(c, t, L, D):
    photo(c, 'menu', t, D, (1.0, 1.1), 0.45)
    k = pop(t, 0.2); c.save(); c.translate(W / 2, 200); c.scale(k, k)
    text(c, 'CHAOS CLUB PRESENTS', 0, -70, 30, 'title', YEL, outline=8) if k else None
    text(c, 'GRAVITY KARTS', 0, 30, 96, 'title', WHITE, outline=14); c.restore()
    if t > L[1]:
        k = pop(t, L[1]); c.save(); c.translate(W / 2, 320); c.rotate(-0.06); c.scale(k, k); chip(c, 'NO ENGINE', 0, 0, 44, bg=RED, border=WHITE); c.restore()
    if t > L[2]:
        k = pop(t, L[2]); c.save(); c.translate(W / 2, 410); c.scale(k, k); text(c, 'JUST GRAVITY + YOUR FRIENDS', 0, 0, 46, 'title', YEL, outline=10); c.restore()

def s_gravity(c, t, L, D):
    bg(c); header(c, '1', 'GRAVITY IS YOUR ENGINE', t)
    steep = 0.22 + 0.2 * ease((t - L[2]) / 1.2)  # slope angle (rad) grows on "steeper"
    x0, y0 = 60, 300; Lr = 1000; x1, y1 = x0 + Lr * math.cos(steep), y0 + Lr * math.sin(steep)
    c.move_to(x0, y0); c.line_to(x1, y1); c.line_to(x1, H); c.line_to(x0, H); c.close_path(); rgba(c, (0.13, 0.48, 0.25)); c.fill()
    c.move_to(x0, y0); c.line_to(x1, y1); c.set_line_width(26); rgba(c, (0.62, 0.62, 0.6)); c.stroke()
    c.move_to(x0, y0 - 14); c.line_to(x1, y1 - 14); c.set_line_width(5); rgba(c, YEL); c.set_dash([24, 18], (-t * 200) % 42); c.stroke(); c.set_dash([])
    # kart rolls down, faster on the steeper slope; loops
    acc = 9.81 * math.sin(steep) * 22; cyc = 3.2; tt = t % cyc; d = 60 + 0.5 * acc * tt * tt
    d = min(d, Lr - 80); kx, ky = x0 + d * math.cos(steep), y0 + d * math.sin(steep) - 13
    c.save(); c.translate(kx, ky); c.rotate(steep); kart_side(c, 0, 0, 62, KART_ME, 0, wheel_rot=-d / 14); c.restore()
    a = ease((t - 0.6) / 0.5)
    arrow(c, kx, ky - 60, kx, ky + 90, YEL, 10, a); text(c, 'GRAVITY', kx + 18, ky + 80, 30, 'title', YEL, 'l', a=a, outline=6)
    a2 = ease((t - L[1]) / 0.5); dx, dy = math.cos(steep) * 150, math.sin(steep) * 150
    arrow(c, kx + 20, ky - 95, kx + 20 + dx, ky - 95 + dy, LIME, 10, a2)
    c.save(); c.translate(kx + 40 + dx * 0.5, ky - 125 + dy * 0.5); c.rotate(steep); text(c, 'PULLS YOU DOWNHILL', 0, 0, 26, 'title', LIME, a=a2, outline=6); c.restore()
    if t > L[1]:  # ball analogy inset
        a3 = ease((t - L[1] - 0.4) / 0.5); panel(c, 900, 110, 330, 170, a3); text(c, 'like a ball on a hill', 1065, 145, 24, 'bold', WHITE, a=a3)
        c.move_to(930, 175); c.line_to(1200, 255); c.set_line_width(6); rgba(c, (0.7, 0.7, 0.7), a3); c.stroke()
        bt = ((t - L[1]) % 2.2) / 2.2; bx = 940 + 240 * bt * bt; by = 175 + 80 * (bx - 930) / 270 - 18
        c.arc(bx, by, 16, 0, 7); rgba(c, RED, a3); c.fill()
    if t > L[2]:
        a4 = ease((t - L[2]) / 0.4); chip(c, 'STEEPER = FASTER', 640, 150, 34, bg=YEL, fg=(0.1, 0.08, 0), border=WHITE, a=a4)
    if t > L[3]:
        a5 = pop(t, L[3]); keycap(c, 'W', 1060, 420, a=a5, crossed=(t - L[3] - 0.5) / 0.4); text(c, 'no accelerator', 1060, 510, 28, 'bold', WHITE, a=a5)

def s_keys(c, t, L, D):
    bg(c); header(c, '2', 'THREE CONTROLS', t)
    kw = 0.6
    a = pop(t, L[1]); keycap(c, 'A', 230, 330, a=a, lit=1); keycap(c, 'D', 345, 330, a=a, lit=1); text(c, 'STEER', 288, 430, 40, 'title', WHITE, a=a, outline=8)
    a = pop(t, L[2]); keycap(c, 'S', 600, 330, a=a, lit=1); text(c, 'BRAKE', 600, 430, 40, 'title', WHITE, a=a, outline=8)
    a = pop(t, L[3]); keycap(c, 'SHIFT', 920, 330, w=200, a=a, lit=1); text(c, 'TUCK', 920, 430, 40, 'title', WHITE, a=a, outline=8)
    a = ease((t - 0.2) / 0.5) * 0.7 * (1 - ease((t - L[4]) / 0.3) if len(L) > 4 else 1); keycap(c, 'W', 600, 175, w=70, h=66, a=a, crossed=1)
    if len(L) > 4 and t > L[4]:
        k = pop(t, L[4] + 1.0); c.save(); c.translate(640, 190); c.rotate(-0.04); c.scale(k, k); text(c, 'NOW GO RACE!', 0, 0, 72, 'title', YEL, outline=12); c.restore()
        chip(c, 'MORE LESSONS:  AIR DRAG  ·  CORNERS  ·  SLIPSTREAM', 640, 540, 24, a=ease((t - L[4] - 2.2) / 0.4)); text(c, 'no engine, no throttle', 680, 185, 24, 'bold', (0.85, 0.85, 0.85), 'l', a=a)

def s_drag(c, t, L, D):
    bg(c); header(c, '3', 'AIR DRAG', t)
    gy = 420; c.rectangle(0, gy, W, 160); rgba(c, (0.55, 0.55, 0.53)); c.fill()
    rgba(c, YEL); c.set_line_width(6); c.set_dash([40, 30], (t * 500) % 70); c.move_to(0, gy + 60); c.line_to(W, gy + 60); c.stroke(); c.set_dash([])
    kx = 420; kart_side(c, kx, gy, 120, KART_ME, 0, wheel_rot=-t * 12, a=1)
    wind(c, t, kx - 200, W + 60, [gy - 170 + i * 26 for i in range(7)], 900, AQUA, 0.85, 80, block=(kx + 40, gy - 90, 80, 330))
    a = ease((t - 0.5) / 0.5); arrow(c, kx - 40, gy - 200, kx - 230, gy - 200, RED, 14, a); text(c, 'AIR DRAG', kx - 140, gy - 225, 36, 'title', RED, a=a, outline=8)
    if t > L[1] and t < L[2] + 0.2:  # hand out of the window
        a1 = ease((t - L[1]) / 0.4) * (1 - ease((t - L[2]) / 0.2)); panel(c, 830, 110, 400, 220, a1)
        text(c, 'hand out of a car window', 1030, 148, 26, 'bold', WHITE, a=a1)
        rrect(c, 860, 175, 160, 120, 14); rgba(c, (0.25, 0.6, 0.95), a1); c.fill(); rrect(c, 880, 190, 120, 55, 8); rgba(c, (0.75, 0.9, 1), a1); c.fill()
        wob = math.sin(t * 9) * 4; c.save(); c.translate(1000, 222); c.rotate(-0.25 + wob * 0.01)
        rrect(c, 0, -12, 90, 26, 12); rgba(c, (0.95, 0.75, 0.55), a1); c.fill(); rrect(c, 80, -20, 50, 40, 16); c.fill(); c.restore()
        wind(c, t, 1100, 1225, [200, 222, 244], 500, AQUA, a1 * 0.9, 40)
        arrow(c, 1150, 275, 1060, 275, RED, 8, a1, 16)
    if t > L[2]:  # 2x speed = 4x push
        a2 = ease((t - L[2]) / 0.5) * (1 - ease((t - L[3] - 0.2) / 0.3)); panel(c, 790, 100, 450, 250, a2)
        text(c, 'SPEED', 870, 140, 26, 'title', WHITE, a=a2); text(c, 'AIR PUSH', 1110, 140, 26, 'title', WHITE, a=a2)
        k = ease((t - L[2] - 0.6) / 1.2)
        for i, (lab, sp, pu) in enumerate((('1x', 1, 1), ('2x', 1 + k, 1 + 3 * k))):
            yy = 190 + i * 70; meter(c, 815, yy, 105, '', sp / 2, LIME, a2); meter(c, 1010, yy, 150, '', pu / 4, RED, a2)
            text(c, f'{sp:.1f}x', 930, yy + 22, 24, 'title', LIME, 'l', a=a2); text(c, f'{pu:.1f}x', 1170, yy + 22, 24, 'title', RED, 'l', a=a2)
    if t > L[3]:  # big sail
        a3 = ease((t - L[3]) / 0.5); c.save(); c.translate(kx, gy); c.scale(120, 120)
        c.move_to(-0.6, -0.55); c.line_to(-0.62, -1.72); c.line_to(0.0, -1.72); c.line_to(0.1, -0.6); c.close_path(); rgba(c, RED, 0.35 * a3); c.fill_preserve(); c.set_line_width(0.04); rgba(c, RED, a3); c.stroke(); c.restore()
        chip(c, 'UPRIGHT = A BIG SAIL', kx + 380, 300, 32, bg=RED, border=WHITE, a=a3)

def s_tuck(c, t, L, D):
    bg(c); header(c, '4', 'TUCK  (HOLD SHIFT)', t)
    tk = ease((t - L[0] - 0.2) / 0.6)
    for side, (x, lab, tuckv) in enumerate(((330, 'UPRIGHT', 0), (950, 'TUCKED', tk))):
        panel(c, x - 280, 100, 560, 440); text(c, lab, x, 145, 38, 'title', YEL if side else WHITE, outline=6)
        gy = 345; c.rectangle(x - 270, gy, 540, 10); rgba(c, (0.6, 0.6, 0.58)); c.fill()
        kart_side(c, x - 30, gy, 95, KART_ME if side else KART_BOT, tuckv, wheel_rot=-t * 10)
        hit = 1 - 0.35 * tuckv
        wind(c, t + side * 0.3, x - 120, x + 260, [gy - 150 + i * 24 for i in range(int(4 + 2 * hit))], 700, AQUA, 0.8, 50, block=(x, gy - 70, 70 * hit, 160))
        a = ease((t - L[1] - 0.6) / 0.5); meter(c, x - 230, 405, 300, 'AIR DRAG', hit, RED, a, f'{round(hit * 100)}%')
        a2 = ease((t - L[4]) / 0.5)
        if a2 > 0:
            st = 1 - 0.4 * tuckv; meter(c, x - 230, 480, 300, 'STEERING', st, LIME, a2, f'{round(st * 100)}%')
    if t > L[0]: keycap(c, 'SHIFT', 950, 70, w=150, h=56, a=pop(t, L[0]) * 0.95, lit=1)
    if t > L[5]:
        a = pop(t, L[5]); chip(c, 'STRAIGHTS: TUCK', 400, 578, 30, bg=YEL, fg=(0.1, 0.08, 0), border=WHITE, a=a); chip(c, 'CORNERS: SIT UP', 880, 578, 30, bg=DG1, a=a)

def s_tip(c, t, L, D):
    bg(c); header(c, '5', 'CORNERS AND TIPPING', t)
    if t < L[3]:  # top-down corner + outward push, then bus analogy
        cx, cy, R = 520, 600, 300
        c.arc(cx, cy, R, math.pi, 2 * math.pi); c.set_line_width(110); rgba(c, (0.6, 0.6, 0.58)); c.stroke()
        c.arc(cx, cy, R, math.pi, 2 * math.pi); c.set_line_width(5); rgba(c, YEL); c.set_dash([30, 24]); c.stroke(); c.set_dash([])
        ph = math.pi + ((t * 0.55) % 1) * math.pi; kx, ky = cx + R * math.cos(ph), cy + R * math.sin(ph)
        kart_top(c, kx, ky, 40, KART_ME, ph + math.pi / 2)
        a = ease((t - 0.8) / 0.5); arrow(c, kx, ky, kx + 150 * math.cos(ph), ky + 150 * math.sin(ph), RED, 10, a); text(c, 'THROWN OUTWARD', kx + 175 * math.cos(ph), max(130, ky + 175 * math.sin(ph)), 24, 'title', RED, a=a, outline=6)
        arrow(c, kx, ky, kx + 110 * math.cos(ph + math.pi / 2), ky + 110 * math.sin(ph + math.pi / 2), LIME, 8, a * 0.8)
        if t > L[1]:
            a2 = ease((t - L[1] - 0.3) / 0.5); panel(c, 900, 120, 340, 260, a2); text(c, 'like a bus turning hard', 1070, 160, 24, 'bold', WHITE, a=a2)
            lean = 0.35 * (0.5 + 0.5 * math.sin(t * 3))
            rrect(c, 930, 190, 280, 130, 18); rgba(c, YEL, a2); c.fill()
            for i in range(4): rrect(c, 945 + i * 66, 205, 52, 45, 6); rgba(c, (0.75, 0.9, 1), a2); c.fill()
            for wx in (975, 1160): c.arc(wx, 322, 22, 0, 7); rgba(c, (0.1, 0.1, 0.1), a2); c.fill()
            c.save(); c.translate(1070, 305); c.rotate(lean); c.set_line_width(8); c.set_line_cap(C.LINE_CAP_ROUND); rgba(c, (0.15, 0.2, 0.5), a2)
            c.move_to(0, 0); c.line_to(0, -45); c.stroke(); c.arc(0, -58, 12, 0, 7); c.fill(); c.restore()
        if t > L[2]: chip(c, 'CENTRIFUGAL FORCE', 640, 140, 32, bg=RED, border=WHITE, a=pop(t, L[2]))
    else:  # rear views: tall upright tips, low tucked stays
        fade = ease((t - L[3]) / 0.4)
        for side, (x, lab) in enumerate(((330, 'UPRIGHT: WEIGHT HIGH'), (950, 'TUCKED: WEIGHT LOW'))):
            if side and t < L[5]: continue
            a = fade if not side else ease((t - L[5]) / 0.4)
            panel(c, x - 280, 105, 560, 470, a); text(c, lab, x, 150, 32, 'title', YEL if side else WHITE, a=a, outline=6)
            gy = 470; c.rectangle(x - 270, gy, 540, 12); rgba(c, (0.6, 0.6, 0.58), a); c.fill()
            if side: tip = 0.05 * abs(math.sin(t * 4)) * (1 - ease((t - L[5] - 2) / 1))
            else: tip = 0.04 * abs(math.sin(t * 5)) if t < L[4] else min(1.45, 0.05 + 2.2 * (t - L[4]) ** 2)
            kart_rear(c, x - 20, gy, 150, KART_BOT if not side else KART_ME, tuck=side, tip=tip, a=a)
            arrow(c, x - 160, gy - 230 + side * 90, x + 60, gy - 230 + side * 90, RED, 10, a * (0.5 + 0.5 * math.sin(t * 6) ** 2))
            # books analogy
            bx = x + 170 if side else x - 190
            if side:
                for i in range(2): rrect(c, bx - 60 + i * 0, gy - 26 - i * 24, 120, 22, 4); rgba(c, (0.85, 0.3, 0.3) if i else (0.3, 0.5, 0.9), a); c.fill()
            else:
                for i in range(6): rrect(c, bx - 28 + (i % 2) * 6, gy - 30 - i * 30, 60, 26, 4); rgba(c, ((0.85, 0.3, 0.3), (0.3, 0.5, 0.9), (0.95, 0.75, 0.2))[i % 3], a); c.fill()
            if not side and t > L[4] + 0.6: text(c, 'TIPPED!', x, 230, 60, 'title', RED, a=pop(t, L[4] + 0.6), outline=10)
        if t > L[6]:
            a = pop(t, L[6]); chip(c, 'BRAKE BEFORE HAIRPINS', 400, 610 - 50, 28, bg=YEL, fg=(0.1, 0.08, 0), border=WHITE, a=a); chip(c, 'SIT UP AND STEER', 880, 610 - 50, 28, a=a)

def road_top(c, t, y0, y1, speed):
    c.rectangle(0, y0 - 30, W, y1 - y0 + 60); rgba(c, (0.13, 0.45, 0.24)); c.fill()
    c.rectangle(0, y0, W, y1 - y0); rgba(c, (0.58, 0.58, 0.56)); c.fill()
    for yy in (y0, y1 - 14):
        for i in range(-1, 24): c.rectangle(i * 60 - (t * speed) % 120, yy, 60, 14); rgba(c, (0.05, 0.05, 0.05) if i % 2 else YEL); c.fill()
    c.set_dash([50, 40], (t * speed) % 90); c.move_to(0, (y0 + y1) / 2); c.line_to(W, (y0 + y1) / 2); c.set_line_width(4); rgba(c, WHITE, 0.6); c.stroke(); c.set_dash([])

PXM = 26  # pixels per metre for gaps, top views; karts are drawn bigger (KS) so they read
KS = 50
def wake(c, lx, ly, a=1, length=14 * PXM):
    lx -= 25; g = C.LinearGradient(lx - 30, 0, lx - 30 - length, 0); g.add_color_stop_rgba(0, *AQUA, 0.55 * a); g.add_color_stop_rgba(1, *AQUA, 0.0)
    c.move_to(lx - 30, ly - 40); c.curve_to(lx - 30 - length * 0.4, ly - 56, lx - 30 - length * 0.8, ly - 46, lx - 30 - length, ly - 40)
    c.line_to(lx - 30 - length, ly + 40); c.curve_to(lx - 30 - length * 0.8, ly + 46, lx - 30 - length * 0.4, ly + 56, lx - 30, ly + 40); c.close_path(); c.set_source(g); c.fill()

def s_slip(c, t, L, D):
    bg(c); header(c, '6', 'SLIPSTREAM', t)
    y0, y1 = 230, 470; road_top(c, t, y0, y1, 400); ly = 330; lx = 900
    gap = 13 - 11.3 * ease((t - L[3]) / 3.2)  # metres
    fx = lx - 2 * KS - gap * PXM
    wa = ease((t - L[1]) / 0.6); wake(c, lx, ly, wa)
    wind(c, t, 0, W + 80, [ly - 80 + i * 22 for i in range(9)], 1000, WHITE, 0.6, 60, block=(lx + 20, ly, 62, 14 * PXM * wa + 1))
    kart_top(c, lx, ly, KS, KART_BOT); kart_top(c, fx, ly + 1.0 * math.sin(t * 2), KS, KART_ME)
    text(c, 'POCKET OF CALM AIR', lx - 220, ly - 72, 24, 'title', AQUA, a=wa, outline=6)
    if t > L[2] and t < L[3]:  # walking behind a tall friend
        a = ease((t - L[2]) / 0.4) * (1 - ease((t - L[3] + 0.3) / 0.3)); panel(c, 60, 92, 420, 125, a)
        for (px, h2, col) in ((300, 70, (0.3, 0.5, 0.9)), (230, 50, ORG)):
            c.set_line_width(12); c.set_line_cap(C.LINE_CAP_ROUND); rgba(c, col, a); c.move_to(px, 195); c.line_to(px, 195 - h2 * 0.6); c.stroke(); c.arc(px, 195 - h2 * 0.6 - 16, 13, 0, 7); c.fill()
        wind(c, t, 320, 420, [130, 150, 170], 400, AQUA, a, 30); text(c, 'a tall friend takes the wind', 270, 118, 22, 'bold', WHITE, a=a)
    if t > L[3]:
        a = ease((t - L[3]) / 0.4)
        c.move_to(fx + KS, 500); c.line_to(lx - KS, 500); c.set_line_width(4); rgba(c, WHITE, a); c.stroke()
        for xx in (fx + KS, lx - KS): c.move_to(xx, 490); c.line_to(xx, 510); c.stroke()
        text(c, f'{gap:.0f} m', (fx + lx) / 2, 540, 30, 'title', WHITE, a=a, outline=6)
        from_slip = 0.45 * (1 - gap / 14); tuckk = ease((t - L[4] - 0.3) / 0.5) if t > L[4] else 0
        total = 1 - (1 - from_slip) * (1 - 0.35 * tuckk)
        panel(c, 60, 95, 470, 120, a); meter(c, 90, 165, 280, 'DRAG CUT' + (' + TUCK' if tuckk > 0.5 else ''), total, LIME, a, f'-{round(total * 100)}%')
    if t > L[4]: keycap(c, 'SHIFT', 1120, 120, w=150, h=56, a=pop(t, L[4]), lit=1)

def s_pass(c, t, L, D):
    bg(c); header(c, '7', 'MOMENTUM + SLINGSHOT', t)
    y0, y1 = 230, 470; road_top(c, t, y0, y1, 400); ly = 330
    lx = 860; pull = ease((t - L[3]) / 1.0); go = ease((t - L[3] - 0.6) / 2.4)
    fx = lx - 2 * KS - 3 * PXM + go * 430; fy = ly + 88 * pull
    wake(c, lx, ly, 1 - 0.6 * go); wind(c, t, 0, W + 80, [ly - 80 + i * 22 for i in range(9)], 1000, WHITE, 0.55, 60, block=(lx + 20, ly, 62, 14 * PXM))
    kart_top(c, lx, ly, KS, KART_BOT); kart_top(c, fx, fy, KS, KART_ME, 0.25 * math.sin(pull * math.pi) * (1 - go))
    if go > 0.05:
        for i in range(5): c.move_to(fx - 60 - i * 14, fy - 24 + i * 12); c.line_to(fx - 150 - i * 14, fy - 24 + i * 12); c.set_line_width(4); rgba(c, YEL, 0.7 * (1 - i / 5)); c.stroke()
    you = 72 + 9 * ease((t - 0.3) / (L[3] - 0.3)) + 6 * go; them = 72
    panel(c, 60, 95, 520, 120); text(c, f'THEM {them} km/h', 90, 145, 28, 'title', (0.6, 0.8, 1), 'l'); text(c, f'YOU {you:.0f} km/h', 90, 190, 34, 'title', YEL, 'l')
    if t > L[1]:
        a = ease((t - L[1]) / 0.4); meter(c, 330, 165, 160, 'MOMENTUM', (you - 60) / 30, YEL, a)
        if t < L[3]:
            a2 = a * (1 - ease((t - L[2] - 0.6) / 0.3)); panel(c, 860, 95, 370, 120, a2); text(c, 'a rolling cricket ball keeps rolling', 1045, 128, 20, 'bold', WHITE, a=a2)
            c.move_to(880, 160); c.line_to(1210, 200); c.set_line_width(5); rgba(c, (0.7, 0.7, 0.7), a2); c.stroke()
            bt = ((t - L[1]) % 2.0) / 2.0; bx = 890 + 300 * bt; c.arc(bx, 160 + 40 * (bx - 880) / 330 - 14, 13, 0, 7); rgba(c, (0.8, 0.1, 0.1), a2); c.fill()
    if t > L[4]: c.save(); c.translate(640, 560); c.rotate(-0.05); k = pop(t, L[4]); c.scale(k, k); text(c, 'SLINGSHOT!', 0, 0, 84, 'title', YEL, outline=14); c.restore()

def s_outro(c, t, L, D):
    photo(c, 'grid', t, D, (1.02, 1.12), 0.6)
    items = ['GRAVITY IS YOUR ENGINE', 'TUCK ON STRAIGHTS', 'SIT UP AND BRAKE FOR CORNERS', 'RIDE THE SLIPSTREAM', 'SLINGSHOT PAST']
    when = [L[0], L[1], L[1] + 1.3, L[2], L[2] + 1.2]
    for i, (s, w0) in enumerate(zip(items, when)):
        if t > w0 and t < L[3]: chip(c, s, 640, 150 + i * 74, 30, bg=YEL if i == 0 else DG1, fg=(0.1, 0.08, 0) if i == 0 else WHITE, a=pop(t, w0))
    if t > L[3]:
        k = pop(t, L[3]); c.save(); c.translate(W / 2, 270); c.scale(k, k)
        text(c, 'NO ENGINE.', 0, 0, 80, 'title', WHITE, outline=14); text(c, 'JUST GRAVITY', 0, 95, 80, 'title', YEL, outline=14); text(c, 'AND YOUR FRIENDS.', 0, 185, 60, 'title', WHITE, outline=12); c.restore()


# ---------- v1.65.3: 3-second "Chaos Club presents Gravity Karts" title sting, full frame, at the start and end of every lesson ----------
def sting(c, t, D=3.0, out=False):
    photo(c, 'menu', t, D, (1.16, 1.04), 0.55)
    g = C.RadialGradient(W / 2, H * 0.42, 60, W / 2, H / 2, W * 0.75); g.add_color_stop_rgba(0, 0, 0, 0, 0); g.add_color_stop_rgba(1, 0, 0.05, 0.02, 0.75); c.set_source(g); c.paint()
    # lime light streaks sweeping across
    for i in range(5):
        x = -400 + ((t * 900 + i * 360) % (W + 800)); c.save(); c.translate(x, 0); c.transform(C.Matrix(1, 0, -0.45, 1, 0, 0))
        lg = C.LinearGradient(0, 0, 60, 0); lg.add_color_stop_rgba(0, *LIME, 0); lg.add_color_stop_rgba(0.5, *LIME, 0.16); lg.add_color_stop_rgba(1, *LIME, 0)
        c.rectangle(0, 0, 60, H); c.set_source(lg); c.fill(); c.restore()
    k = pop(t, 0.1, 0.3); c.save(); c.translate(W / 2, 175); c.scale(k, k); text(c, 'CHAOS CLUB', 0, 0, 64, 'title', YEL, outline=12); c.restore()
    a = ease((t - 0.45) / 0.3); text(c, 'PRESENTS', W / 2 + 40 * (1 - a), 228, 30, 'title', WHITE, a=a, outline=8)
    sh = 6 * math.sin(t * 60) * max(0, 1 - (t - 0.95) / 0.25) if t > 0.95 else 0  # a little shake as the title lands
    x1 = W / 2 - 1100 * (1 - ease((t - 0.7) / 0.25)); x2 = W / 2 + 1100 * (1 - ease((t - 0.8) / 0.25))
    c.save(); c.translate(sh, 0)
    text(c, 'GRAVITY', x1, 345, 120, 'title', WHITE, outline=18); text(c, 'KARTS', x2, 460, 120, 'title', YEL, outline=18)
    sw = ease((t - 1.1) / 0.4)
    if sw > 0:  # lime swoosh under the title
        c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_width(14); rgba(c, LIME, 0.95)
        c.move_to(330, 500); c.curve_to(520, 540, 760, 530, 330 + 640 * sw, 488 - 40 * sw); c.stroke()
    c.restore()
    if out:
        a = ease((t - 1.3) / 0.4); text(c, 'No engine. Just gravity and your friends.', W / 2, 590, 38, 'title', WHITE, a=a, outline=9)
    fade = ease((t - (D - 0.6)) / 0.6) if out else ease((t - (D - 0.3)) / 0.3)
    if fade > 0: rgba(c, (0, 0, 0) if out else (0.02, 0.08, 0.04), fade); c.paint()
    fin = 1 - ease(t / 0.25)
    if fin > 0: rgba(c, (0, 0, 0), fin); c.paint()

def render_sting(out_path, out=False, D=3.0):
    surf = C.ImageSurface(C.FORMAT_RGB24, OW, OH); c = C.Context(surf); c.scale(OS, OS)
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{OW}x{OH}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-tune', 'animation', out_path + '.tmp.mp4'], stdin=subprocess.PIPE)
    for n in range(round(D * FPS)):
        c.set_source_rgb(0, 0, 0); c.paint(); sting(c, n / FPS, D, out); surf.flush(); p.stdin.write(bytes(surf.get_data()))
    p.stdin.close(); assert p.wait() == 0; os.replace(out_path + '.tmp.mp4', out_path)

# ---------- v1.66: jumps & landing ----------
def jump_ground(c, a=1):
    # take-off run, crest at (440, 330), landing slope down to the right
    c.move_to(0, 285); c.line_to(440, 330); c.line_to(1280, 610); c.line_to(1280, 720); c.line_to(0, 720); c.close_path(); rgba(c, (0.13, 0.48, 0.25), a); c.fill()
    c.move_to(0, 285); c.line_to(440, 330); c.line_to(1280, 610); c.set_line_width(22); rgba(c, (0.62, 0.62, 0.6), a); c.stroke()
def gy_jump(x): return 285 + 45 * x / 440 if x < 440 else 330 + (x - 440) * 280 / 840

def s_jump(c, t, L, D):
    bg(c); header(c, '', 'JUMPS: YOUR WEIGHT TIPS THE KART', t); jump_ground(c)
    mode = 'level' if t < L[2] else 'tuck' if t < L[3] else 'up' if t < L[4] else ('tuck' if (t % 2.4) < 1.2 else 'up')
    per = 2.4; u = (t % per) / per; x0, x1 = 440, 980
    x = x0 + (x1 - x0) * u; y = gy_jump(x) - 16 - 150 * math.sin(math.pi * u) * (1 - 0.15 * u)
    start = -math.atan(45 / 440); land = -math.atan(280 / 840)
    target = {'level': start + (land - start) * u, 'tuck': start - 1.0 * u * u, 'up': start + 0.9 * u * u}[mode]
    c.save(); c.translate(x, y); c.rotate(-target); kart_side(c, 0, 0, 78, KART_ME, 1.0 if mode == 'tuck' else 0.0, wheel_rot=-t * 8, cog=1); c.restore()
    for k in range(1, 7):  # dotted flight path
        uu = k / 7; xx = x0 + (x1 - x0) * uu; yy = gy_jump(xx) - 16 - 150 * math.sin(math.pi * uu) * (1 - 0.15 * uu)
        c.arc(xx, yy - 30, 3, 0, 7); rgba(c, WHITE, 0.35); c.fill()
    if t > L[1] and t < L[2]: chip(c, 'IN THE AIR, YOUR WEIGHT DECIDES', 640, 655, 30, a=ease((t - L[1]) / 0.4))
    if mode == 'tuck': chip(c, 'SHIFT (TUCK): WEIGHT FORWARD = NOSE DOWN', 640, 655, 28, bg=YEL, fg=(0.1, 0.08, 0), border=WHITE)
    if mode == 'up' and t < L[4]: chip(c, 'SIT UP: WEIGHT BACK = NOSE UP', 640, 655, 28, bg=RED, border=WHITE)
    if t > L[2] and t < L[4]:  # a weight arrow on the kart
        dx = 30 if mode == 'tuck' else -30; arrow(c, x + dx * math.cos(target), y - 175, x + dx * math.cos(target), y - 120, YEL if mode == 'tuck' else RED, 10)
    if t > L[4]:  # seesaw
        a = ease((t - L[4]) / 0.4); panel(c, 860, 360, 380, 200, a); text(c, 'like a seesaw', 1050, 395, 24, 'bold', WHITE, a=a)
        tilt = 0.25 * math.sin(t * 2.6); c.save(); c.translate(1050, 500); c.move_to(-16, 26); c.line_to(16, 26); c.line_to(0, 0); c.close_path(); rgba(c, (0.8, 0.8, 0.8), a); c.fill()
        c.rotate(tilt); rrect(c, -150, -10, 300, 14, 6); rgba(c, ORG, a); c.fill(); c.arc(-110 if tilt > 0 else 110, -26, 16, 0, 7); rgba(c, MASCOT, a); c.fill(); c.restore()

def s_land(c, t, L, D):
    bg(c); header(c, '', 'LANDING', t)
    panels = [('NOSE FIRST', -0.65, '-50%', RED, L[1]), ('TAIL FIRST', 0.5, '-25%', RED, L[2]), ('FLAT', 0.0, '0%', LIME, L[3])]
    show_level = t > L[4]
    for i, (lab, off, loss, col, t0) in enumerate(panels):
        if t < t0 or show_level: continue
        a = ease((t - t0) / 0.4); cx = 230 + i * 410; panel(c, cx - 190, 105, 380, 470, a); text(c, lab, cx, 150, 32, 'title', WHITE, a=a, outline=6)
        slope = 0.3; c.move_to(cx - 180, 380); c.line_to(cx + 180, 380 + 360 * slope); c.set_line_width(10); rgba(c, (0.62, 0.62, 0.6), a); c.stroke()
        ph = ((t - t0) % 3.0) / 3.0; fall = min(1, ph / 0.55); px = cx - 120 + 200 * fall; gy = 380 + (px - cx + 180) * slope
        py = gy - 18 - 160 * (1 - fall) ** 2; ang = -math.atan(slope) + off * (1 - 0.0 * fall)
        if ph > 0.55 and i < 2: ang = ang + (-math.atan(slope) - ang) * min(1, (ph - 0.55) * 6)  # slams down onto the road
        c.save(); c.translate(px, py); c.rotate(-ang); kart_side(c, 0, 0, 52, KART_ME, 0, a=a); c.restore()
        if ph > 0.55:
            k = pop(t, t0 + 3.0 * math.floor((t - t0) / 3.0) + 1.65, 0.25); c.save(); c.translate(cx, 520); c.scale(k, k); text(c, loss + ' speed' if i < 2 else 'NO SPEED LOST', 0, 0, 34, 'title', col, a=a, outline=8); c.restore()
            if i < 2:
                c.save(); c.translate(px + (40 if i == 0 else -40), gy - 6); rgba(c, YEL, a * (1 - (ph - 0.55) * 2))
                for r in range(8): c.move_to(0, 0); c.line_to(34 * math.cos(r * 0.785), 34 * math.sin(r * 0.785))
                c.set_line_width(5); c.stroke(); c.restore()
    if show_level:  # the level on your screen, swinging into green
        a = ease((t - L[4]) / 0.4); cx, cy = 640, 330
        err = 0.5 * math.exp(-max(0, t - L[4] - 0.5) * 0.45) * math.cos((t - L[4]) * 3.2); ok = abs(err) < 0.09
        rrect(c, cx - 230, cy - 110, 460, 220, 26); rgba(c, (0.02, 0.16, 0.08), 0.9 * a); c.fill_preserve(); rgba(c, LIME if ok else RED, a); c.set_line_width(6); c.stroke()
        c.save(); c.translate(cx, cy + 50); c.rotate(0.32); rrect(c, -190, -8, 380, 16, 8); rgba(c, (0.8, 0.82, 0.8), a); c.fill(); c.restore()
        c.save(); c.translate(cx, cy - 10); c.rotate(0.32 + err); rrect(c, -100, -22, 200, 44, 22); rgba(c, YEL, a); c.fill(); c.move_to(100, -14); c.line_to(130, 0); c.line_to(100, 14); c.close_path(); c.fill(); c.restore()
        text(c, 'LEVEL: HOLD IT' if ok else ('NOSE UP: TUCK' if err < 0 else 'NOSE DOWN: SIT UP'), cx, cy + 160, 34, 'title', LIME if ok else WHITE, a=a, outline=8)
        keycap(c, 'SHIFT', 1060, 260, w=150, h=56, a=a, lit=1); text(c, 'nose down', 1060, 320, 24, 'bold', WHITE, a=a)
        text(c, 'let go: nose up', 220, 320, 24, 'bold', WHITE, a=a)
    if t > L[5]:
        k = pop(t, L[5]); c.save(); c.translate(640, 560); c.rotate(-0.04); c.scale(k, k); text(c, 'LAND IT FLAT!', 0, 0, 76, 'title', YEL, outline=14); c.restore()

# ---------- v1.67: racing lines lesson ----------
def phase(t, a, b=1e9, fi=0.4, fo=0.35): return ease((t - a) / fi) * (1 - ease((t - b + fo) / fo))
CX, CY, CR, RW = 720, 480, 300, 92  # corner: up the left side, a right turn round (CX, CY), out to the right
def corner_pt(u, off):  # u 0..1 along the centreline (straight in, quarter arc, straight out); off = metres-ish to the left of travel (px)
    L1, L2, L3 = 330, math.pi * CR / 2, 700; d = u * (L1 + L2 + L3)
    if d < L1: return CX - CR - off, CY + L1 - d, -math.pi / 2
    if d < L1 + L2:
        a = math.pi + (d - L1) / CR; r = CR + off; return CX + r * math.cos(a), CY + r * math.sin(a), a + math.pi / 2
    return CX + (d - L1 - L2), CY - CR - off, 0.0
def draw_corner(c, a=1):
    c.save(); rgba(c, (0.13, 0.45, 0.24), a); c.paint(); c.set_line_cap(C.LINE_CAP_BUTT)
    pts = [corner_pt(i / 120, 0) for i in range(121)]
    for w, col in ((RW * 2 + 28, (0.05, 0.05, 0.05)), (RW * 2 + 28, None), (RW * 2, (0.58, 0.58, 0.56))):
        c.move_to(*pts[0][:2]); [c.line_to(*p[:2]) for p in pts[1:]]; c.set_line_width(w); c.set_line_join(C.LINE_JOIN_ROUND)
        if col: rgba(c, col, a); c.stroke()
        else:
            c.set_dash([28, 28]); rgba(c, YEL, a); c.stroke(); c.set_dash([])
    c.move_to(*pts[0][:2]); [c.line_to(*p[:2]) for p in pts[1:]]; c.set_line_width(4); c.set_dash([40, 34]); rgba(c, WHITE, 0.5 * a); c.stroke(); c.set_dash([])
    c.restore()
def path_line(c, pts, col, a=1, upto=1.0, w=9, dash=None):
    n = max(2, int(len(pts) * clamp(upto)))
    c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:n]]; c.set_line_width(w); c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_join(C.LINE_JOIN_ROUND)
    if dash: c.set_dash(dash)
    rgba(c, col, a); c.stroke(); c.set_dash([])
def bez(p0, p1, p2, p3, n=40): return [((1-u)**3*p0[0]+3*(1-u)**2*u*p1[0]+3*(1-u)*u*u*p2[0]+u**3*p3[0], (1-u)**3*p0[1]+3*(1-u)**2*u*p1[1]+3*(1-u)*u*u*p2[1]+u**3*p3[1]) for u in (i / n for i in range(n + 1))]
TIGHT = [corner_pt(i / 160, -RW + 22)[:2] for i in range(161)]
_RI, _RO = CR - RW + 22, CR + RW - 22  # inside and outside of the road (lane centres near the kerbs)
_RR = (math.sqrt(2) * _RO - _RI) / (math.sqrt(2) - 1)  # v1.67.6: the racing line is ONE circular arc, tangent to the outside going in and coming out, touching the inside at the apex
_RCX, _RCY = CX + _RR - _RO, CY + _RR - _RO
_ap = (_RCX - _RR / math.sqrt(2), _RCY - _RR / math.sqrt(2))
_OX, _OY = CX - _RO, CY - _RO  # outside of the road: left on the way in, top on the way out
_a0 = math.pi + math.asin(min(1, (790 - _RCY) / _RR)) if 790 < _RCY else math.pi
RACE = [(_RCX + _RR * math.cos(a), _RCY + _RR * math.sin(a)) for a in (_a0 + (1.5 * math.pi - _a0) * i / 200 for i in range(201))] + [(_RCX + 40 * i, _OY) for i in range(1, 30)]
def along(pts, u):
    u = clamp(u) * (len(pts) - 1); i = min(len(pts) - 2, int(u)); f = u - i; (x0, y0), (x1, y1) = pts[i], pts[i + 1]
    return x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, math.atan2(y1 - y0, x1 - x0)
def speed_bar(c, x, y, w, v, col, a=1, label='SPEED'):  # a game-style bar: full = flat out
    text(c, label, x - 14, y + 13, 22, 'title', WHITE, 'r', a=a, outline=4)
    rrect(c, x, y - 4, w, 30, 15); rgba(c, (0.02, 0.08, 0.04), 0.85 * a); c.fill()
    if v > 0.01: rrect(c, x + 4, y, (w - 8) * clamp(v), 22, 11); rgba(c, col, a); c.fill()
def bike(c, x, y, s, col, a=1):  # a tiny bicycle icon
    c.set_line_width(3 * s); rgba(c, col, a)
    for wx in (-14, 14): c.arc(x + wx * s, y, 10 * s, 0, 7); c.stroke()
    c.move_to(x - 14 * s, y); c.line_to(x - 4 * s, y - 14 * s); c.line_to(x + 8 * s, y - 14 * s); c.line_to(x + 14 * s, y); c.move_to(x - 4 * s, y - 14 * s); c.line_to(x + 2 * s, y)
    c.line_to(x + 8 * s, y - 14 * s); c.move_to(x + 8 * s, y - 14 * s); c.line_to(x + 6 * s, y - 20 * s); c.line_to(x + 12 * s, y - 20 * s); c.move_to(x - 6 * s, y - 18 * s); c.line_to(x, y - 18 * s); c.stroke()
def bend_path(x0, y0, x1, y1, r, n=60):  # up from (x0, y1), turn right round a corner of radius r, along to (x1, y0)
    pts = [(x0, y1)]; cx, cy = x0 + r, y0 + r
    pts += [(cx - r * math.cos(k * math.pi / 2 / n), cy - r * math.sin(k * math.pi / 2 / n)) for k in range(n + 1)]
    return pts + [(x1, y0)]
def plen(pts): return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))
def at_dist(pts, d):
    for i in range(len(pts) - 1):
        (xa, ya), (xb, yb) = pts[i], pts[i + 1]; seg = math.hypot(xb - xa, yb - ya)
        if d <= seg or i == len(pts) - 2:
            f = clamp(d / seg) if seg else 0; return xa + (xb - xa) * f, ya + (yb - ya) * f, math.atan2(yb - ya, xb - xa)
        d -= seg
_BOX = [(80, 130, 590, 600), (690, 130, 1200, 600)]  # x0, y0, x1, y1
_SHARP, _GENTLE = bend_path(_BOX[0][0] + 110, _BOX[0][1] + 110, _BOX[0][2] + 40, _BOX[0][3] + 40, 18), bend_path(_BOX[1][0] + 110, _BOX[1][1] + 110, _BOX[1][2] + 40, _BOX[1][3] + 40, 330)
def _run(pts, sharp, T, dt=1 / 60):  # distance and speed after T s: full speed 330 px/s; the sharp kart brakes to a crawl for its turn, then gravity gives speed back slowly
    tot, d, v, turn = plen(pts), 0.0, 1.0, plen(pts[:2]) - 10
    for _ in range(int(T / dt)):
        if sharp:
            if turn - 90 < d < turn + 20: v = max(0.2, v - 1.8 * dt)
            elif d >= turn + 20: v = min(1.0, v + 0.12 * dt)
        d = min(tot, d + 150 * v * dt)
    return d, v, (sharp and turn - 90 < d < turn + 20 and v > 0.21), d >= tot
def bend_race(c, u, a):
    c.push_group(); bg(c); c.pop_group_to_source(); c.paint_with_alpha(a); header(c, '', 'RACING LINES', u + 99)
    for (x0, y0, x1, y1), pts, sharp, col, lab in ((_BOX[0], _SHARP, True, RED, 'SHARP TURN'), (_BOX[1], _GENTLE, False, LIME, 'GENTLE CURVE')):
        panel(c, x0, y0, x1 - x0, y1 - y0, a); c.save(); rrect(c, x0, y0, x1 - x0, y1 - y0, 18); c.clip()
        rgba(c, (0.13, 0.45, 0.24), a); c.paint()
        for w, cl in ((120, (0.05, 0.05, 0.05)), (100, (0.58, 0.58, 0.56))):
            c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.set_line_width(w); c.set_line_join(C.LINE_JOIN_ROUND); rgba(c, cl, a); c.stroke()
        d, v, braking, done = _run(pts, sharp, max(0, u - 0.6)); x, y, ang = at_dist(pts, d)
        kart_top(c, x, y, 34, col, ang, a); c.restore()
        bike(c, x0 + 52, y0 + 46, 1.1, col, a); text(c, lab, x0 + 84, y0 + 44, 30, 'title', col, 'l', a=a, outline=6)
        speed_bar(c, x0 + 130, y1 + 30, x1 - x0 - 150, v, col, a)
        if sharp and braking: keycap(c, 'S', x1 - 70, y1 - 70, w=70, h=66, a=a, lit=1)
        if done or (sharp and _run(_GENTLE, False, max(0, u - 0.6))[3]):  # the sharp kart is still crawling when the gentle one is through
            k = pop(u, 5.8); text(c, 'FAST!' if not sharp else 'SLOW...', (x0 + x1) / 2, (y0 + y1) / 2 + 60, 64, 'title', col, a=a * k, outline=10)

def s_line(c, t, L, D):
    draw_corner(c); header(c, '', 'RACING LINES', t)
    # 1. too fast on the tight line: slides wide
    a1 = phase(t, L[1], L[2])
    if a1 > 0:
        path_line(c, TIGHT, RED, 0.8 * a1, w=7, dash=[18, 14])
        u = clamp((t - L[1] - 0.6) / 3.4); u = u * u * (3 - 2 * u) * 0.62
        x, y, ang = along(TIGHT, u); slide = ease((u - 0.33) / 0.2) if u > 0.33 else 0
        if slide > 0:  # past the grip limit: drifts out toward the wall
            nx, ny = math.cos(ang - math.pi / 2), math.sin(ang - math.pi / 2); x += nx * slide * 120; y += ny * slide * 120; ang -= 0.5 * slide
            for k in range(6): c.arc(x - math.cos(ang) * (40 + k * 18), y - math.sin(ang) * (40 + k * 18), 6, 0, 7); rgba(c, (0.1, 0.1, 0.1), 0.5 * a1 * slide); c.fill()
        kart_top(c, x, y, 38, KART_ME, ang, a1)
        chip(c, 'EVERY CORNER HAS A SPEED LIMIT', 900, 600, 26, a=a1)
        if slide > 0.5: text(c, 'TOO FAST: SLIDES WIDE!', 900, 380, 40, 'title', RED, a=a1 * pop(t, L[1] + 2.6), outline=8)
    # 2. v1.67.6: like riding a bike: a sharp turn makes you slow right down, a gentle curve keeps your speed. Two karts, same start and finish.
    a2 = phase(t, L[2], L[3])
    if a2 > 0: bend_race(c, t - L[2], a2)
    # 3. the racing line: outside, apex, outside
    if t > L[3]:
        a3 = ease((t - L[3]) / 0.4); draw = clamp((t - L[3] - 0.8) / 9.0)
        if t > L[4]: path_line(c, TIGHT, RED, 0.55 * ease((t - L[4]) / 0.5), w=6, dash=[18, 14])
        path_line(c, RACE, LIME, a3, upto=draw, w=11)
        x, y, ang = along(RACE, draw); kart_top(c, x, y, 38, KART_ME, ang, a3)
        for (tt, lab, (lx, ly), col) in ((L[3] + 2.2, 'OUTSIDE', (_OX - 110, 620), YEL), (L[3] + 5.0, 'INSIDE', (_ap[0] + 70, _ap[1] + 70), WHITE), (L[3] + 7.8, 'OUTSIDE', (1080, CY - CR - RW - 30), YEL)):
            if t > tt:
                k = pop(t, tt); chip(c, lab, lx, ly, 26, bg=col if col != WHITE else DG1, fg=(0.1, 0.08, 0) if col != WHITE else WHITE, border=WHITE, a=k)
                if lab == 'INSIDE': c.arc(*_ap, 16, 0, 7); rgba(c, RED, k); c.fill_preserve(); rgba(c, WHITE, k); c.set_line_width(4); c.stroke()
    if t > L[4]:
        k = pop(t, L[4]); chip(c, 'OUTSIDE  ·  INSIDE  ·  OUTSIDE', 900, 600, 32, bg=YEL, fg=(0.1, 0.08, 0), border=WHITE, a=k)
        text(c, 'tight line', 600, 470, 26, 'title', RED, a=k, outline=5); text(c, 'racing line', 225, 520, 26, 'title', LIME, a=k, outline=5)

def graph(c, x, y, w, h, a, xlab, ylab):
    panel(c, x - 30, y - 50, w + 60, h + 110, a)
    c.move_to(x, y); c.line_to(x, y + h); c.line_to(x + w, y + h); c.set_line_width(4); rgba(c, WHITE, 0.8 * a); c.stroke()
    text(c, ylab, x + 8, y - 14, 22, 'bold', WHITE, 'l', a=a); text(c, xlab, x + w, y + h + 34, 22, 'bold', WHITE, 'r', a=a)
def curve(c, x, y, w, h, f, upto, col, a, lw=7):
    n = max(2, int(80 * clamp(upto))); c.move_to(x, y + h * (1 - f(0)))
    for i in range(1, n + 1): u = i / 80; c.line_to(x + w * u, y + h * (1 - f(u)))
    c.set_line_width(lw); c.set_line_cap(C.LINE_CAP_ROUND); rgba(c, col, a); c.stroke()
def _scrape_v(u):  # speed (0..1) u s into the scrape demo
    if u < 1.9: return 1.0
    if u < 2.2: return 1.0 - 0.6 * ease((u - 1.9) / 0.3)
    return 0.4 + 0.6 * (1 - math.exp(-(u - 2.2) / 5.0))
def scrape_demo(c, u, a):
    c.save(); c.rectangle(0, 240, W, 260); rgba(c, (0.58, 0.58, 0.56), a); c.fill()
    off = sum(_scrape_v(i / 30) * 520 / 30 for i in range(int(max(0, u) * 30)))  # how far the road has scrolled (px)
    for i in range(-1, 12): x = (i * 160 - off) % (14 * 160) - 160; c.rectangle(x, 366, 80, 8); rgba(c, WHITE, 0.6 * a); c.fill()
    c.rectangle(0, 228, W, 16); rgba(c, (0.05, 0.05, 0.05), a); c.fill()  # the barrier along the top
    for i in range(-1, 40): x = (i * 40 - off) % (40 * 40) - 40; c.rectangle(x, 228, 20, 16); rgba(c, YEL, a); c.fill()
    hit = ease((u - 1.3) / 0.6) * (1 - ease((u - 2.6) / 0.6)); ky = 400 - 125 * hit
    v = _scrape_v(u); kx = 470
    for i in range(5):  # speed lines behind the kart, shorter as it slows
        c.move_to(kx - 60, ky - 20 + i * 10); c.line_to(kx - 60 - 160 * v * (0.6 + 0.4 * (i % 2)), ky - 20 + i * 10); c.set_line_width(4); rgba(c, WHITE, 0.5 * a * v); c.stroke()
    kart_top(c, kx, ky, 44, KART_ME, -0.15 * (ease((u - 1.3) / 0.4) - ease((u - 2.2) / 0.4)), a)
    if 1.9 < u < 2.7:
        for j in range(8):
            ang = -2.8 + j * 0.2 + 0.25 * math.sin(u * 40 + j); c.move_to(kx + 20, 250); c.line_to(kx + 20 + 60 * math.cos(ang), 250 + 60 * math.sin(ang)); c.set_line_width(4); rgba(c, ORG, a); c.stroke()
    c.restore()
    speed_bar(c, 330, 560, 700, v, LIME if v > 0.75 else (YEL if v > 0.5 else RED), a)
    if u > 2.1: k = pop(u, 2.1); c.save(); c.translate(900, 170); c.rotate(-0.04); c.scale(k, k); text(c, 'OUCH! SPEED GONE', 0, 0, 46, 'title', RED, a=a, outline=8); c.restore()
    if u > 3.4: text(c, 'it comes back... slowly', 640, 650, 30, 'bold', LIME, a=a * ease((u - 3.4) / 0.5), outline=5)
def exit_race(c, u, a):
    c.save(); c.rectangle(0, 250, W, 300); rgba(c, (0.58, 0.58, 0.56), a); c.fill()
    c.rectangle(0, 396, W, 8); rgba(c, WHITE, 0.6 * a); c.fill()
    for i in range(0, 12): c.rectangle(1150, 250 + i * 25, 25, 25); rgba(c, WHITE if (i % 2) else (0.05, 0.05, 0.05), a); c.fill()
    text(c, 'NEXT CORNER', 1162, 225, 24, 'title', WHITE, a=a, outline=5); text(c, 'out of the corner', 140, 225, 24, 'bold', WHITE, a=a, outline=5)
    c.restore()
    for (y, v0, col, lab) in ((325, 300, LIME, 'FAST EXIT'), (475, 165, RED, 'SLOW EXIT')):
        tt = max(0, u - 3.0); x = min(1240, 90 + v0 * tt + 14 * tt * tt); kart_top(c, x, y, 40, col, 0, a)
        text(c, lab, max(90, min(x, 1040)), y - 50, 26, 'title', col, a=a, outline=5)
        if x >= 1150 and lab == 'FAST EXIT': k = pop(u, 3.0 + 3.2); text(c, 'AHEAD!', 640, 600, 60, 'title', LIME, a=a * k, outline=10)

def s_flow(c, t, L, D):
    bg(c); header(c, '', 'KEEP YOUR MOMENTUM', t)
    # 1. v1.67.6: no graphs. A kart scrapes the wall: its speed bar drops at once and only fills back slowly
    a1 = phase(t, L[1], L[2])
    if a1 > 0: scrape_demo(c, t - L[1], a1)
    # 2. brake on the straight, then roll through the corner
    a2 = phase(t, L[2], L[3])
    if a2 > 0:
        y0 = 300
        c.move_to(60, y0 + 70); c.line_to(760, y0 + 70); c.curve_to(980, y0 + 70, 1080, y0 + 20, 1220, y0 - 120)
        c.set_line_width(140); rgba(c, (0.58, 0.58, 0.56), a2); c.stroke()
        c.rectangle(430, y0 + 2, 300, 136); rgba(c, RED, 0.35 * a2); c.fill(); text(c, 'BRAKE HERE', 580, y0 - 50, 30, 'title', RED, a=a2, outline=6)
        text(c, 'ROLL THROUGH', 1000, y0 + 190, 30, 'title', LIME, a=a2, outline=6)
        u = clamp((t - L[2] - 0.3) / 4.6); kx = 80 + 1100 * (u * 0.9 + 0.1 * u * u)
        kx = min(kx, 1180); ky = y0 + 70 if kx < 760 else y0 + 70 - 190 * ((kx - 760) / 460) ** 1.8; ang = 0 if kx < 760 else -0.9 * ((kx - 760) / 460) ** 1.2
        kart_top(c, kx, ky, 40, KART_ME, ang, a2); braking = 430 < kx < 730
        keycap(c, 'S', 640, 560, a=a2, lit=1 if braking else 0)
    # 3. v1.67.6: no graphs. Two karts leave the corner side by side; the faster one stays ahead all the way down the straight
    a3 = phase(t, L[3], L[4])
    if a3 > 0: exit_race(c, t - L[3], a3)
    # 4. speed killers
    a4 = phase(t, L[4], L[5])
    if a4 > 0:
        text(c, 'SPEED KILLERS', 640, 170, 48, 'title', RED, a=a4, outline=8)
        for i, (tt, lab) in enumerate(((L[4] + 1.6, 'SLIDING SIDEWAYS'), (L[4] + 2.8, 'SCRAPING WALLS'), (L[4] + 4.0, 'BRAKING FOR NOTHING'))):
            if t < tt: continue
            k = pop(t, tt) * a4; x = 250 + i * 390; panel(c, x - 170, 230, 340, 300, k)
            if i == 0:
                kart_top(c, x, 360, 46, KART_ME, 0.7 + 0.08 * math.sin(t * 9), k)
                for j in range(5): c.arc(x - 70 - j * 20, 390 + j * 8, 7, 0, 7); rgba(c, (0.05, 0.05, 0.05), 0.6 * k); c.fill()
            elif i == 1:
                c.rectangle(x - 150, 300, 300, 18); rgba(c, (0.05, 0.05, 0.05), k); c.fill()
                for j in range(9): c.rectangle(x - 150 + j * 34, 300, 17, 18); rgba(c, YEL, k); c.fill()
                kart_top(c, x, 352, 46, KART_ME, 0, k)
                for j in range(7):
                    ang = -2.6 + j * 0.25 + 0.2 * math.sin(t * 20 + j); c.move_to(x - 30, 322); c.line_to(x - 30 + 50 * math.cos(ang), 322 + 50 * math.sin(ang)); c.set_line_width(4); rgba(c, ORG, k); c.stroke()
                text(c, '-35% SPEED', x, 440, 30, 'title', RED, a=k, outline=6)
            else:
                keycap(c, 'S', x, 360, a=k, crossed=1)
            text(c, lab, x, 500, 24, 'title', WHITE, a=k, outline=5)
    # 5. smooth is fast
    if t > L[5]:
        k = pop(t, L[5]); u = (t - L[5]) / 4.0
        c.rectangle(0, 470, W, 120); rgba(c, (0.58, 0.58, 0.56), ease(u * 3)); c.fill()
        kart_top(c, -80 + 1400 * clamp(u), 530, 44, KART_ME, 0)
        c.save(); c.translate(640, 330); c.rotate(-0.05); c.scale(k, k); text(c, 'SMOOTH IS FAST!', 0, 0, 96, 'title', YEL, outline=14); c.restore()


SCENES = {'title': s_title, 'gravity': s_gravity, 'keys': s_keys, 'drag': s_drag, 'tuck': s_tuck, 'tip': s_tip, 'slip': s_slip, 'pass': s_pass, 'outro': s_outro, 'jump': s_jump, 'land': s_land, 'line': s_line, 'flow': s_flow}
TOTAL = T[-1]['end'] + 0.6

# v1.65.1: the picture is drawn full size off screen, then shown at 84% at the top; captions get their own strip below, so they never cover it
SS = 0.84; SX, SY = (W - W * SS) / 2, 10; BAND = SY + H * SS + 8
_scene = C.ImageSurface(C.FORMAT_RGB24, OW, OH); _sc = C.Context(_scene); _sc.scale(OS, OS)

def frame(c, idx, t_abs):
    sc = T[idx]; s0 = 0 if idx == 0 else sc['start']; s1 = TOTAL if idx == len(T) - 1 else T[idx + 1]['start']
    t = t_abs - s0; L = [l['start'] - s0 for l in sc['lines']]
    _sc.set_source_rgb(0, 0, 0); _sc.paint(); SCENES[sc['scene']](_sc, t, L, s1 - s0)
    f = 1 - ease(t / 0.3) if idx else 1 - ease(t / 0.6)
    if f > 0: rgba(_sc, (0.02, 0.08, 0.04), f); _sc.paint()
    _scene.flush()
    g = C.LinearGradient(0, 0, 0, H); g.add_color_stop_rgb(0, 0.03, 0.16, 0.09); g.add_color_stop_rgb(1, 0.01, 0.07, 0.04); c.set_source(g); c.paint()
    c.save(); rrect(c, SX - 3, SY - 3, W * SS + 6, H * SS + 6, 14); rgba(c, LIME, 0.9); c.fill(); c.restore()
    c.save(); rrect(c, SX, SY, W * SS, H * SS, 12); c.clip(); c.translate(SX, SY); c.scale(SS / OS, SS / OS); c.set_source_surface(_scene, 0, 0); c.paint(); c.restore()
    captions(c, sc, t_abs); progress(c, t_abs, TOTAL)
    if idx == len(T) - 1: fo = ease((t_abs - (TOTAL - 0.8)) / 0.8); rgba(c, (0, 0, 0), fo); c.paint() if fo > 0 else None

def render_scene(idx, out):
    sc = T[idx]; s0 = 0 if idx == 0 else sc['start']; s1 = TOTAL if idx == len(T) - 1 else T[idx + 1]['start']
    n0, n1 = round(s0 * FPS), round(s1 * FPS)
    surf = C.ImageSurface(C.FORMAT_RGB24, OW, OH); c = C.Context(surf); c.scale(OS, OS)
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{OW}x{OH}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-tune', 'animation', out + '.tmp.mp4'], stdin=subprocess.PIPE)
    for n in range(n0, n1):
        c.set_source_rgb(0, 0, 0); c.paint(); frame(c, idx, n / FPS); surf.flush(); p.stdin.write(bytes(surf.get_data()))
    p.stdin.close(); assert p.wait() == 0; os.replace(out + '.tmp.mp4', out); return n1 - n0

if __name__ == '__main__':
    args = [a for a in sys.argv[2:]] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else sys.argv[1:]
    if args and args[0] == '--sting':  # sting stills: --sting in:1.5 out:2.0
        for spec in args[1:]:
            w, tt = spec.split(':'); surf = C.ImageSurface(C.FORMAT_RGB24, OW, OH); c = C.Context(surf); c.scale(OS, OS); sting(c, float(tt), 3.0, w == 'out'); surf.write_to_png(f'{HERE}/frames/sting-{w}-{tt}.png')
        sys.exit()
    if args and args[0] == '--make-stings':
        render_sting(f'{HERE}/parts/sting-in.mp4'); render_sting(f'{HERE}/parts/sting-out.mp4', out=True); sys.exit()
    if args and args[0] in ('--still', '--poster'):
        for spec in args[1:]:
            name, tt = spec.split(':'); idx = [s['scene'] for s in T].index(name); s0 = 0 if idx == 0 else T[idx]['start']
            surf = C.ImageSurface(C.FORMAT_RGB24, OW, OH); c = C.Context(surf); c.scale(OS, OS); c.set_source_rgb(0, 0, 0); c.paint(); frame(c, idx, s0 + float(tt))
            surf.write_to_png(f'{HERE}/frames/{LESSON}-{name}-{tt}.png' if args[0] == '--still' else f'{HERE}/poster-{LESSON}.png')
        sys.exit()
    os.makedirs(f'{HERE}/parts/{LESSON}', exist_ok=True)
    for i, s in enumerate(T): print(LESSON, s['scene'], render_scene(i, f'{HERE}/parts/{LESSON}/{i:02d}-{s["scene"]}.mp4'), 'frames', flush=True)
