# Models the mining excavator in Blender: tracks with a skip behind them, a house that turns on its ring, and a boom, stick and bucket that each hang from their own pin.
# Run: v/bin/python tools/blender/digger.py src/scans/digger.bin   (see kit.py). The pins are where src/rover.ts says, in DIGGER.
from kit import *

HALF, MID, TURN = 1.75, 0.52, 0.45   # tracks: half the straight run, height of the axles, radius they turn with
TX = 1.34

def louvres(paint, w, h, at, n, ry=0, step=0.02):
    m = turn(at, ry=ry)
    for i in range(n):
        q = m @ V((0, (i / (n - 1) - 0.5) * h, 0)); box(paint, w, h / n * 0.55, step, q, 0, ry=ry)

def bolts(points, r=0.02, **k):
    for p in points: tube('metal', r, 0.02, 6, p, e=0, **k)

# ---------- Tracks and the skip. This part never turns with the house ----------
group('base')
for s in both:
    x = s * TX
    box('dark', 0.34, 0.34, 3.3, (x, 0.54, 0), 0.03)
    side('hull', [(-1.30, 0.40), (1.30, 0.40), (1.46, 0.52), (1.30, 0.68), (-1.30, 0.68), (-1.46, 0.52)], 0.05, s * 1.60, 0.014)
    side('band', [(-0.90, 0.46), (0.90, 0.46), (0.98, 0.54), (0.90, 0.62), (-0.90, 0.62), (-0.98, 0.54)], 0.02, s * 1.63, 0)
    box('accent', 0.012, 0.025, 1.4, (s * 1.642, 0.54, 0), 0)
    for z in (-1.12, 1.12): tube('metal', 0.045, 0.03, 8, (s * 1.635, 0.54, z), rz=pi / 2)
    # Toothed wheel at the back, a smooth one in front, and rollers between.
    m = turn((x, MID, -HALF), rz=pi / 2)
    lathe('frame', [(0.33, -0.20), (0.37, -0.17), (0.37, 0.17), (0.33, 0.20)], 24, m); lathe('hull', [(0.24, -0.29), (0.27, -0.25), (0.27, 0.25), (0.24, 0.29)], 20, m); lathe('metal', [(0.10, -0.33), (0.12, -0.30), (0.12, 0.30), (0.10, 0.33)], 12, m)
    for k in range(12): a = k * pi / 6; box('metal', 0.09, 0.07, 0.10, (x, MID + 0.385 * cos(a), -HALF + 0.385 * sin(a)), 0.015, rx=a)
    for k in range(8): a = k * pi / 4; tube('metal', 0.022, 0.62, 6, (x, MID + 0.19 * cos(a), -HALF + 0.19 * sin(a)), rz=pi / 2, e=0)
    m = turn((x, MID, HALF), rz=pi / 2)
    lathe('frame', [(0.34, -0.18), (0.385, -0.15), (0.385, 0.15), (0.34, 0.18)], 24, m); lathe('hull', [(0.22, -0.26), (0.25, -0.22), (0.25, 0.22), (0.22, 0.26)], 20, m); lathe('metal', [(0.09, -0.31), (0.10, 0.31)], 10, m)
    for i in range(6): tube('metal', 0.13, 0.42, 12, (x, 0.24, -1.25 + i * 0.5), rz=pi / 2)
    for z in (-0.7, 0.7): tube('metal', 0.09, 0.42, 10, (x, 0.86, z), rz=pi / 2)
    # Guard over the top run, a step in the middle of it.
    side('hull', [(-2.02, 1.06), (-1.86, 1.16), (-0.62, 1.16), (-0.62, 1.125), (-1.84, 1.125), (-1.99, 1.035)], 0.66, x, 0.01)
    side('hull', [(2.02, 1.06), (1.86, 1.16), (0.62, 1.16), (0.62, 1.125), (1.84, 1.125), (1.99, 1.035)], 0.66, x, 0.01)
    box('band', 0.64, 0.05, 1.20, (x, 1.13, 0), 0.01)
    for i in range(6): box('frame', 0.54, 0.02, 0.06, (x, 1.162, -0.42 + i * 0.17), 0)
    for a, b in ((-1.84, -0.66), (0.66, 1.84)): side('hull', [(a, 0.98), (b, 0.98), (b, 1.14), (a, 1.14)], 0.03, s * 1.665, 0.008); side('accent', [(a + 0.1, 1.035), (b - 0.1, 1.035), (b - 0.1, 1.06), (a + 0.1, 1.06)], 0.012, s * 1.683, 0)
    for z in (-0.5, 0.5): box('frame', 0.10, 0.28, 0.12, (x, 1.0, z), 0.012)
    # Legs of the middle frame
    for k in both: rod('band', 0.16, (s * 0.45, 0.80, k * 0.42), (s * 1.24, 0.58, k * 1.0), 8, 0.12)
