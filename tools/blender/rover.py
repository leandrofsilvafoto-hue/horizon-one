# Models the rover in Blender: armour plates over a dark hull, chassis, springs, airless wheels, drill arm and cargo.
# Needs Blender as a Python module: python -m venv v && v/bin/pip install bpy numpy, then: v/bin/python tools/blender/rover.py src/scans/rover.bin
# Places are the game's: x to the side, y up, z forward, metres, with the ground at 0. Colours and finishes are in src/rover.ts, in the order of PAINTS.
import gzip, math, struct, sys
from pathlib import Path
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector as V

PAINTS = ['hull', 'pale', 'dark', 'band', 'frame', 'metal', 'accent', 'glass', 'lamp', 'strip', 'signal', 'tyre', 'drill', 'gold', 'cloth', 'screen']
sin, cos, pi = math.sin, math.cos, math.pi
groups = {}
now = None

def group(name):
    global now
    now = groups[name] = []

def add(bm, paint, m=None):
    if m: bm.transform(m)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    now.append((bm, PAINTS.index(paint)))

def turn(at=(0, 0, 0), rx=0, ry=0, rz=0):
    return Matrix.Translation(V(at)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')

def chamfer(bm, r, sharper=0.5):
    if r <= 0: return
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > sharper]
    bmesh.ops.bevel(bm, geom=edges, offset=r, segments=1, affect='EDGES', clamp_overlap=True, profile=0.5)

def box(paint, w, h, d, at, r=None, rx=0, ry=0, rz=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((w, h, d, 1)))
    thin = min(w, h, d)
    chamfer(bm, (min(0.025, thin * 0.22) if thin > 0.07 else 0) if r is None else r)
    add(bm, paint, turn(at, rx, ry, rz))

