# Models the light rover in Blender: an open two-seater with a roll cage, a solar roof and a small deck behind.
# Run: v/bin/python tools/blender/light.py src/scans/light.bin   (see kit.py)
from kit import *

WX, WZ, R = 0.80, 1.00, 0.44  # where the wheels are, and how large

group('body')
# Frame: two rails, cross pieces, a flat battery under the floor.
for s in both:
    box('frame', 0.09, 0.13, 2.72, (s * 0.40, 0.50, 0), 0.018)
    box('metal', 0.05, 0.05, 1.10, (s * 0.60, 0.47, 0.08), 0.01)
for z in (-1.28, -0.62, 0.62, 1.28): box('frame', 0.86, 0.08, 0.10, (0, 0.50, z), 0.015)
box('dark', 0.68, 0.16, 1.10, (0, 0.44, 0.02), 0.03)
for i in range(6): box('band', 0.70, 0.17, 0.05, (0, 0.44, -0.42 + i * 0.176), 0.008)
# Floor and sills. The way in is low and open on both sides.
box('band', 1.26, 0.05, 1.42, (0, 0.585, 0.06), 0.012)
for i in range(7): box('dark', 1.02, 0.014, 0.05, (0, 0.617, 0.20 + i * 0.075), 0)
for s in both:
    side('hull', [(-0.50, 0.47), (0.48, 0.47), (0.56, 0.56), (0.56, 0.64), (-0.42, 0.64), (-0.50, 0.72)], 0.07, s * 0.645, 0.014)
    side('accent', [(-0.36, 0.53), (0.36, 0.53), (0.39, 0.565), (-0.36, 0.565)], 0.02, s * 0.679, 0)
    box('strip', 0.012, 0.018, 0.56, (s * 0.684, 0.605, 0.04), 0)

# Nose: a folded shell over a dark core, a wide lamp with a brow, a bumper of tube.
CORE = [(0.70, 0.52), (1.40, 0.52), (1.49, 0.64), (1.45, 0.80), (1.02, 1.02), (0.74, 1.08)]
side('dark', CORE, 0.92, 0, 0.02)
low, high = [(-0.44, 0.80, 1.462), (0.44, 0.80, 1.462)], [(-0.47, 1.03, 1.03), (0.47, 1.03, 1.03)]
bonnet = [V(low[1]), V(low[0]), V(high[0]), V(high[1])]
M = (0, 0.7, 0.9)
plate('hull', bonnet, cut(0.0, 0.0, 0.31, 1.0, 0.03, 0.08), 0.035, mid=M); plate('hull', bonnet, cut(0.69, 0.0, 1.0, 1.0, 0.03, 0.08), 0.035, mid=M)
plate('pale', bonnet, cut(0.33, 0.0, 0.67, 1.0, 0.02, 0.06), 0.045, mid=M); plate('accent', bonnet, rect(0.47, 0.10, 0.53, 0.55), 0.05, 0, mid=M)
for i in range(4): plate('dark', bonnet, rect(0.06, 0.40 + i * 0.12, 0.25, 0.45 + i * 0.12), 0.039, 0, mid=M)
face0 = [V((0.45, 0.60, 1.485)), V((-0.45, 0.60, 1.485)), V((-0.45, 0.79, 1.455)), V((0.45, 0.79, 1.455))]
plate('hull', face0, cut(0.30, 0.0, 0.70, 1.0, 0.03, 0.15), 0.03, mid=M)
for i in range(3): plate('dark', face0, rect(0.36, 0.2 + i * 0.22, 0.64, 0.3 + i * 0.22), 0.034, 0, mid=M)
for s in both:
    m = turn((s * 0.315, 0.695, 1.475), rx=pi / 2 - 0.15)
    lathe('band', [(0.125, -0.05), (0.135, 0.02), (0.118, 0.045), (0.098, 0.022)], 18, m, False)
    lathe('lamp', [(0.10, 0.016), (0.05, 0.032), (0, 0.036)], 18, m, False)
    side('hull', [(0.74, 0.55), (1.38, 0.55), (1.44, 0.63), (1.41, 0.78), (1.00, 0.985), (0.74, 1.04)], 0.035, s * 0.475, 0.012)
    side('band', [(0.86, 0.66), (1.24, 0.66), (1.24, 0.74), (0.98, 0.86), (0.86, 0.86)], 0.012, s * 0.496, 0)
    hose('frame', 0.028, [(s * 0.30, 0.50, 1.34), (s * 0.30, 0.50, 1.58), (s * 0.34, 0.58, 1.63), (s * 0.34, 0.80, 1.60), (s * 0.30, 0.86, 1.50)], 7, 4)