box('band', 1.30, 0.42, 1.60, (0, 0.80, 0), 0.05); box('dark', 1.0, 0.16, 1.3, (0, 0.55, 0), 0.03)
lathe('frame', [(0.80, 1.00), (0.86, 1.03), (0.86, 1.13), (0.80, 1.16)], 32, turn()); lathe('metal', [(0.74, 1.14), (0.78, 1.16), (0.78, 1.21), (0.70, 1.22)], 32, turn())
for k in range(20): a = k * pi / 10; tube('metal', 0.022, 0.03, 6, (0.83 * sin(a), 1.145, 0.83 * cos(a)), e=0)
box('strip', 0.40, 0.04, 0.02, (0, 0.86, 0.81), 0)
# The skip: an open box on two arms behind the tracks. Ribs outside, a wear plate inside, and a lip where it is emptied.
for s in both: box('frame', 0.18, 0.22, 2.4, (s * 0.52, 0.80, -1.95), 0.03); rod('metal', 0.05, (s * 0.52, 0.86, -1.6), (s * 0.52, 1.12, -2.36), 8)
FLOOR, TOP, Z0, Z1 = 0.98, 1.86, -2.34, -3.86
bm = bmesh.new()   # walls that lean outwards, open on top
lo, hi = [(-0.92, Z0 - 0.12), (0.92, Z0 - 0.12), (0.92, Z1 + 0.22), (-0.92, Z1 + 0.22)], [(-1.16, Z0), (1.16, Z0), (1.16, Z1), (-1.16, Z1)]
inner = lambda pts, k: [(x - k * (1 if x > 0 else -1), z - k * (1 if z > (Z0 + Z1) / 2 else -1)) for x, z in pts]
loops = [[bm.verts.new((x, y, z)) for x, z in pts] for y, pts in ((FLOOR, lo), (TOP, hi), (TOP, inner(hi, 0.07)), (FLOOR + 0.07, inner(lo, 0.05)))]
for p, q in zip(loops, loops[1:]):
    for k in range(4): bm.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
bm.faces.new(loops[0]); bm.faces.new(loops[3]); add(bm, 'hull')
for s in both:
    for i in range(4):
        z = Z0 - 0.26 - i * 0.34; rod('band', 0.045, (s * 0.94, FLOOR + 0.02, z * 0.97 - 0.09), (s * 1.19, TOP - 0.02, z), 6)
    box('band', 0.10, 0.08, 1.62, (s * 1.17, TOP, (Z0 + Z1) / 2), 0.014); box('accent', 0.02, 0.03, 1.1, (s * 1.225, TOP, (Z0 + Z1) / 2), 0)
    box('signal', 0.20, 0.07, 0.02, (s * 0.82, 1.56, Z1 - 0.035), 0, rx=-0.24); box('dark', 0.30, 0.16, 0.03, (s * 0.82, 1.56, Z1 - 0.01), 0.008, rx=-0.24)
