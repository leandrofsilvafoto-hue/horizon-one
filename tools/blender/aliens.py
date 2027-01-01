# The creatures of Veyra and their burrow. Run: v/bin/python tools/blender/aliens.py src/scans/aliens.bin [preview.png]
# Every leg is the same left and right, so one shape serves all of them. Paints are in the order of SKIN in src/wildlook.ts.
import sys, random
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import kit
from kit import *
from mathutils import noise
kit.PAINTS[:] = ['shell', 'ridge', 'flesh', 'bone', 'glow', 'eye', 'sac', 'rock']
random.seed(4)

def rough(bm, k, size=3.0):
    """Push every corner a little in or out, so nothing looks turned on a lathe."""
    bm.normal_update()
    for v in bm.verts: v.co += v.normal * noise.noise(v.co * size) * k

def loft(paint, rows, n=14, arc=(-pi, pi), thick=0.0, crest=0.0, sharp=2.0, bumps=0.0, m=None):
    """A body along z through rows of (z, middle height, half width, half height). arc: how much of the way round, 0 is the top. thick: makes an open plate of it.
    crest: a keel along the top. sharp: 2 is round, less has corners."""
    whole = arc[1] - arc[0] > 2 * pi - 0.01
    bm, rings = bmesh.new(), []
    def skin(grow):
        out = []
        for z, y, w, h in rows:
            ring = []
            for k in range(n if whole else n + 1):
                a = arc[0] + (arc[1] - arc[0]) * k / n
                s, c = sin(a), cos(a)
                e = 2 / sharp
                x, up = (abs(s) ** e) * (1 if s > 0 else -1) * (w - grow), (abs(c) ** e) * (1 if c > 0 else -1) * (h - grow)
                if crest: up += crest * max(0, 1 - abs(a) / 0.34)
                ring.append(bm.verts.new((x, y + up, z)))
            out.append(ring)
        return out
    top = skin(0)
    def sheet(rings, flip):
        for p, q in zip(rings, rings[1:]):
            for k in range(len(p) if whole else len(p) - 1):
                f = (p[k], p[(k + 1) % len(p)], q[(k + 1) % len(q)], q[k])
                try: bm.faces.new(f[::-1] if flip else f)
                except ValueError: pass
    sheet(top, False)
    if whole: bm.faces.new(top[0]); bm.faces.new(top[-1])
    else:
        low = skin(thick)
        sheet(low, True)
        edge = [*top[0], *[r[-1] for r in top[1:]], *top[-1][-2::-1], *[r[0] for r in top[-2:0:-1]]]
        under = [*low[0], *[r[-1] for r in low[1:]], *low[-1][-2::-1], *[r[0] for r in low[-2:0:-1]]]
        for i in range(len(edge)): bm.faces.new((edge[i - 1], edge[i], under[i], under[i - 1]))
    if bumps: rough(bm, bumps)
    add(bm, paint, m)

def spike(paint, a, b, r, n=5, bend=(0, 0, 0), steps=3, flat=1.0):
    """A thorn or a claw from a to b. flat: how thin it is from side to side."""
    a, b, bend = V(a), V(b), V(bend)
    bm, rings = bmesh.new(), []
    for i in range(steps):
        t = i / steps
        at = a.lerp(b, t) + bend * (4 * t * (1 - t))
        way = (b - a + bend * (4 - 8 * t)).normalized()
        u = way.cross(V((1, 0, 0)) if abs(way.x) < 0.9 else V((0, 1, 0))).normalized(); v = way.cross(u)
        k = r * (1 - t) ** 0.8
        rings.append([bm.verts.new(at + u * cos(j / n * 2 * pi) * k + v * sin(j / n * 2 * pi) * k * flat) for j in range(n)])
    tip = bm.verts.new(b)
    bm.faces.new(rings[0])
    for p, q in zip(rings, rings[1:]):
        for j in range(n): bm.faces.new((p[j], p[(j + 1) % n], q[(j + 1) % n], q[j]))
    for j in range(n): bm.faces.new((rings[-1][j], rings[-1][(j + 1) % n], tip))
    add(bm, paint)