def prism(paint, points, thick, m, r=0.02):
    """A flat outline in x and y, made thick along z, then put in place."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y, -thick / 2)) for x, y in points]
    b = [bm.verts.new((x, y, thick / 2)) for x, y in points]
    bm.faces.new(a); bm.faces.new(b)
    for i in range(len(a)): bm.faces.new((a[i], a[i - 1], b[i - 1], b[i]))
    chamfer(bm, r, 0.35)
    add(bm, paint, m)

def side(paint, points, thick, x, r=0.02):
    """An outline of [z, y] points standing upright along the rover, at x."""
    prism(paint, [(-z, y) for z, y in points], thick, turn((x, 0, 0), ry=pi / 2), r)

def lathe(paint, points, n, m, caps=True, start=0):
    """[radius, height] points turned around y."""
    bm = bmesh.new()
    rings = [[bm.verts.new((r * sin(start + k / n * 2 * pi), y, r * cos(start + k / n * 2 * pi))) for k in range(n)] if r > 1e-5 else [bm.verts.new((0, y, 0))] for r, y in points]
    for p, q in zip(rings, rings[1:]):
        for k in range(n):
            f = [p[k % len(p)], p[(k + 1) % len(p)], q[(k + 1) % len(q)], q[k % len(q)]]
            f = list(dict.fromkeys(f))
            if len(f) > 2: bm.faces.new(f)
    if caps:
        for ring in (rings[0], rings[-1]):
            if len(ring) > 2: bm.faces.new(ring)
    add(bm, paint, m)

def tube(paint, r, h, n, at, rx=0, ry=0, rz=0, top=None, e=None):
    t = r if top is None else top
    e = min(0.02, h * 0.2, min(r, t) * 0.25) if e is None else e
    lathe(paint, [(r - e, -h / 2), (r, -h / 2 + e), (t, h / 2 - e), (t - e, h / 2)] if e > 0.004 else [(r, -h / 2), (t, h / 2)], n, turn(at, rx, ry, rz))

def rod(paint, r, a, b, n=8, top=None):
    a, b = V(a), V(b)
    way = b - a
    lathe(paint, [(r, 0), (r if top is None else top, way.length)], n, Matrix.Translation(a) @ V((0, 1, 0)).rotation_difference(way).to_matrix().to_4x4())

def hose(paint, r, points, n=6, steps=5):
    """A bent hose through some places."""
    p = [V(q) for q in points]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    line = []
    for i in range(1, len(p) - 2):
        for s in range(steps + (i == len(p) - 3)):
            t = s / steps
            line.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    bm = bmesh.new()
    rings, up = [], V((0.3, 1, 0.2)).normalized()
    for i, q in enumerate(line):
        way = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        u = (up - way * up.dot(way)).normalized(); up = u; v = way.cross(u)
        rings.append([bm.verts.new(q + (u * cos(k / n * 2 * pi) + v * sin(k / n * 2 * pi)) * r) for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    add(bm, paint)

def coil(paint, r, wire, a, b, turns):
    a, b = V(a), V(b)
    m = Matrix.Translation(a) @ V((0, 1, 0)).rotation_difference(b - a).to_matrix().to_4x4()
    n = turns * 8
    hose(paint, wire, [m @ V((r * sin(i / 8 * 2 * pi), (b - a).length * i / n, r * cos(i / 8 * 2 * pi))) for i in range(n + 1)], 4, 1)

def plate(paint, patch, outline, thick, r=0.012, lift=0.0):
    """Armour on a hull face. patch: its four corners (low left, low right, high right, high left). outline: places on it, 0 to 1 both ways."""
    a, b, c, d = patch
    on = [a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v for u, v in outline]
    way = V((0, 0, 0))
    for i in range(len(on)): way += on[i - 1].cross(on[i])
    way.normalize()
    if way.dot(sum(on, V((0, 0, 0))) / len(on) - V((0, 2.2, 1.2))) < 0: way = -way
    bm = bmesh.new()
    low = [bm.verts.new(p + way * (lift - 0.02)) for p in on]
    high = [bm.verts.new(p + way * (lift + thick)) for p in on]
    bm.faces.new(low); top = bm.faces.new(high)
    for i in range(len(on)): bm.faces.new((low[i], low[i - 1], high[i - 1], high[i]))
    if r: bmesh.ops.bevel(bm, geom=list(top.edges), offset=r, segments=1, affect='EDGES', clamp_overlap=True)
    add(bm, paint)

rect = lambda u0, v0, u1, v1: [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
def cut(u0, v0, u1, v1, c, k):
    """A rectangle with its corners cut off: c across, k up."""
    return [(u0 + c, v0), (u1 - c, v0), (u1, v0 + k), (u1, v1 - k), (u1 - c, v1), (u0 + c, v1), (u0, v1 - k), (u0, v0 + k)]
both = (-1, 1)

# ---------- Body ----------
group('body')
# The cab is a stack of rings. Each has a front corner, a side corner and a back corner, mirrored.
RINGS = [
    (1.42, (0.62, 2.92), (1.14, 2.55), (1.14, 0.12)),
    (1.80, (0.68, 3.24), (1.22, 2.84), (1.22, 0.06)),
    (2.20, (0.68, 3.14), (1.22, 2.72), (1.22, 0.06)),
    (3.00, (0.56, 2.30), (1.00, 1.88), (1.02, 0.22)),
    (3.20, (0.46, 2.02), (0.86, 1.62), (0.88, 0.40)),
]
def ringed(inset):
    bm, rings = bmesh.new(), []
    for y, f, s, b in RINGS:
        right = [(x - inset, z - inset * (0.6 if i < 2 else -0.6)) for i, (x, z) in enumerate((f, s, b))]
        rings.append([bm.verts.new((x, y, z)) for x, z in right] + [bm.verts.new((-x, y, z)) for x, z in reversed(right)])
    for p, q in zip(rings, rings[1:]):
        for k in range(6): bm.faces.new((p[k], p[(k + 1) % 6], q[(k + 1) % 6], q[k]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    return bm
add(ringed(0.03), 'dark')
def corner(i, k, s): y, *p = RINGS[i]; return V((p[k][0] * s, y, p[k][1]))
def face(i, what, s=1):
    """The part of the cab between ring i and the next. For sides, 0 across is the front."""
    if what == 'front': return corner(i, 0, 1), corner(i, 0, -1), corner(i + 1, 0, -1), corner(i + 1, 0, 1)
    if what == 'back': return corner(i, 2, 1), corner(i, 2, -1), corner(i + 1, 2, -1), corner(i + 1, 2, 1)
    a = 0 if what == 'edge' else 1
    return corner(i, a, s), corner(i, a + 1, s), corner(i + 1, a + 1, s), corner(i + 1, a, s)

# Windscreen: two panes in a frame, wrapped around by a pane on each corner.
plate('glass', face(2, 'front'), cut(0.035, 0.07, 0.60, 0.95, 0.02, 0.05), 0.012, 0.008)
plate('glass', face(2, 'front'), cut(0.625, 0.07, 0.965, 0.95, 0.03, 0.05), 0.012, 0.008)
plate('band', face(2, 'front'), rect(0.0, -0.01, 1.0, 0.045), 0.05)
plate('hull', face(3, 'front'), cut(0.02, 0.02, 0.98, 0.96, 0.03, 0.2), 0.05)
for s in both:
    plate('glass', face(2, 'edge', s), cut(0.07, 0.07, 0.90, 0.94, 0.06, 0.05), 0.012, 0.008)
    plate('hull', face(3, 'edge', s), rect(0.05, 0.02, 0.95, 0.96), 0.05)
    # Sides: a quarter window, a door with its own window, and a blank panel behind.
    top = face(2, 'side', s)
    plate('hull', top, [(0.0, 0.0), (0.05, 0.0), (0.05, 1.0), (0.0, 1.0)], 0.035)
    plate('glass', top, [(0.075, 0.10), (0.225, 0.10), (0.225, 0.90), (0.075, 0.90)], 0.010, 0.006)
    plate('hull', top, [(0.25, 0.0), (0.30, 0.0), (0.30, 0.86), (0.60, 0.86), (0.60, 0.0), (0.65, 0.0), (0.65, 0.92), (0.61, 1.0), (0.29, 1.0), (0.25, 0.92)], 0.04, 0.008)
    plate('glass', top, cut(0.315, 0.06, 0.585, 0.82, 0.02, 0.06), 0.012, 0.006)
    plate('hull', top, cut(0.67, 0.02, 0.99, 0.98, 0.03, 0.08), 0.035)
    plate('dark', top, cut(0.73, 0.30, 0.93, 0.78, 0.02, 0.05), 0.045, 0.006)
    for i in range(5): plate('frame', top, rect(0.75, 0.35 + i * 0.08, 0.91, 0.385 + i * 0.08), 0.06, 0)
    plate('pale', face(3, 'side', s), rect(0.02, 0.05, 0.42, 0.95), 0.04)
    plate('pale', face(3, 'side', s), rect(0.44, 0.05, 0.98, 0.95), 0.04)
    belt, low = face(1, 'side', s), face(0, 'side', s)
    plate('hull', belt, rect(0.01, 0.04, 0.235, 0.97), 0.045)
    plate('hull', belt, rect(0.255, 0.04, 0.645, 0.97), 0.05)
    plate('hull', belt, rect(0.665, 0.04, 0.99, 0.97), 0.045)
    plate('accent', belt, rect(0.275, 0.80, 0.625, 0.88), 0.054, 0)
    plate('dark', belt, cut(0.52, 0.34, 0.62, 0.62, 0.01, 0.06), 0.056, 0.004)
    box('metal', 0.03, 0.035, 0.18, (s * 1.297, 1.99, 1.20), 0)
    plate('pale', low, rect(0.01, 0.10, 0.235, 0.96), 0.03)
    plate('hull', low, [(0.255, 0.10), (0.645, 0.10), (0.645, 0.96), (0.255, 0.96)], 0.045)
    plate('band', low, rect(0.665, 0.10, 0.99, 0.96), 0.03)
    for z in (1.62, 1.02): box('frame', 0.05, 0.10, 0.07, (s * 1.25, 2.12, z), 0.01)
    # A step and a rail to climb in by.
    box('frame', 0.26, 0.05, 0.62, (s * 1.28, 1.20, 1.0), 0.012)
    for z in (0.78, 1.22): box('dark', 0.05, 0.26, 0.05, (s * 1.22, 1.32, z), 0)
    hose('metal', 0.018, [(s * 1.23, 2.02, 0.80), (s * 1.31, 2.06, 0.79), (s * 1.18, 2.72, 0.70), (s * 1.09, 2.74, 0.69)], 6, 3)
    # Headlights sit in the corners: a dark housing, two lenses and a thin light above them.
    edge = face(1, 'edge', s)
    plate('dark', edge, cut(0.06, 0.05, 0.94, 0.95, 0.05, 0.08), 0.02)
    plate('strip', edge, rect(0.12, 0.76, 0.88, 0.86), 0.03, 0)
    for u in (0.31, 0.69):
        a, b, c, d = edge
        q = a * (1 - u) * 0.6 + b * u * 0.6 + c * u * 0.4 + d * (1 - u) * 0.4
        way = (b - a).cross(d - a).normalized(); way = way if way.z > 0 else -way
        m = Matrix.Translation(q + way * 0.045) @ V((0, 1, 0)).rotation_difference(way).to_matrix().to_4x4()
        lathe('metal', [(0.108, -0.04), (0.118, 0.02), (0.108, 0.035), (0.088, 0.018)], 16, m, False)
        lathe('lamp', [(0.09, 0.014), (0.05, 0.026), (0, 0.03)], 16, m, False)
    plate('band', face(0, 'edge', s), rect(0.05, 0.1, 0.95, 0.96), 0.02)
# Nose: a panel with the grille let into it.
nose = face(1, 'front')
plate('hull', nose, cut(0.02, 0.62, 0.98, 0.98, 0.02, 0.1), 0.045)
plate('hull', nose, cut(0.02, 0.03, 0.20, 0.58, 0.02, 0.1), 0.045); plate('hull', nose, cut(0.80, 0.03, 0.98, 0.58, 0.02, 0.1), 0.045)
plate('dark', nose, rect(0.22, 0.03, 0.78, 0.58), 0.0, 0)
for i in range(5): plate('frame', nose, rect(0.235, 0.07 + i * 0.10, 0.765, 0.115 + i * 0.10), 0.03, 0)
plate('accent', nose, rect(0.45, 0.70, 0.55, 0.76), 0.05, 0)
plate('band', face(0, 'front'), rect(0.03, 0.1, 0.97, 0.96), 0.02)
# Bumper, winch, tow hooks and skid plate.
prism('band', [(-1.24, 0.10), (-0.92, -0.06), (0.92, -0.06), (1.24, 0.10), (1.24, 0.22), (-1.24, 0.22)], 0.26, turn((0, 1.24, 3.18)), 0.03)
for s in both:
    box('hull', 0.62, 0.12, 0.06, (s * 0.80, 1.38, 3.32), 0.015)
    box('strip', 0.34, 0.035, 0.03, (s * 0.80, 1.28, 3.32), 0)
    hose('accent', 0.026, [(s * 0.40, 1.24, 3.30), (s * 0.40, 1.25, 3.44), (s * 0.50, 1.25, 3.44), (s * 0.50, 1.24, 3.30)], 6, 3)
tube('metal', 0.075, 0.44, 14, (0, 1.36, 3.34), rz=pi / 2)
for x in (-0.24, 0.24): tube('dark', 0.11, 0.05, 14, (x, 1.36, 3.34), rz=pi / 2)
prism('frame', [(-0.85, 0), (0.85, 0), (0.62, -0.46), (-0.62, -0.46)], 0.05, turn((0, 1.20, 3.10), rx=0.75), 0.015)
for x in (-0.4, 0, 0.4): box('dark', 0.06, 0.4, 0.03, (x, 1.05, 2.99), 0, rx=0.75)

# Roof: brow lights, a hatch, a mast with two eyes, a dish, air unit and rails.
box('band', 1.36, 0.07, 1.42, (0, 3.215, 1.15), 0.02)
prism('band', [(-0.72, 0), (0.72, 0), (0.62, 0.15), (-0.62, 0.15)], 0.16, turn((0, 3.20, 1.98)), 0.02)
for x in (-0.48, -0.24, 0.24, 0.48):
    box('metal', 0.20, 0.10, 0.05, (x, 3.275, 2.06), 0.01); box('lamp', 0.16, 0.06, 0.02, (x, 3.275, 2.092), 0)
lathe('hull', [(0.40, 0), (0.40, 0.05), (0.35, 0.09), (0.0, 0.11)], 24, turn((0.27, 3.25, 1.10)))
lathe('dark', [(0.44, 0), (0.44, 0.03), (0.40, 0.035)], 24, turn((0.27, 3.25, 1.10)))
box('metal', 0.26, 0.035, 0.05, (0.27, 3.38, 1.10), 0); box('accent', 0.06, 0.05, 0.10, (0.62, 3.30, 1.10), 0)
for k in range(8): tube('metal', 0.018, 0.03, 6, (0.27 + 0.42 * sin(k * pi / 4 + 0.4), 3.29, 1.10 + 0.42 * cos(k * pi / 4 + 0.4)), e=0)
tube('frame', 0.10, 0.10, 14, (-0.42, 3.29, 1.55)); tube('metal', 0.045, 0.30, 10, (-0.42, 3.46, 1.55))
box('hull', 0.42, 0.17, 0.20, (-0.42, 3.66, 1.56), 0.03); box('dark', 0.44, 0.05, 0.16, (-0.42, 3.76, 1.55), 0.01)
for x in (-0.53, -0.31):
    tube('dark', 0.062, 0.06, 12, (x, 3.655, 1.67), rx=pi / 2); tube('glass', 0.045, 0.012, 12, (x, 3.655, 1.705), rx=pi / 2, e=0)
box('pale', 0.62, 0.17, 0.46, (-0.33, 3.32, 0.72), 0.03)
for i in range(6): box('dark', 0.50, 0.02, 0.03, (-0.33, 3.408, 0.56 + i * 0.065), 0)
lathe('hull', [(0.04, 0), (0.16, 0.03), (0.25, 0.10), (0.235, 0.10), (0.15, 0.045), (0, 0.025)], 18, turn((0.45, 3.42, 0.50), rx=-0.6, ry=0.5)); rod('metal', 0.012, (0.45, 3.44, 0.50), (0.40, 3.60, 0.42), 5)
tube('frame', 0.045, 0.2, 8, (0.45, 3.33, 0.50), e=0)
rod('dark', 0.022, (0.76, 3.24, 0.60), (0.76, 4.30, 0.52), 6, 0.010); tube('metal', 0.045, 0.14, 8, (0.76, 3.30, 0.60)); box('signal', 0.07, 0.09, 0.07, (0.76, 4.32, 0.52), 0.015)
for s in both:
    hose('frame', 0.024, [(s * 0.80, 3.22, 1.75), (s * 0.83, 3.33, 1.65), (s * 0.84, 3.34, 1.1), (s * 0.84, 3.33, 0.55), (s * 0.82, 3.22, 0.45)], 6, 3)
# Back of the cab: an airlock hatch and pipes.
back = face(1, 'back'); wall = face(2, 'back')
plate('hull', wall, cut(0.03, 0.04, 0.27, 0.96, 0.02, 0.05), 0.03); plate('hull', wall, cut(0.73, 0.04, 0.97, 0.96, 0.02, 0.05), 0.03)
plate('pale', wall, cut(0.30, 0.04, 0.70, 0.96, 0.05, 0.10), 0.05); plate('glass', wall, cut(0.42, 0.50, 0.58, 0.78, 0.02, 0.04), 0.06, 0.006); plate('accent', wall, rect(0.34, 0.16, 0.66, 0.20), 0.055, 0)

# Chassis: two rails, cross pieces, battery packs and a belly plate.
for s in both:
    box('frame', 0.16, 0.24, 6.0, (s * 0.62, 1.24, 0.05), 0.03)
    for z in (-1.0, 1.0):
        box('band', 0.36, 0.34, 0.74, (s * 0.92, 1.10, z), 0.035)
        for i in range(4): box('dark', 0.03, 0.24, 0.05, (s * 1.105, 1.10, z - 0.24 + i * 0.16), 0)
    hose('dark', 0.03, [(s * 0.72, 1.40, 2.4), (s * 0.80, 1.36, 1.0), (s * 0.80, 1.36, -1.0), (s * 0.72, 1.40, -2.7)], 6, 4)
    hose('accent', 0.018, [(s * 0.74, 1.33, 2.4), (s * 0.84, 1.29, 1.0), (s * 0.84, 1.29, -1.0), (s * 0.74, 1.33, -2.7)], 5, 4)
for z in (-2.8, -1.0, 1.0, 2.7): box('frame', 1.2, 0.14, 0.16, (0, 1.24, z), 0.02)
box('dark', 1.12, 0.10, 5.2, (0, 1.10, 0), 0.02)
for z in (-2, 0, 2): lathe('metal', [(0.10, -0.24), (0.20, -0.16), (0.20, 0.16), (0.10, 0.24)], 12, turn((0, 1.0, z), rz=pi / 2))

# Six corners: two arms, a spring over a damper, a drive shaft, an upright and a mudguard of flat plates.
for s in both:
    for z in (-2, 0, 2):
        for dz in (-0.24, 0.24):
            rod('metal', 0.035, (s * 0.60, 0.98, z + dz), (s * 1.10, 0.66, z + dz * 0.3), 6); rod('metal', 0.028, (s * 0.64, 1.26, z + dz), (s * 1.10, 0.94, z + dz * 0.3), 6)
        box('frame', 0.08, 0.42, 0.18, (s * 1.10, 0.80, z), 0.02)
        rod('dark', 0.045, (s * 0.2, 1.0, z), (s * 1.10, 0.76, z), 8)
        rod('metal', 0.030, (s * 1.04, 0.72, z + 0.13), (s * 0.80, 1.46, z + 0.13), 7); rod('dark', 0.05, (s * 0.90, 1.15, z + 0.13), (s * 0.80, 1.46, z + 0.13), 8)
        coil('accent', 0.075, 0.016, (s * 1.02, 0.78, z + 0.13), (s * 0.86, 1.27, z + 0.13), 4)
        # Mudguard. Angles from the front, over the top, to the back.
        steps = [math.radians(a) for a in (20, 52, 78, 102, 128, 160)]
        for i, (a, b) in enumerate(zip(steps, steps[1:])):
            gap = 0.012
            for r0, r1, w, x, paint in ((0.965, 1.03, 0.70, 1.51, 'hull' if i != 2 else 'pale'), (0.93, 0.967, 0.62, 1.50, 'dark')):
                g = gap if paint != 'dark' else -0.002
                prism(paint, [(-(z + r * cos(t)), 0.76 + r * sin(t)) for r, t in ((r0, a + g), (r1, a + g), (r1, b - g), (r0, b - g))], w, turn((s * x, 0, 0), ry=pi / 2), 0.012 if paint != 'dark' else 0)
        prism('band', [(-(z + r * cos(t)), 0.76 + r * sin(t)) for r in (0.95,) for t in steps] + [(-(z + r * cos(t)), 0.76 + r * sin(t)) for r in (1.045,) for t in reversed(steps)], 0.045, turn((s * 1.875, 0, 0), ry=pi / 2), 0)
        for dz in (-0.35, 0.35): rod('frame', 0.03, (s * 0.66, 1.34, z + dz), (s * 1.24, 1.66, z + dz), 6)
        for a in (65, 115): t = math.radians(a); tube('metal', 0.022, 0.02, 6, (s * 1.76, 0.76 + 1.035 * sin(t), z + 1.035 * cos(t)), rx=pi / 2 - t, e=0)
    box('strip', 0.035, 0.05, 0.16, (s * 1.905, 1.70, 2.36), 0, rx=0.8); box('signal', 0.035, 0.05, 0.16, (s * 1.905, 1.70, -2.36), 0, rx=-0.8)
    box('dark', 0.56, 0.44, 0.02, (s * 1.50, 0.86, -2.98), 0, rx=0.12)

# Behind the cab: radiators and air tanks standing across the neck.
box('dark', 2.2, 0.30, 0.44, (0, 1.58, -0.20), 0.02)
for s in both:
    lathe('gold', [(0.0, -0.42), (0.10, -0.40), (0.16, -0.32), (0.16, 0.32), (0.10, 0.40), (0.0, 0.42)], 14, turn((s * 0.92, 2.20, -0.17)))
    for y in (1.98, 2.42): lathe('dark', [(0.166, -0.03), (0.172, -0.02), (0.172, 0.02), (0.166, 0.03)], 14, turn((s * 0.92, y, -0.17)), False)
    tube('metal', 0.045, 0.08, 8, (s * 0.92, 2.65, -0.17)); hose('dark', 0.025, [(s * 0.92, 2.69, -0.17), (s * 0.80, 2.78, -0.12), (s * 0.70, 2.66, 0.02), (s * 0.68, 2.6, 0.14)], 6, 3)
box('frame', 1.40, 0.62, 0.16, (0, 2.02, -0.24), 0.02)
for i in range(9): box('metal', 0.028, 0.54, 0.05, (-0.56 + i * 0.14, 2.02, -0.34), 0)
box('hull', 1.44, 0.10, 0.24, (0, 2.38, -0.24), 0.025)

# Load bay: a ribbed deck with rails to tie things to, armoured sides with lockers, and a tailgate.
box('band', 2.30, 0.30, 2.56, (0, 1.56, -1.74), 0.02); box('dark', 2.10, 0.05, 2.46, (0, 1.735, -1.74), 0)
for i in range(9): box('frame', 1.90, 0.03, 0.09, (0, 1.77, -0.70 - i * 0.26), 0)
for x in (-0.62, 0.62):
    box('metal', 0.07, 0.05, 2.36, (x, 1.80, -1.74), 0.01)
    for z in (-0.8, -1.4, -2.05, -2.7): hose('accent', 0.014, [(x - 0.05, 1.82, z), (x - 0.03, 1.88, z), (x + 0.03, 1.88, z), (x + 0.05, 1.82, z)], 5, 2)
for s in both:
    side('dark', [(-0.42, 1.50), (-3.00, 1.50), (-3.00, 2.24), (-0.86, 2.24), (-0.58, 2.52), (-0.42, 2.52)], 0.10, s * 1.13, 0)
    side('hull', [(-0.42, 1.56), (-0.98, 1.56), (-0.98, 2.20), (-0.84, 2.26), (-0.60, 2.54), (-0.42, 2.54)], 0.06, s * 1.20, 0.014)
    side('hull', [(-1.01, 1.56), (-1.95, 1.56), (-1.95, 2.26), (-1.01, 2.26)], 0.06, s * 1.20, 0.014)
    side('hull', [(-1.98, 1.56), (-3.00, 1.56), (-3.00, 2.18), (-2.92, 2.26), (-1.98, 2.26)], 0.06, s * 1.20, 0.014)
    side('pale', [(-1.10, 1.86), (-1.86, 1.86), (-1.86, 2.18), (-1.10, 2.18)], 0.03, s * 1.235, 0.008)
    for z in (-1.28, -1.68): box('metal', 0.03, 0.05, 0.10, (s * 1.258, 1.90, z), 0)
    box('accent', 0.02, 0.05, 0.90, (s * 1.236, 1.66, -2.48), 0)
    hose('frame', 0.024, [(s * 1.14, 2.24, -0.95), (s * 1.14, 2.36, -1.02), (s * 1.14, 2.37, -1.9), (s * 1.14, 2.36, -2.84), (s * 1.14, 2.24, -2.92)], 6, 3)
prism('hull', [(-1.06, 1.56), (1.06, 1.56), (1.06, 2.16), (0.98, 2.24), (-0.98, 2.24), (-1.06, 2.16)], 0.08, turn((0, 0, -3.02)), 0.016)
box('dark', 1.20, 0.38, 0.03, (0, 1.88, -3.065), 0.01)
for i in range(5): box('frame', 1.10, 0.035, 0.03, (0, 1.75 + i * 0.065, -3.085), 0)
for s in both:
    box('dark', 0.30, 0.42, 0.05, (s * 0.84, 1.90, -3.07), 0.012); box('signal', 0.20, 0.10, 0.02, (s * 0.84, 2.00, -3.10), 0); box('lamp', 0.20, 0.05, 0.02, (s * 0.84, 1.88, -3.10), 0); box('metal', 0.05, 0.14, 0.05, (s * 0.60, 2.22, -3.06), 0)
prism('band', [(-1.22, 0), (1.22, 0), (1.10, -0.2), (-1.10, -0.2)], 0.24, turn((0, 1.46, -3.08)), 0.025); tube('metal', 0.05, 0.16, 10, (0, 1.30, -3.24)); box('metal', 0.14, 0.08, 0.24, (0, 1.24, -3.14), 0.015)
box('accent', 0.50, 0.03, 0.02, (0, 1.42, -3.205), 0)

# ---------- One wheel, around its own middle. The axle lies along x ----------
group('wheel')
axle = turn(rz=pi / 2)
lathe('tyre', [(0.66, -0.35), (0.715, -0.37), (0.755, -0.29), (0.775, -0.12), (0.775, 0.12), (0.755, 0.29), (0.715, 0.37), (0.66, 0.35), (0.655, 0.12), (0.655, -0.12), (0.66, -0.35)], 30, axle, False)
for i in range(24):  # tread, in arrows
    for s in both:
        t = (i + (0.5 if s > 0 else 0)) / 24 * 2 * pi
        m = Matrix.Rotation(t, 4, 'X') @ Matrix.Translation((s * 0.175, 0.782, 0)) @ Matrix.Rotation(s * 0.35, 4, 'Y')
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((0.36, 0.055, 0.08, 1)))
        for v in bm.verts:
            if v.co.y > 0: v.co.z *= 0.6
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.9], context='FACES_ONLY')
        bm.transform(m); now.append((bm, PAINTS.index('tyre')))
for i in range(14):  # springy spokes in place of air
    t = i / 14 * 2 * pi
    bm, rows = bmesh.new(), []
    for k in range(5):
        r, a = 0.37 + 0.29 * k / 4, t + 0.24 * sin(k / 4 * pi)
        rows.append([bm.verts.new((x, (r) * cos(a + o), r * sin(a + o))) for x, o in ((-0.31, -0.018 / r), (0.31, -0.018 / r), (0.31, 0.018 / r), (-0.31, 0.018 / r))])
    for p, q in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
    add(bm, 'band')
lathe('frame', [(0.30, -0.35), (0.385, -0.33), (0.385, 0.33), (0.30, 0.35)], 22, axle)
for s in both:
    m = Matrix.Diagonal((s, 1, 1, 1)) @ turn(rz=-pi / 2)
    lathe('hull', [(0.345, 0.335), (0.335, 0.375), (0.24, 0.36), (0.20, 0.32)], 22, m, False)
    lathe('dark', [(0.21, 0.33), (0.17, 0.345), (0.0, 0.345)], 14, m, False)
    lathe('metal', [(0.12, 0.34), (0.11, 0.41), (0.08, 0.43), (0.0, 0.43)], 12, m, False)
    lathe('accent', [(0.355, 0.345), (0.372, 0.35), (0.372, 0.33)], 22, m, False)
    for k in range(6): a = k * pi / 3; tube('metal', 0.022, 0.03, 6, (s * 0.375, 0.288 * cos(a), 0.288 * sin(a)), rz=pi / 2, e=0)

# ---------- Drill arm: turret on the nose, two booms with rams, and the drill ----------
group('arm')
box('frame', 0.62, 0.16, 0.34, (0, 1.56, 3.32), 0.03); tube('band', 0.20, 0.18, 16, (0, 1.70, 3.36)); tube('accent', 0.205, 0.03, 16, (0, 1.72, 3.36), e=0)
A, B, D = V((0, 1.88, 3.38)), V((0, 2.72, 4.02)), V((0, 2.10, 4.72))
for s in both: prism('hull', [(-0.12, -0.12), (0.12, -0.12), (0.10, 0.12), (-0.10, 0.12)], 0.05, turn((s * 0.16, 1.88, 3.38), ry=pi / 2), 0.012)
def boom(a, b, w0, w1, paint, wide):
    way = b - a; long = way.length
    m = Matrix.Translation(a) @ V((1, 0, 0)).rotation_difference(way).to_matrix().to_4x4()
    prism(paint, [(-0.10, -w0 / 2), (long * 0.5, -w0 * 0.62), (long + 0.10, -w1 / 2), (long + 0.10, w1 / 2), (long * 0.5, w0 * 0.62), (-0.10, w0 / 2)], wide, m, 0.022)
    prism('dark', [(long * 0.22, -w0 * 0.24), (long * 0.74, -w0 * 0.24), (long * 0.80, 0), (long * 0.74, w0 * 0.24), (long * 0.22, w0 * 0.24), (long * 0.16, 0)], wide + 0.02, m, 0)
boom(A, B, 0.24, 0.20, 'hull', 0.20); boom(B, D, 0.20, 0.16, 'hull', 0.16)
for p, w in ((A, 0.42), (B, 0.32), (D, 0.40)): tube('metal', 0.075, w, 14, p, rz=pi / 2); tube('accent', 0.05, w + 0.02, 10, p, rz=pi / 2, e=0)
for s in both:
    rod('dark', 0.045, (s * 0.15, 1.72, 3.55), (s * 0.15, 2.14, 3.84), 10); rod('metal', 0.026, (s * 0.15, 2.10, 3.81), (s * 0.15, 2.46, 4.00), 8)
rod('dark', 0.042, (0, 2.96, 4.10), (0, 2.66, 4.44), 10); rod('metal', 0.024, (0, 2.70, 4.40), (0, 2.38, 4.70), 8); box('frame', 0.10, 0.22, 0.10, (0, 2.84, 4.06), 0.02, rx=0.5)
hose('dark', 0.026, [(0.13, 1.8, 3.3), (0.19, 2.3, 3.55), (0.17, 2.82, 3.95), (0.15, 2.62, 4.42), (0.14, 2.2, 4.75)], 6, 5); hose('accent', 0.018, [(-0.13, 1.8, 3.3), (-0.19, 2.35, 3.55), (-0.17, 2.86, 3.98), (-0.15, 2.62, 4.46), (-0.14, 2.2, 4.78)], 5, 5)
lathe('hull', [(0.0, 0.30), (0.17, 0.30), (0.22, 0.24), (0.22, -0.12), (0.17, -0.20), (0.0, -0.20)], 18, turn((0, 1.96, 4.78))); lathe('dark', [(0.226, 0.10), (0.232, 0.08), (0.232, 0.0), (0.226, -0.02)], 18, turn((0, 1.96, 4.78)), False)
for k in range(6): a = k * pi / 3; box('band', 0.05, 0.26, 0.06, (0.215 * sin(a), 1.98, 4.78 + 0.215 * cos(a)), 0, ry=a)
lathe('metal', [(0.17, 1.76), (0.19, 1.72), (0.19, 1.62), (0.14, 1.58)], 18, turn((0, 0, 4.78)))
lathe('drill', [(0.075, 1.60), (0.06, 0.72), (0.0, 0.50)], 10, turn((0, 0, 4.78)), False)
bm, rows = bmesh.new(), []   # the screw
for i in range(61):
    t = i / 60; y, r, a = 1.56 - t * 0.98, 0.20 * (1 - t) ** 0.6 + 0.03, t * 4.2 * 2 * pi
    rows.append([bm.verts.new((q * sin(a), y + o, 4.78 + q * cos(a))) for q, o in ((0.05, 0.03), (r, 0.0), (0.05, -0.03))])
for p, q in zip(rows, rows[1:]):
    for k in range(3): bm.faces.new((p[k], p[(k + 1) % 3], q[(k + 1) % 3], q[k]))
add(bm, 'drill')
box('lamp', 0.12, 0.06, 0.04, (0, 2.34, 4.90), 0)

# ---------- Cargo rack: a frame, two crates, a pair of tanks and strapped rolls ----------
group('rack')
for s in both:
    for z in (-0.62, -1.72, -2.82): box('frame', 0.07, 1.10, 0.07, (s * 1.10, 2.72, z), 0.014)
    box('frame', 0.07, 0.07, 2.27, (s * 1.10, 3.24, -1.72), 0.014); rod('metal', 0.022, (s * 1.10, 2.30, -0.62), (s * 1.10, 3.22, -1.70), 6); rod('metal', 0.022, (s * 1.10, 2.30, -2.80), (s * 1.10, 3.22, -1.74), 6)
for z in (-0.62, -2.82): box('frame', 2.2, 0.07, 0.07, (0, 3.24, z), 0.014)
def crate(x, y, z, w, h, d, paint):
    box('dark', w - 0.05, h - 0.05, d - 0.05, (x, y, z), 0)
    for sx in both:
        for sz in both: box(paint, 0.16, h, 0.16, (x + sx * (w / 2 - 0.08), y, z + sz * (d / 2 - 0.08)), 0.025)
    box(paint, w - 0.36, h - 0.10, d - 0.03, (x, y, z), 0.02); box(paint, w - 0.03, h - 0.10, d - 0.36, (x, y, z), 0.02); box(paint, w - 0.05, 0.05, d - 0.05, (x, y + h / 2 - 0.04, z), 0.015)
    box('accent', 0.05, 0.03, d - 0.04, (x, y + h / 2 - 0.012, z), 0)
    for sz in both: box('metal', 0.14, 0.10, 0.03, (x, y + 0.08, z + sz * d / 2), 0)
crate(-0.54, 2.22, -1.12, 1.0, 0.78, 0.94, 'hull'); crate(0.54, 2.22, -2.26, 1.0, 0.78, 1.0, 'band'); crate(-0.54, 2.80, -1.16, 0.84, 0.34, 0.74, 'pale')
for k in both:
    lathe('metal' if k > 0 else 'gold', [(0, -0.52), (0.13, -0.49), (0.21, -0.40), (0.21, 0.40), (0.13, 0.49), (0, 0.52)], 16, turn((0.54 + k * 0.23, 2.06, -1.12), rx=pi / 2))
    for z in (-0.86, -1.38): lathe('dark', [(0.216, -0.03), (0.224, 0), (0.216, 0.03)], 16, turn((0.54 + k * 0.23, 2.06, z), rx=pi / 2), False)
for y, x in ((2.0, -0.78), (2.0, -0.40), (2.32, -0.59)):
    lathe('cloth', [(0, -0.46), (0.15, -0.46), (0.17, -0.42), (0.17, 0.42), (0.15, 0.46), (0, 0.46)], 12, turn((x, y, -2.26), rx=pi / 2))
    for z in (-2.0, -2.52): lathe('accent', [(0.176, -0.02), (0.176, 0.02)], 12, turn((x, y, z), rx=pi / 2), False)

# ---------- Soft shadows, and out ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 64
scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = 0.9
skin = bpy.data.materials.new('skin')
out = b''
for name, parts in groups.items():
    places, ways, paints = [], [], []
    for bm, paint in parts:
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update()
        area = {f.index: f.calc_area() for f in bm.faces} if not bm.faces.index_update() else None
        for f in bm.faces:
            if area[f.index] < 1e-8: continue
            for l in f.loops:  # big faces win, so plates stay flat and only true curves are smooth
                n = V((0, 0, 0))
                for g in l.vert.link_faces:
                    if g.normal.dot(f.normal) > 0.80: n += g.normal * area[g.index]
                places.append(l.vert.co[:]); ways.append(n.normalized()[:]); paints.append(paint)
        bm.free()
    P, N, C = np.array(places, np.float32), np.array(ways, np.float32), np.array(paints)
    n = len(P)
    mesh = bpy.data.meshes.new(name); mesh.vertices.add(n); mesh.vertices.foreach_set('co', P.ravel()); mesh.loops.add(n); mesh.loops.foreach_set('vertex_index', np.arange(n, dtype=np.int32))
    mesh.polygons.add(n // 3); mesh.polygons.foreach_set('loop_start', np.arange(0, n, 3, dtype=np.int32)); mesh.update(calc_edges=True); mesh.normals_split_custom_set(N); mesh.materials.append(skin)
    solid = bpy.data.objects.new(name, mesh); scene.collection.objects.link(solid)
    # Light is measured a little way in from each corner and just above the surface. On the corner itself anything that touches it would turn the whole plate black.
    T = P.reshape(-1, 3, 3); inward = T.mean(1, keepdims=True) - T; far = np.linalg.norm(inward, axis=2, keepdims=True)
    probe = (T + inward * np.minimum(0.5, 0.14 / np.maximum(far, 1e-6))).reshape(-1, 3) + N * 0.004
    mesh = mesh.copy(); mesh.vertices.foreach_set('co', probe.astype(np.float32).ravel()); mesh.update(); mesh.normals_split_custom_set(N)
    mesh.color_attributes.new('shade', 'FLOAT_COLOR', 'CORNER'); mesh.color_attributes.active_color = mesh.color_attributes['shade']
    thing = bpy.data.objects.new(name + ' probe', mesh); scene.collection.objects.link(thing)
    for o in scene.objects: o.hide_render = o not in (solid, thing)
    bpy.ops.object.select_all(action='DESELECT'); thing.select_set(True); bpy.context.view_layer.objects.active = thing
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    got = np.empty(n * 4, np.float32); mesh.color_attributes['shade'].data.foreach_get('color', got); shade = np.clip(got[::4], 0, 1)
    key = np.concatenate([np.round(P * 4000).astype(np.int64), np.round(N * 100).astype(np.int64), C[:, None]], axis=1)
    _, first, own = np.unique(key, axis=0, return_index=True, return_inverse=True); own = own.ravel()
    soft = np.bincount(own, shade) / np.bincount(own)
    # Corners in the order they are first used.
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]
    index = rank[own].astype(np.uint16); soft = soft[order]
    assert len(first) < 65536
    print(f'{name}: {n // 3} triangles, {len(first)} corners, shade {soft.mean():.2f}', flush=True)
    # Packed so that it squeezes well: places in millimetres as steps from the corner before, triangles as how far back each corner is from the newest one.
    steps = np.diff(np.round(P[first] * 1000).astype(np.int32), axis=0, prepend=0)
    steps = ((steps << 1) ^ (steps >> 31)).astype(np.uint16).T.ravel()
    newest = np.maximum.accumulate(np.concatenate([[-1], index.astype(np.int64)]))[:-1]
    back = (newest + 1 - index.astype(np.int64)).astype(np.uint16)
    split = lambda a: (a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes()
    out += struct.pack('<II', len(first), len(index)) + split(steps) + split(back) + np.round(N[first] * 40).astype(np.int8).T.tobytes() + C[first].astype(np.uint8).tobytes() + np.round(soft * 60).astype(np.uint8).tobytes()
out = gzip.compress(out, 9, mtime=0)
Path(sys.argv[1]).write_bytes(out)
print(len(out) // 1024, 'KB')