for z in (Z0, Z1): box('band', 2.44, 0.08, 0.10, (0, TOP, z), 0.014)
box('pale', 1.0, 0.42, 0.02, (0, 1.44, Z1 + 0.055), 0.006, rx=-0.24)

# ---------- One pad of the tracks, lying flat with its outer side down, around the middle of the chain ----------
group('pad')
box('band', 0.62, 0.035, 0.262, (0, -0.045, 0), 0.006); box('metal', 0.62, 0.05, 0.03, (0, -0.083, 0.03), 0); box('metal', 0.62, 0.03, 0.022, (0, -0.073, -0.08), 0)
for s in both: box('dark', 0.05, 0.075, 0.24, (s * 0.10, 0.005, 0), 0)

# ---------- The house ----------
group('house')
B = 1.24
prism('band', [(-1.24, -0.55), (-1.05, -1.22), (1.05, -1.22), (1.24, -0.55), (1.24, 1.38), (1.10, 1.52), (-1.10, 1.52), (-1.24, 1.38)], 0.16, turn((0, B + 0.08, 0), rx=pi / 2), 0.03)
lathe('dark', [(0.70, 1.19), (0.74, 1.30)], 28, turn(), False)

# Engine house: white panels over a dark block, a rounded weight behind.
Y0, Y1 = B + 0.16, 2.42
box('dark', 2.30, Y1 - Y0 - 0.04, 1.36, (0, (Y0 + Y1) / 2, -0.62), 0.03)
for s in both:
    side('hull', [(0.02, Y0 + 0.02), (-0.60, Y0 + 0.02), (-0.60, Y1 - 0.04), (-0.10, Y1 - 0.04), (0.02, Y1 - 0.16)], 0.05, s * 1.17, 0.014)
    side('hull', [(-0.63, Y0 + 0.02), (-1.30, Y0 + 0.02), (-1.30, Y1 - 0.16), (-1.18, Y1 - 0.04), (-0.63, Y1 - 0.04)], 0.05, s * 1.17, 0.014)
    side('dark', [(-0.70, 1.66), (-1.20, 1.66), (-1.20, 2.20), (-0.70, 2.20)], 0.02, s * 1.195, 0)
    louvres('frame', 0.46, 0.50, (s * 1.205, 1.93, -0.95), 8, pi / 2)
    side('accent', [(-0.02, 1.50), (-0.56, 1.50), (-0.56, 1.535), (-0.02, 1.535)], 0.012, s * 1.198, 0); box('metal', 0.03, 0.05, 0.12, (s * 1.20, 1.92, -0.50), 0.006)
# Weight: half a ring of plates.
arc = [math.radians(a) for a in (-62, -34, -11, 11, 34, 62)]
for i, (a, b) in enumerate(zip(arc, arc[1:])):
    g, c = 0.006, V((0, 0, -0.34))
    pts = [(r * sin(t), -(c.z - r * cos(t))) for r, t in ((1.02, a + g), (1.34, a + g), (1.34, b - g), (1.02, b - g))]
    prism('hull' if i % 2 == 0 else 'pale', pts, 0.86, turn((0, 1.86, 0), rx=-pi / 2), 0.03)
    prism('band', pts, 0.10, turn((0, 1.39, 0), rx=-pi / 2), 0.01)
box('signal', 0.30, 0.06, 0.02, (-0.60, 2.16, -1.525), 0, ry=0.50); box('signal', 0.30, 0.06, 0.02, (0.60, 2.16, -1.525), 0, ry=-0.50)
# Roof of it: two fans, a hatch, rails.
box('hull', 2.26, 0.05, 1.30, (0, Y1 - 0.005, -0.62), 0.014)
for x in (-0.62, 0.62):
    m = turn((x, Y1 + 0.015, -0.72))
    lathe('band', [(0.40, 0), (0.40, 0.06), (0.35, 0.075), (0.33, 0.03)], 22, m, False); lathe('dark', [(0.34, 0.02), (0, 0.022)], 22, m, False); ring('metal', 0.18, 0.010, 18, m @ Matrix.Translation((0, 0.055, 0)), 4)
    for k in range(6): a = k * pi / 3; rod('metal', 0.010, m @ V((0, 0.055, 0)), m @ V((0.34 * sin(a), 0.055, 0.34 * cos(a))), 4)
    lathe('metal', [(0.07, 0.03), (0.06, 0.075), (0, 0.08)], 10, m, False)