rod('frame', 0.028, (-0.34, 0.60, 1.63), (0.34, 0.60, 1.63), 7); rod('frame', 0.022, (-0.34, 0.76, 1.61), (0.34, 0.76, 1.61), 7)
hose('accent', 0.02, [(-0.06, 0.60, 1.65), (-0.06, 0.60, 1.72), (0.06, 0.60, 1.72), (0.06, 0.60, 1.65)], 6, 3)

# Dashboard, two screens, the wheel on its column, a lever and two pedals.
side('band', [(0.60, 0.98), (0.80, 0.86), (0.86, 1.06), (0.76, 1.17), (0.66, 1.15)], 1.10, 0, 0.018)
side('hull', [(0.66, 1.155), (0.77, 1.178), (0.90, 1.05), (0.92, 1.075), (0.78, 1.215), (0.66, 1.19)], 1.16, 0, 0.008)
for x, w in ((0.32, 0.22), (0.0, 0.30)): box('dark', w, 0.13, 0.03, (x, 1.075, 0.622), 0.008, rx=0.35); box('screen', w - 0.04, 0.095, 0.01, (x, 1.078, 0.606), 0, rx=0.35)
for i in range(4): box('accent' if i == 1 else 'metal', 0.03, 0.03, 0.02, (-0.24 - i * 0.06, 1.08, 0.612), 0, rx=0.35)
rod('dark', 0.028, (0.32, 0.92, 0.70), (0.32, 1.14, 0.42), 8)
w = turn((0.32, 1.155, 0.40), rx=-0.95)
ring('dark', 0.165, 0.018, 22, w); lathe('metal', [(0.05, -0.02), (0.05, 0.015), (0, 0.02)], 12, w)
for a in (0, 2.1, 4.2): rod('metal', 0.011, w @ V((0, 0, 0)), w @ V((0.16 * sin(a), 0, 0.16 * cos(a))), 5)
for x in (0.24, 0.40): box('metal', 0.08, 0.13, 0.02, (x, 0.70, 0.70), 0.006, rx=-0.5)
rod('metal', 0.014, (0.0, 0.62, 0.22), (0.0, 0.93, 0.28), 6); tube('accent', 0.026, 0.07, 8, (0, 0.95, 0.285))

# Two seats on a box, made for a suit with a pack on its back.
box('hull', 1.16, 0.20, 0.50, (0, 0.71, -0.26), 0.02); box('band', 0.98, 0.10, 0.02, (0, 0.71, -0.002), 0.005)
for s in both:
    x = s * 0.32
    box('dark', 0.46, 0.10, 0.50, (x, 0.855, -0.22), 0.03)
    for k in both: box('cloth', 0.07, 0.10, 0.46, (x + k * 0.215, 0.895, -0.22), 0.025)
    box('cloth', 0.34, 0.045, 0.44, (x, 0.905, -0.21), 0.016)
    for k in both: box('dark', 0.09, 0.56, 0.09, (x + k * 0.20, 1.20, -0.535), 0.025, rx=-0.12)
    box('band', 0.36, 0.52, 0.04, (x, 1.20, -0.60), 0.012, rx=-0.12); box('cloth', 0.30, 0.10, 0.09, (x, 1.51, -0.58), 0.025, rx=-0.12)
    for k in both: box('accent', 0.035, 0.40, 0.012, (x + k * 0.10, 1.22, -0.572), 0, rx=-0.12)

# Roll cage and roof.
for s in both:
    front, knee, back, foot = (s * 0.56, 1.02, 0.80), (s * 0.55, 2.13, 0.42), (s * 0.55, 2.17, -0.66), (s * 0.60, 0.80, -0.84)
    rod('frame', 0.034, front, knee, 9); rod('frame', 0.034, knee, back, 9); rod('frame', 0.034, back, foot, 9)
    rod('frame', 0.024, (s * 0.575, 1.52, -0.747), (s * 0.55, 2.15, -0.12), 7)
    for q in (knee, back): tube('metal', 0.045, 0.07, 9, q, rz=pi / 2)
    tube('metal', 0.052, 0.05, 10, front); tube('metal', 0.052, 0.05, 10, foot)
    hose('accent', 0.017, [(s * 0.60, 1.18, 0.74), (s * 0.66, 1.26, 0.72), (s * 0.63, 1.62, 0.60), (s * 0.57, 1.68, 0.57)], 6, 3)
    # Roof edges
    side('hull', [(-0.86, 2.20), (0.54, 2.17), (0.66, 2.12), (0.66, 2.17), (0.56, 2.245), (-0.80, 2.275), (-0.86, 2.24)], 0.09, s * 0.62, 0.012)