def bulb(paint, at, r, n=10, squash=(1, 1, 1), bumps=0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(4, n * 2 // 3), radius=1)
    bm.transform(Matrix.Translation(V(at)) @ Matrix.Diagonal((r * squash[0], r * squash[1], r * squash[2], 1)))
    if bumps: rough(bm, bumps, 5)
    add(bm, paint)

def limb(paint, points, n=8, flat=0.8, ridge=0.0):
    """A leg segment down -y from its joint at 0. points: (height, radius front to back, shift along z)."""
    bm, rings = bmesh.new(), []
    for y, r, z in points:
        rings.append([bm.verts.new((sin(k / n * 2 * pi) * r * flat, y, z + cos(k / n * 2 * pi) * r * (1 + (ridge if k == 0 else 0)))) for k in range(n)])
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    for p, q in zip(rings, rings[1:]):
        for j in range(n): bm.faces.new((p[j], p[(j + 1) % n], q[(j + 1) % n], q[j]))
    add(bm, paint)

# ---------- Skitter: waist high, six legs, two blades. Body middle at 0, it is lifted in the game ----------
group('skitterBody')
loft('flesh', [(-0.62, 0.02, 0.05, 0.05), (-0.45, 0, 0.17, 0.12), (-0.1, -0.02, 0.24, 0.16), (0.25, 0, 0.2, 0.15), (0.48, 0.03, 0.12, 0.1)], 12, bumps=0.02)
for i, (z, w, h) in enumerate([(0.3, 0.27, 0.21), (0.08, 0.34, 0.25), (-0.15, 0.33, 0.24), (-0.36, 0.26, 0.19), (-0.53, 0.17, 0.13)]):  # plates that lie over one another, each lifted at the back
    loft('shell', [(z + 0.17, -0.01, w * 0.66, h * 0.7), (z + 0.07, 0, w * 0.95, h * 0.94), (z - 0.06, 0.01, w, h), (z - 0.15, 0.03, w * 1.04, h * 1.1)], 12, (-1.75, 1.75), 0.022, crest=0.035, sharp=1.75, bumps=0.012)
    for s in both:
        spike('ridge', (s * w * 0.9, 0.05, z - 0.12), (s * (w + 0.13), 0.09, z - 0.3), 0.035, 5, flat=0.6)
    spike('ridge', (0, h * 0.98, z - 0.08), (0, h + 0.13, z - 0.27), 0.032, 5, flat=0.5)
    if i < 4:
        for s in both: loft('glow', [(z - 0.155, 0.01, w * 0.9, h * 0.93), (z - 0.185, 0.01, w * 0.9, h * 0.93)], 5, (s * 0.95 - 0.34, s * 0.95 + 0.34), 0.02)
spike('ridge', (0, 0.05, -0.6), (0, 0.34, -1.12), 0.06, 6, (0, -0.08, -0.05), 5)
for z in (-0.3, 0, 0.27):
    for s in both: bulb('flesh', (s * 0.2, -0.07, z), 0.085, 8, bumps=0.01)
group('skitterHead')
loft('flesh', [(-0.1, 0, 0.1, 0.08), (0.06, 0, 0.13, 0.09), (0.2, -0.03, 0.08, 0.05)], 10)
loft('shell', [(-0.14, 0.02, 0.11, 0.1), (0.0, 0.02, 0.17, 0.13), (0.14, 0.0, 0.145, 0.1), (0.3, -0.05, 0.05, 0.04)], 10, (-1.6, 1.6), 0.02, crest=0.03, sharp=1.6, bumps=0.008)
for s in both:
    for x, y, z, r in ((0.13, 0.035, 0.13, 0.026), (0.1, 0.055, 0.2, 0.02), (0.15, 0.03, 0.05, 0.018)): bulb('eye', (s * x, y, z), r, 6)
    spike('bone', (s * 0.07, -0.05, 0.18), (s * 0.02, -0.1, 0.44), 0.03, 5, (s * 0.07, 0, 0), 4, 0.6)
    spike('ridge', (s * 0.12, 0.08, 0), (s * 0.24, 0.2, -0.22), 0.028, 5, flat=0.6)
group('skitterThigh')  # down from the hip, 0.5 long
limb('shell', [(0.04, 0.03, 0), (-0.02, 0.06, 0), (-0.16, 0.075, 0.01), (-0.34, 0.055, 0), (-0.5, 0.032, 0)], 8, 0.75, 0.5)
bulb('flesh', (0, -0.5, 0), 0.042, 6)
spike('ridge', (0, -0.36, 0.04), (0, -0.28, 0.15), 0.022, 4)
group('skitterShin')  # down from the knee, 0.72 long
limb('ridge', [(0.03, 0.03, 0), (-0.05, 0.046, 0.005), (-0.3, 0.03, 0.0), (-0.72, 0.004, 0)], 6, 0.7, 0.6)
for y in (-0.1, -0.22, -0.34): spike('bone', (0, y, 0.025), (0, y - 0.05, 0.085), 0.012, 4)
group('skitterBlade')  # a folded arm, from the shoulder forwards
limb('shell', [(0.03, 0.03, 0), (-0.08, 0.06, 0.01), (-0.24, 0.05, 0.02), (-0.34, 0.035, 0.03)], 7, 0.7, 0.4)
spike('bone', (0, -0.3, 0.0), (0, -0.16, 0.62), 0.075, 6, (0, -0.16, 0.05), 6, 0.28)
for i in range(4): spike('bone', (0, -0.395 + i * 0.022, 0.12 + i * 0.09), (0, -0.46 + i * 0.03, 0.17 + i * 0.1), 0.016, 4, flat=0.5)

# ---------- Spitter: stands high on four thin legs, with a sac of acid on its back ----------
group('spitterBody')
loft('flesh', [(-0.5, 0.06, 0.08, 0.08), (-0.3, 0, 0.24, 0.2), (0.05, -0.02, 0.27, 0.22), (0.4, 0.04, 0.17, 0.16), (0.62, 0.16, 0.1, 0.1)], 12, bumps=0.025)
loft('sac', [(-0.92, 0.5, 0.05, 0.05), (-0.82, 0.48, 0.2, 0.2), (-0.56, 0.44, 0.33, 0.33), (-0.24, 0.36, 0.33, 0.31), (0.02, 0.26, 0.2, 0.2), (0.14, 0.2, 0.06, 0.06)], 14, bumps=0.05)
for z, w, h, y in ((-0.02, 0.27, 0.27, 0.27), (-0.28, 0.37, 0.37, 0.37), (-0.54, 0.365, 0.37, 0.44), (-0.78, 0.25, 0.26, 0.48)):  # ribs of shell that hold the sac
    loft('shell', [(z + 0.06, y, w, h), (z - 0.045, y + 0.01, w * 1.04, h * 1.05)], 14, (-2.0, 2.0), 0.03, crest=0.06, bumps=0.01)
    spike('ridge', (0, y + h, z), (0, y + h + 0.24, z - 0.2), 0.04, 5, flat=0.5)
loft('shell', [(0.66, 0.16, 0.1, 0.13), (0.46, 0.08, 0.22, 0.2), (0.2, 0.0, 0.3, 0.26), (0.08, 0.0, 0.33, 0.3)], 12, (-1.5, 1.5), 0.03, crest=0.05, sharp=1.7, bumps=0.015)
for s in both:
    for z in (-0.22, 0.24): bulb('flesh', (s * 0.24, -0.03, z), 0.11, 8, bumps=0.012)
group('spitterHead')  # neck and a long snout, from the front of the body
loft('flesh', [(-0.08, -0.04, 0.1, 0.1), (0.16, 0.12, 0.085, 0.09), (0.36, 0.2, 0.1, 0.09), (0.6, 0.14, 0.06, 0.06), (0.86, 0.06, 0.045, 0.045)], 10, bumps=0.012)
for z, y, w in ((0.0, 0.04, 0.12), (0.12, 0.12, 0.11), (0.23, 0.17, 0.11)): loft('shell', [(z + 0.06, y, w * 0.85, w), (z - 0.05, y, w * 1.05, w * 1.15)], 9, (-1.7, 1.7), 0.02, crest=0.025)
loft('shell', [(0.28, 0.21, 0.13, 0.12), (0.42, 0.21, 0.15, 0.12), (0.6, 0.15, 0.09, 0.08), (0.8, 0.08, 0.055, 0.055)], 10, (-1.5, 1.5), 0.02, crest=0.035, sharp=1.6)
bulb('glow', (0, 0.055, 0.87), 0.034, 7)
bulb('sac', (0, 0.06, 0.38), 0.1, 9, (1, 0.9, 1.3))
for s in both:
    bulb('eye', (s * 0.125, 0.22, 0.48), 0.028, 7); bulb('eye', (s * 0.1, 0.2, 0.57), 0.02, 6)
    spike('ridge', (s * 0.11, 0.27, 0.34), (s * 0.26, 0.46, 0.02), 0.035, 5, (0, 0.03, 0), 4, 0.6)
    spike('bone', (s * 0.05, 0.02, 0.74), (s * 0.03, -0.06, 0.98), 0.018, 4, (s * 0.05, 0, 0))
group('spitterThigh')  # 0.9 long
limb('shell', [(0.06, 0.04, 0), (-0.03, 0.09, 0), (-0.22, 0.095, 0.01), (-0.55, 0.055, 0), (-0.9, 0.035, 0)], 8, 0.7, 0.5)
bulb('flesh', (0, -0.9, 0), 0.05, 7)
spike('ridge', (0, -0.84, -0.02), (0, -0.66, -0.2), 0.035, 5, flat=0.6)
group('spitterShin')  # 1.25 long
limb('ridge', [(0.03, 0.035, 0), (-0.08, 0.055, 0), (-0.55, 0.034, 0.012), (-1.25, 0.005, 0)], 7, 0.7, 0.6)
spike('bone', (0, -1.0, 0.01), (0, -1.2, 0.13), 0.018, 4)

# ---------- Breaker: as large as a rover, with a ram for a head ----------
group('breakerBody')
loft('flesh', [(-1.9, 0.0, 0.25, 0.22), (-1.4, 0, 0.72, 0.6), (-0.4, 0.05, 0.95, 0.8), (0.7, 0.2, 0.95, 0.85), (1.35, 0.15, 0.6, 0.6)], 16, bumps=0.06)
for z, w, h, y in ((1.0, 0.98, 1.0, 0.22), (0.42, 1.14, 1.16, 0.22), (-0.2, 1.13, 1.1, 0.14), (-0.8, 1.0, 0.92, 0.06), (-1.34, 0.78, 0.7, 0.0), (-1.78, 0.46, 0.42, 0.0)):
    loft('shell', [(z + 0.46, y - 0.02, w * 0.72, h * 0.78), (z + 0.2, y, w * 0.95, h * 0.95), (z - 0.12, y, w, h), (z - 0.36, y + 0.03, w * 1.05, h * 1.07)], 18, (-1.75, 1.75), 0.07, crest=0.1, sharp=1.72, bumps=0.05)
    for k in (0.1, -0.1): loft('ridge', [(z + k + 0.05, y, w * 0.985, h * 0.985), (z + k - 0.03, y + 0.005, w * 1.03, h * 1.03)], 18, (-1.6, 1.6), 0.03, crest=0.1, sharp=1.72, bumps=0.05)
    for s in both:
        loft('glow', [(z - 0.37, y, w * 0.95, h * 0.95), (z - 0.43, y, w * 0.95, h * 0.95)], 6, (s * 1.05 - 0.26, s * 1.05 + 0.26), 0.05)
        spike('ridge', (s * w * 0.72, y + h * 0.66, z - 0.2), (s * (w * 0.72 + 0.2), y + h * 0.66 + 0.38, z - 0.62), 0.13, 6, (0, 0.05, 0), 4, 0.7)
    spike('ridge', (0, y + h * 0.98, z - 0.15), (0, y + h + 0.44, z - 0.66), 0.14, 6, (0, 0.06, 0), 4, 0.6)
for i in range(16):  # stone that has grown into its back
    a, z = random.uniform(-0.9, 0.9), random.uniform(-1.0, 1.0)
    bulb('rock', (sin(a) * 1.1, 0.2 + cos(a) * 1.1, z), random.uniform(0.09, 0.2), 6, (1.2, 0.7, 1), 0.05)
for s in both:
    for z in (-0.95, 0.75): bulb('flesh', (s * 0.82, 0, z), 0.42, 12, bumps=0.04)
group('breakerHead')
loft('flesh', [(-0.35, 0, 0.5, 0.45), (0.2, -0.05, 0.5, 0.42), (0.7, -0.2, 0.34, 0.26)], 12, bumps=0.04)
loft('shell', [(-0.3, 0.06, 0.62, 0.58), (0.1, 0.08, 0.74, 0.66), (0.5, 0.04, 0.7, 0.6), (0.82, -0.05, 0.5, 0.42)], 16, (-1.7, 1.7), 0.09, crest=0.08, sharp=1.5, bumps=0.04)
# The ram: one heavy brow of bone with knobs along it, over a low jaw with teeth.
loft('bone', [(0.42, 0.34, 0.66, 0.34), (0.66, 0.3, 0.7, 0.4), (0.9, 0.22, 0.66, 0.4), (1.06, 0.14, 0.52, 0.3), (1.14, 0.1, 0.3, 0.16)], 18, sharp=1.7, bumps=0.06)
for i in range(7):
    x = (i - 3) * 0.17
    for y, z, r in ((0.5 - abs(x) * 0.3, 0.9 - abs(x) * 0.25, 0.1), (0.2, 1.1 - abs(x) * 0.4, 0.085)): bulb('bone', (x, y, z), r, 7, (1, 1, 0.8), 0.02)
loft('ridge', [(0.3, -0.42, 0.52, 0.2), (0.7, -0.44, 0.5, 0.17), (1.0, -0.4, 0.34, 0.12), (1.12, -0.38, 0.16, 0.06)], 12, sharp=1.6, bumps=0.03)
loft('glow', [(0.5, -0.2, 0.5, 0.1), (0.84, -0.2, 0.42, 0.08)], 10)
for i in range(9):
    a = (i - 4) * 0.3
    spike('bone', (sin(a) * 0.42, -0.34, 0.62 + cos(a) * 0.38), (sin(a) * 0.45, -0.1, 0.66 + cos(a) * 0.42), 0.05, 5)
for s in both:
    spike('bone', (s * 0.55, 0.3, 0.35), (s * 0.95, 0.62, 1.45), 0.19, 8, (s * 0.32, -0.12, 0), 7)
    spike('bone', (s * 0.4, -0.3, 0.5), (s * 0.3, -0.42, 1.2), 0.11, 6, (s * 0.14, -0.08, 0), 5)
    for x, y, z, r in ((0.69, 0.12, 0.42, 0.055), (0.7, 0.0, 0.3, 0.042), (0.66, 0.02, 0.54, 0.038)): bulb('eye', (s * x, y, z), r, 8)
group('breakerThigh')  # 0.95 long
limb('shell', [(0.25, 0.22, 0), (0.1, 0.4, 0), (-0.25, 0.42, 0.03), (-0.65, 0.3, 0), (-0.95, 0.2, 0)], 10, 0.72, 0.3)
bulb('flesh', (0, -0.95, 0), 0.22, 9)
for y in (-0.1, -0.4): spike('ridge', (0, y, 0.38), (0, y + 0.2, 0.68), 0.1, 5, flat=0.6)
group('breakerShin')  # 1.0 long, and a foot with three toes
limb('ridge', [(0.1, 0.14, 0), (-0.12, 0.25, 0.02), (-0.5, 0.2, 0), (-0.84, 0.22, 0), (-1.0, 0.27, 0)], 10, 0.9, 0.2)
loft('shell', [(-0.05, -0.35, 0.2, 0.3), (0.12, -0.38, 0.24, 0.34), (0.26, -0.42, 0.14, 0.26)], 8, (-1.4, 1.4), 0.04)
for a in (-0.7, 0, 0.7): spike('bone', (sin(a) * 0.16, -0.9, cos(a) * 0.16), (sin(a) * 0.48, -1.0, cos(a) * 0.48), 0.12, 6, (0, 0.05, 0), 4)

# ---------- The burrow: a throat of grown stone and shell, with sacs around it. Ground at 0 ----------
group('nest')
n = 22
lathe('rock', [(4.6, -0.5), (3.9, 0.15), (3.1, 0.75), (2.5, 1.25), (2.0, 1.35), (1.65, 1.05), (1.45, 0.3), (1.3, -0.8), (0.9, -1.6)], n, Matrix.Identity(4), False)
rough(kit.now[-1][0], 0.34, 0.9)
lathe('glow', [(1.28, -0.75), (0.0, -0.8)], 14, Matrix.Identity(4), False)
for i in range(13):  # ribs that close over the throat like fingers
    a = i / 13 * 2 * pi + random.uniform(-0.1, 0.1); r = random.uniform(2.5, 2.9); h = random.uniform(1.7, 3.4)
    spike('ridge' if i % 3 else 'bone', (sin(a) * r, 0.3, cos(a) * r), (sin(a) * 0.95, h + 0.6, cos(a) * 0.95), random.uniform(0.2, 0.34), 7, (sin(a) * 0.5, 0.35, cos(a) * 0.5), 7, 0.7)
for i in range(9):
    a = i / 9 * 2 * pi + 0.3; r = random.uniform(3.3, 4.3); k = random.uniform(0.28, 0.5)
    bulb('sac', (sin(a) * r, 0.18 + k * 0.5, cos(a) * r), k, 10, (1, 1.25, 1), 0.06)
    for j in range(4): b = a + j * pi / 2; spike('shell', (sin(a) * r + sin(b) * k * 1.1, 0, cos(a) * r + cos(b) * k * 1.1), (sin(a) * r + sin(b) * k * 0.4, 0.2 + k * 1.6, cos(a) * r + cos(b) * k * 0.4), 0.08, 5, (sin(b) * 0.1, 0, cos(b) * 0.1), 4)
for i in range(10):
    a = random.uniform(0, 2 * pi); r = random.uniform(4.2, 5.8)
    spike('ridge', (sin(a) * r, -0.1, cos(a) * r), (sin(a) * (r + 0.5), random.uniform(0.5, 1.3), cos(a) * (r + 0.5)), 0.16, 5)
group('shed')  # an empty shell left behind
for z, w, h in ((0.5, 0.3, 0.2), (0.2, 0.38, 0.26), (-0.12, 0.36, 0.24), (-0.4, 0.25, 0.17)): loft('bone', [(z + 0.17, 0.02, w * 0.7, h * 0.7), (z, 0.02, w, h), (z - 0.13, 0.04, w * 1.05, h * 1.1)], 9, (-1.6, 1.6), 0.015, crest=0.03, sharp=1.7, bumps=0.03)
for i in range(5): spike('bone', (random.uniform(-0.6, 0.6), 0.03, random.uniform(-0.6, 0.6)), (random.uniform(-0.9, 0.9), 0.05, random.uniform(-0.9, 0.9)), 0.03, 4)

copies = {k: [(bm.copy(), p) for bm, p in v] for k, v in groups.items()} if len(sys.argv) > 2 else None
finish(sys.argv[1], 0.55)

if copies:  # a picture to judge the shapes by
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
    col = [(0.035, 0.04, 0.05), (0.02, 0.022, 0.028), (0.11, 0.06, 0.06), (0.5, 0.45, 0.36), (0.6, 1, 0.1), (0.9, 1, 0.3), (0.45, 0.6, 0.08), (0.14, 0.14, 0.15)]
    mats = []
    for i, c in enumerate(col):
        m = bpy.data.materials.new(str(i)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 0.35
        if i in (4, 5, 6): b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = {4: 4, 5: 5, 6: 0.3}[i]
        mats.append(m)
    Y = Matrix.Rotation(pi / 2, 4, 'X')
    def place(name, m):
        for bm, p in copies[name]:
            me = bpy.data.meshes.new(name); bm.to_mesh(me); me.materials.append(mats[p]); o = bpy.data.objects.new(name, me); o.matrix_world = Y @ m; sc.collection.objects.link(o)
    T = lambda x, y, z: Matrix.Translation(V((x, y, z)))
    R = lambda a, ax: Matrix.Rotation(a, 4, ax)
    def beast(k, at, h, head, hips, out, thigh, blade=None):
        b = at @ T(0, h, 0); place(k + 'Body', b); place(k + 'Head', b @ T(*head))
        for (x, y, z, yaw) in hips:
            for s in both:
                t = b @ T(s * x, y, z) @ R(s * yaw, 'Y') @ R(-out, 'X'); place(k + 'Thigh', t); place(k + 'Shin', t @ T(0, -thigh, 0) @ R(out + 0.12, 'X'))
        if blade:
            for s in both: place('skitterBlade', b @ T(s * blade[0], blade[1], blade[2]) @ R(s * 0.3, 'Y') @ R(-0.4, 'X'))
    beast('skitter', T(-2.6, 0, 1.5) @ R(0.7, 'Y'), 0.5, (0, 0.04, 0.5), ((0.2, -0.07, 0.27, 0.9), (0.2, -0.07, 0, 1.57), (0.2, -0.07, -0.3, 2.2)), 1.75, 0.5, (0.15, -0.02, 0.42))
    beast('spitter', T(-0.3, 0, 1.0) @ R(0.6, 'Y'), 1.55, (0, 0.14, 0.58), ((0.22, -0.03, 0.24, 0.8), (0.22, -0.03, -0.22, 2.3)), 1.9, 0.9)
    beast('breaker', T(3.3, 0, -0.6) @ R(-0.5, 'Y'), 1.75, (0, 0.1, 1.45), ((0.85, -0.05, 0.75, 0.9), (0.85, -0.05, -0.95, 2.1)), 0.75, 0.95)
    place('nest', T(-3.5, 0, -5)); place('shed', T(0.9, 0, 2.4))
    bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.12, 0.12, 0.13, 1); bpy.context.object.data.materials.append(g)
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.45, 0.7, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    for rot, e, c in (((0.9, 0.2, 0.9), 4.5, (1, 0.93, 0.82)), ((1.1, 0, -2.2), 2, (0.5, 0.7, 1))):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = e; l.data.color = c; l.data.angle = 0.05; l.rotation_euler = rot; sc.collection.objects.link(l)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.lens = 42; cam.location = (0.3, -11.5, 4); cam.rotation_euler = (1.33, 0, 0); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1500, 800; sc.render.filepath = sys.argv[2]; bpy.ops.render.render(write_still=True)