box('pale', 0.34, 0.05, 0.62, (0, Y1 + 0.035, -0.70), 0.014); box('metal', 0.14, 0.03, 0.03, (0, Y1 + 0.075, -0.46), 0)
for s in both: hose('frame', 0.02, [(s * 1.06, Y1, -0.08), (s * 1.06, Y1 + 0.24, -0.12), (s * 1.06, Y1 + 0.26, -0.70), (s * 1.06, Y1 + 0.24, -1.20), (s * 1.06, Y1, -1.24)], 6, 4)

# Cab, on the left: a dark shell with glass all round, white posts, a guard above.
CX, CW = 0.77, 0.86
cab = [(0.02, 1.42), (1.34, 1.42), (1.50, 1.62), (1.50, 1.98), (1.22, 3.06), (1.10, 3.14), (0.12, 3.14), (0.02, 3.04)]
side('dark', cab, CW - 0.06, CX, 0.02)
for s in both:
    x = CX + s * CW / 2
    side('hull', [(0.02, 1.42), (1.34, 1.42), (1.50, 1.62), (1.50, 1.80), (0.02, 1.80)], 0.05, x, 0.012)
    side('hull', [(0.02, 1.82), (0.12, 1.82), (0.12, 3.02), (0.04, 3.02)], 0.05, x, 0.008); side('hull', [(0.62, 1.82), (0.68, 1.82), (0.68, 2.98), (0.62, 2.98)], 0.05, x, 0.006)
    side('hull', [(1.47, 1.82), (1.52, 1.82), (1.52, 1.98), (1.235, 3.06), (1.18, 3.06), (1.46, 1.97)], 0.06, x, 0.006); side('hull', [(0.03, 3.00), (1.22, 3.00), (1.24, 3.06), (1.11, 3.15), (0.11, 3.15), (0.03, 3.07)], 0.05, x, 0.010)
    side('glass', [(0.14, 1.84), (0.60, 1.84), (0.60, 2.97), (0.14, 2.97)], 0.012, x - s * 0.004, 0); side('glass', [(0.70, 1.84), (1.44, 1.84), (1.44, 1.97), (1.175, 2.97), (0.70, 2.97)], 0.012, x - s * 0.004, 0)