for z in (0.42, -0.66): rod('frame', 0.028, (-0.55, 2.14, z), (0.55, 2.14, z), 7)
rod('frame', 0.028, (-0.59, 1.45, -0.757), (0.59, 1.45, -0.757), 7)
prism('band', [(-0.60, 0), (0.60, 0), (0.60, 0.035), (-0.60, 0.035)], 1.40, turn((0, 2.195, -0.15), rx=0.02), 0.006)
for i in range(3):
    for j in range(4): box('glass', 0.355, 0.014, 0.31, (-0.375 + i * 0.375, 2.243 - (j - 1.5) * 0.0066, -0.645 + j * 0.33), 0, rx=0.02)
prism('hull', [(-0.62, 0), (0.62, 0), (0.56, 0.085), (-0.56, 0.085)], 0.12, turn((0, 2.145, 0.60)), 0.012)
box('dark', 0.86, 0.055, 0.03, (0, 2.185, 0.662), 0.006)
for i in range(4): box('lamp', 0.17, 0.032, 0.012, (-0.30 + i * 0.20, 2.185, 0.682), 0)
prism('hull', [(-0.62, 0), (0.62, 0), (0.62, 0.07), (-0.62, 0.07)], 0.07, turn((0, 2.205, -0.86)), 0.01); box('signal', 0.42, 0.025, 0.012, (0, 2.24, -0.90), 0)
rod('dark', 0.013, (-0.50, 2.27, -0.74), (-0.52, 3.00, -0.84), 5, 0.005); tube('metal', 0.03, 0.07, 8, (-0.50, 2.30, -0.74)); box('signal', 0.035, 0.05, 0.035, (-0.52, 3.01, -0.84), 0.008)
lathe('hull', [(0.10, 0), (0.10, 0.05), (0.075, 0.075), (0, 0.085)], 16, turn((0.42, 2.265, -0.70)))

# Deck behind: low sides, a tailgate, a case, two bottles and a pick-hammer strapped in.
box('band', 1.16, 0.07, 0.86, (0, 0.80, -1.08), 0.012)
for i in range(6): box('frame', 1.02, 0.02, 0.05, (0, 0.843, -0.74 - i * 0.135), 0)
for s in both:
    side('hull', [(-1.50, 0.74), (-0.66, 0.74), (-0.66, 1.08), (-0.78, 1.08), (-0.90, 1.00), (-1.46, 1.00), (-1.50, 0.96)], 0.05, s * 0.595, 0.012)
    side('pale', [(-1.42, 0.82), (-0.96, 0.82), (-0.96, 0.94), (-1.42, 0.94)], 0.012, s * 0.624, 0)
    hose('frame', 0.018, [(s * 0.58, 1.00, -0.95), (s * 0.58, 1.10, -1.00), (s * 0.58, 1.10, -1.38), (s * 0.58, 1.00, -1.44)], 6, 3)
prism('hull', [(-0.62, 0.72), (0.62, 0.72), (0.62, 0.95), (0.57, 1.0), (-0.57, 1.0), (-0.62, 0.95)], 0.05, turn((0, 0, -1.515)), 0.012)
box('dark', 0.56, 0.15, 0.016, (0, 0.865, -1.545), 0.004)
for s in both: box('signal', 0.14, 0.045, 0.014, (s * 0.47, 0.90, -1.546), 0); box('lamp', 0.14, 0.022, 0.014, (s * 0.47, 0.845, -1.546), 0)
box('frame', 0.90, 0.10, 0.06, (0, 0.60, -1.50), 0.015); tube('metal', 0.03, 0.10, 8, (0, 0.60, -1.57), rx=pi / 2)
def case(x, y, z, w, h, d, paint):
    box('dark', w - 0.03, h - 0.03, d - 0.03, (x, y, z), 0)
    for sx in both:
        for sz in both: box(paint, 0.09, h, 0.09, (x + sx * (w / 2 - 0.045), y, z + sz * (d / 2 - 0.045)), 0.014)
    box(paint, w - 0.20, h - 0.05, d - 0.015, (x, y, z), 0.01); box(paint, w - 0.015, h - 0.05, d - 0.20, (x, y, z), 0.01); box(paint, w - 0.02, 0.03, d - 0.02, (x, y + h / 2 - 0.02, z), 0.008)
    box('accent', 0.03, 0.015, d - 0.01, (x, y + h / 2 - 0.004, z), 0)