x0, x1, M = CX - CW / 2 + 0.03, CX + CW / 2 - 0.03, (CX, 2.2, 0.6)
front = [V((x0, 1.98, 1.50)), V((x1, 1.98, 1.50)), V((x1, 3.06, 1.22)), V((x0, 3.06, 1.22))]
plate('glass', front, cut(0.02, 0.02, 0.98, 0.95, 0.03, 0.03), 0.012, 0.006, mid=M); plate('band', front, rect(0, 0.95, 1, 1.0), 0.04, 0, mid=M); plate('frame', front, rect(0.485, 0.0, 0.515, 0.95), 0.03, 0, mid=M)
knee = [V((x0, 1.62, 1.50)), V((x1, 1.62, 1.50)), V((x1, 1.98, 1.50)), V((x0, 1.98, 1.50))]
plate('glass', knee, cut(0.03, 0.08, 0.97, 0.92, 0.03, 0.06), 0.012, 0.006, mid=M); plate('hull', [V((x0, 1.42, 1.34)), V((x1, 1.42, 1.34)), V((x1, 1.62, 1.50)), V((x0, 1.62, 1.50))], rect(0, 0.02, 1, 0.98), 0.03, mid=M)
box('hull', CW, 0.05, 1.06, (CX, 3.155, 0.60), 0.012); box('band', CW - 0.24, 0.05, 0.66, (CX, 3.195, 0.52), 0.012)
prism('hull', [(-0.45, 0), (0.45, 0), (0.40, 0.09), (-0.40, 0.09)], 0.22, turn((CX, 3.10, 1.27)), 0.014)
for i in range(4): box('metal', 0.15, 0.09, 0.05, (CX - 0.285 + i * 0.19, 3.225, 1.30), 0.008); box('lamp', 0.12, 0.06, 0.014, (CX - 0.285 + i * 0.19, 3.225, 1.33), 0)
tube('frame', 0.07, 0.05, 12, (CX + 0.2, 3.24, 0.3)); tube('signal', 0.055, 0.10, 12, (CX + 0.2, 3.31, 0.3)); rod('dark', 0.014, (CX - 0.28, 3.2, 0.2), (CX - 0.28, 3.98, 0.12), 5, 0.006)
hose('metal', 0.016, [(1.235, 1.62, 0.02), (1.30, 1.66, 0.0), (1.30, 2.70, 0.0), (1.235, 2.74, 0.02)], 6, 3); box('frame', 0.26, 0.04, 0.40, (1.32, 1.30, 0.45), 0.01)
for z in (0.32, 0.58): box('dark', 0.04, 0.10, 0.04, (1.24, 1.32, z), 0)

# On the right: a tank, a locker and lamps, low enough to see over.
side('dark', [(0.04, 1.42), (1.36, 1.42), (1.36, 1.74), (1.20, 1.96), (0.04, 1.96)], 0.66, -0.82, 0.02)
side('hull', [(0.04, 1.42), (0.66, 1.42), (0.66, 1.98), (0.04, 1.98)], 0.05, -1.165, 0.012); side('hull', [(0.69, 1.42), (1.38, 1.42), (1.38, 1.75), (1.21, 1.98), (0.69, 1.98)], 0.05, -1.165, 0.012)
box('hull', 0.68, 0.04, 0.62, (-0.82, 1.975, 0.36), 0.012); box('pale', 0.68, 0.04, 0.50, (-0.82, 1.975, 0.945), 0.012); box('accent', 0.02, 0.03, 0.44, (-1.195, 1.60, 0.36), 0)
for x in (-1.0, -0.64): box('metal', 0.22, 0.13, 0.05, (x, 1.58, 1.375), 0.012); box('lamp', 0.17, 0.08, 0.014, (x, 1.58, 1.405), 0)
tube('metal', 0.07, 0.06, 12, (-0.98, 2.02, 0.22)); tube('accent', 0.05, 0.03, 12, (-0.98, 2.06, 0.22))
hose('frame', 0.02, [(-1.10, 1.98, 0.10), (-1.10, 2.32, 0.14), (-1.10, 2.34, 0.70), (-1.10, 2.32, 1.12), (-1.10, 1.92, 1.20)], 6, 4)
# Feet the boom hangs in, and hoses up to it.
PX, PY, PZ = -0.12, 1.88, 0.92
for s in both:
    side('band', [(0.16, 1.40), (1.36, 1.40), (1.38, 1.62), (1.06, 1.98), (0.98, 2.06), (0.86, 2.06), (0.74, 1.94)], 0.08, PX + s * 0.27, 0.016)
    tube('metal', 0.10, 0.06, 14, (PX + s * 0.33, PY, PZ), rz=pi / 2); tube('metal', 0.075, 0.06, 12, (PX + s * 0.33, 1.52, 1.27), rz=pi / 2)
box('band', 0.62, 0.10, 0.9, (PX, 1.44, 0.75), 0.02)
for i, p in enumerate(('dark', 'accent', 'dark')): hose(p, 0.024, [(PX - 0.06 + i * 0.06, 1.62, 0.02), (PX - 0.06 + i * 0.06, 2.05, 0.18), (PX - 0.06 + i * 0.06, 2.28, 0.55), (PX - 0.06 + i * 0.06, 2.12, 0.95)], 6, 5)

# ---------- Arm. Each part starts at its own pin and points along z ----------
def beam(paint, line, thick, wide, r=0.016):
    """A bent beam seen from the side: [z, y, height] along it."""
    up = [(z, y + h / 2) for z, y, h in line]; down = [(z, y - h / 2) for z, y, h in reversed(line)]
    side(paint, up + down, wide, 0, r)

group('boom')
line = [(-0.12, 0.0, 0.26), (0.55, 0.30, 0.42), (1.35, 0.56, 0.48), (2.05, 0.42, 0.38), (2.95, 0.02, 0.24)]
beam('band', line, 0, 0.26); beam('hull', [(z, y, h * 1.0) for z, y, h in line[1:4]] , 0, 0.30)
for s in both:
    side('hull', [(0.22, 0.03), (0.98, 0.24), (1.35, 0.33), (1.86, 0.27), (2.50, 0.08), (2.60, 0.24), (2.02, 0.55), (1.38, 0.75), (0.92, 0.68), (0.20, 0.30)], 0.035, s * 0.160, 0.010)
    side('band', [(0.62, 0.32), (1.32, 0.47), (1.90, 0.37), (1.96, 0.45), (1.34, 0.61), (0.66, 0.46)], 0.012, s * 0.181, 0)
    side('accent', [(2.12, 0.30), (2.44, 0.155), (2.46, 0.19), (2.14, 0.335)], 0.012, s * 0.181, 0)
    tube('metal', 0.075, 0.05, 12, (s * 0.20, 0.47, 1.42), rz=pi / 2)
    hose('dark', 0.022, [(s * 0.06, 0.24, 0.05), (s * 0.06, 0.66, 0.70), (s * 0.06, 0.88, 1.36), (s * 0.06, 0.72, 2.02), (s * 0.06, 0.30, 2.85)], 6, 6)
for p, w in (((0, 0, 0), 0.50), ((0, 0.02, 2.95), 0.42)): tube('metal', 0.09, w, 14, p, rz=pi / 2); tube('accent', 0.055, w + 0.03, 10, p, rz=pi / 2, e=0)
for s in both: side('band', [(1.22, 0.74), (1.62, 0.70), (1.52, 0.93), (1.38, 0.95)], 0.04, s * 0.09, 0.008)   # where the ram of the stick sits
tube('metal', 0.045, 0.28, 10, (0, 0.88, 1.45), rz=pi / 2)
box('metal', 0.20, 0.10, 0.09, (0, 0.22, 1.60), 0.01, rx=0.4); box('lamp', 0.15, 0.06, 0.014, (0, 0.20, 1.65), 0, rx=0.4)

group('stick')
st = [(-0.52, 0.12, 0.16), (-0.08, 0.10, 0.36), (0.50, 0.08, 0.30), (1.62, 0.0, 0.18)]
beam('band', st, 0, 0.20)
for s in both:
    side('hull', [(-0.20, 0.02), (0.02, -0.06), (0.52, -0.04), (1.40, -0.06), (1.44, 0.07), (0.52, 0.21), (-0.02, 0.26), (-0.22, 0.20)], 0.03, s * 0.112, 0.008)
    side('accent', [(0.62, 0.05), (1.22, -0.005), (1.23, 0.025), (0.63, 0.085)], 0.012, s * 0.131, 0)
for p, w in (((0, 0, 0), 0.30), ((0, 0, 1.62), 0.36), ((0, 0.12, -0.52), 0.30)): tube('metal', 0.075, w, 12, p, rz=pi / 2); tube('accent', 0.045, w + 0.025, 10, p, rz=pi / 2, e=0)
for s in both: side('band', [(0.18, 0.20), (0.50, 0.17), (0.42, 0.36), (0.28, 0.38)], 0.03, s * 0.07, 0.006)
tube('metal', 0.04, 0.22, 10, (0, 0.32, 0.35), rz=pi / 2)