case(-0.26, 1.04, -1.12, 0.54, 0.38, 0.60, 'hull')
for z in (-0.92, -1.32):
    for k, x in enumerate((0.17, 0.42)):
        lathe('gold' if k else 'metal', [(0, -0.17), (0.07, -0.165), (0.10, -0.12), (0.10, 0.14), (0.05, 0.19), (0.03, 0.20), (0.03, 0.24), (0, 0.24)], 14, turn((x, 1.03, z)))
        for y in (0.95, 1.11): lathe('dark', [(0.104, -0.015), (0.108, 0), (0.104, 0.015)], 14, turn((x, y, z)), False)

# Corners: two arms, a spring over a damper, a drive shaft and a mudguard of flat plates.
for s in both:
    for z in (-WZ, WZ):
        for dz in (-0.13, 0.13): rod('metal', 0.018, (s * 0.40, 0.46, z + dz), (s * 0.64, 0.38, z + dz * 0.3), 6); rod('metal', 0.015, (s * 0.42, 0.62, z + dz), (s * 0.64, 0.54, z + dz * 0.3), 6)
        box('frame', 0.05, 0.24, 0.10, (s * 0.645, 0.46, z), 0.012); rod('dark', 0.024, (s * 0.2, 0.5, z), (s * 0.66, R, z), 7)
        rod('metal', 0.016, (s * 0.60, 0.42, z + 0.07), (s * 0.46, 0.84, z + 0.07), 6); coil('accent', 0.042, 0.009, (s * 0.59, 0.45, z + 0.07), (s * 0.49, 0.75, z + 0.07), 5)
        steps = [math.radians(a) for a in (22, 55, 82, 108, 134, 162)]
        for i, (a, b) in enumerate(zip(steps, steps[1:])):
            for r0, r1, wide, x, paint in ((0.545, 0.585, 0.40, 0.83, 'hull' if i != 2 else 'pale'), (0.527, 0.547, 0.36, 0.825, 'dark')):
                g = 0.012 if paint != 'dark' else -0.002
                prism(paint, [(-(z + r * cos(t)), R + r * sin(t)) for r, t in ((r0, a + g), (r1, a + g), (r1, b - g), (r0, b - g))], wide, turn((s * x, 0, 0), ry=pi / 2), 0.008 if paint != 'dark' else 0)
        for dz in (-0.2, 0.2): rod('frame', 0.016, (s * 0.42, 0.62, z + dz), (s * 0.70, 0.96, z + dz), 6)

group('wheel')
axle = turn(rz=pi / 2)
lathe('tyre', [(0.365, -0.15), (0.40, -0.165), (0.425, -0.12), (0.432, 0), (0.425, 0.12), (0.40, 0.165), (0.365, 0.15), (0.36, 0), (0.365, -0.15)], 26, axle, False)
for i in range(18):
    for s in both:
        t = (i + (0.5 if s > 0 else 0)) / 18 * 2 * pi
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((0.17, 0.035, 0.055, 1)))
        for v in bm.verts:
            if v.co.y > 0: v.co.z *= 0.6
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.9], context='FACES_ONLY')
        bm.transform(Matrix.Rotation(t, 4, 'X') @ Matrix.Translation((s * 0.08, 0.437, 0)) @ Matrix.Rotation(s * 0.4, 4, 'Y')); raw(bm, 'tyre')
for i in range(11):  # springy spokes in place of air
    t = i / 11 * 2 * pi
    bm, rows = bmesh.new(), []
    for k in range(4):
        r, a = 0.20 + 0.165 * k / 3, t + 0.30 * sin(k / 3 * pi)
        rows.append([bm.verts.new((x, r * cos(a + o), r * sin(a + o))) for x, o in ((-0.13, -0.011 / r), (0.13, -0.011 / r), (0.13, 0.011 / r), (-0.13, 0.011 / r))])
    for p, q in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
    add(bm, 'band')
lathe('frame', [(0.16, -0.145), (0.21, -0.135), (0.21, 0.135), (0.16, 0.145)], 18, axle)
for s in both:
    m = Matrix.Diagonal((s, 1, 1, 1)) @ turn(rz=-pi / 2)
    lathe('hull', [(0.19, 0.14), (0.18, 0.165), (0.12, 0.155), (0.10, 0.13)], 18, m, False); lathe('dark', [(0.105, 0.135), (0, 0.14)], 12, m, False); lathe('metal', [(0.06, 0.135), (0.05, 0.18), (0, 0.185)], 10, m, False); lathe('accent', [(0.193, 0.145), (0.203, 0.148), (0.203, 0.138)], 18, m, False)

finish(sys.argv[1])