# The bucket hangs below its pin and opens towards the machine, that is towards -z.
group('bucket')
W = 0.52
out_ = [(-0.10, 0.02), (0.14, 0.05), (0.40, -0.12), (0.50, -0.42), (0.38, -0.72), (0.08, -0.90), (-0.30, -0.93)]
bm = bmesh.new()
shell = [[bm.verts.new((s * W, y, z)) for z, y in out_] for s in both]
ins = [[bm.verts.new((s * (W - 0.03), y * 0.93 - 0.02, z * 0.90 - 0.02)) for z, y in out_] for s in both]
for k in range(len(out_) - 1):
    bm.faces.new((shell[0][k], shell[0][k + 1], shell[1][k + 1], shell[1][k])); bm.faces.new((ins[0][k], ins[0][k + 1], ins[1][k + 1], ins[1][k]))
for e in (0, -1): bm.faces.new((shell[0][e], shell[1][e], ins[1][e], ins[0][e]))
for i, s in enumerate(both):
    bm.faces.new(shell[i]); bm.faces.new(ins[i])
add(bm, 'band')
for s in both:
    side('hull', [(-0.06, -0.02), (0.13, 0.01), (0.36, -0.14), (0.45, -0.42), (0.34, -0.69), (0.06, -0.85), (-0.26, -0.88), (-0.24, -0.78), (0.02, -0.70), (0.20, -0.45), (0.10, -0.20), (-0.05, -0.12)], 0.035, s * (W + 0.012), 0.008)
    side('metal', [(-0.34, -0.96), (-0.24, -0.97), (-0.02, -0.12), (-0.10, -0.10)], 0.04, s * (W - 0.01), 0.006)
    side('band', [(-0.14, -0.10), (0.18, -0.10), (0.22, 0.08), (0.12, 0.30), (0.02, 0.30), (-0.10, 0.08)], 0.05, s * 0.20, 0.010)
box('hull', 0.90, 0.28, 0.03, (0, -0.28, 0.46), 0.008, rx=-0.33); box('accent', 0.90, 0.03, 0.012, (0, -0.16, 0.435), 0, rx=-0.5)
box('metal', 1.10, 0.05, 0.14, (0, -0.935, -0.32), 0.012)
for i in range(5): prism('drill', [(-0.045, 0), (0.045, 0), (0.022, 0.24), (-0.022, 0.24)], 0.06, turn((-0.44 + i * 0.22, -0.945, -0.36), rx=-pi / 2), 0.01)
tube('metal', 0.075, 0.46, 12, (0, 0, 0), rz=pi / 2); tube('metal', 0.05, 0.46, 10, (0, 0.24, 0.07), rz=pi / 2); tube('accent', 0.045, 0.49, 10, (0, 0, 0), rz=pi / 2, e=0)

# ---------- A ram: the barrel from its lower eye, the rod from its upper eye, both along z ----------
group('barrel')
m = turn(rx=pi / 2)
lathe('dark', [(0.05, 0.02), (0.075, 0.05), (0.075, 0.90), (0.06, 0.93)], 12, m); lathe('band', [(0.085, 0.86), (0.085, 0.95), (0.05, 0.96)], 12, m); tube('metal', 0.075, 0.10, 10, (0, 0, 0), rz=pi / 2); hose('dark', 0.013, [(0.05, 0.075, 0.10), (0.03, 0.105, 0.2), (0.03, 0.105, 0.75), (0.02, 0.08, 0.84)], 5, 3)
group('rod')
lathe('metal', [(0.036, 0.03), (0.036, 1.0)], 10, turn(rx=-pi / 2)); tube('metal', 0.062, 0.09, 10, (0, 0, 0), rz=pi / 2)

finish(sys.argv[1])
