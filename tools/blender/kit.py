# Shared by the vehicle models: shapes, soft shadows and packing. Needs Blender as a Python module: python -m venv v && v/bin/pip install bpy numpy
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

def raw(bm, paint):
    """A shape whose faces already look the right way, or that is open on purpose."""
    now.append((bm, PAINTS.index(paint)))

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

def plate(paint, patch, outline, thick, r=0.012, lift=0.0, mid=(0, 2.2, 1.2)):
    """Armour on a hull face, on the side away from mid. patch: its four corners (low left, low right, high right, high left). outline: places on it, 0 to 1 both ways."""
    a, b, c, d = patch
    on = [a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v for u, v in outline]
    way = V((0, 0, 0))
    for i in range(len(on)): way += on[i - 1].cross(on[i])
    way.normalize()
    if way.dot(sum(on, V((0, 0, 0))) / len(on) - V(mid)) < 0: way = -way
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
def ring(paint, big, thin, n, m, sides=6):
    """A closed hoop around y."""
    lathe(paint, [(big + thin * cos(k / sides * 2 * pi), thin * sin(k / sides * 2 * pi)) for k in range(sides + 1)], n, m, False)

def pad(at, w, d, paint='hull', h=0.03):
    box(paint, w, h, d, at, min(0.012, h * 0.4))

# ---------- Soft shadows, and out ----------
def finish(path, soft=0.80):
    """Bake the soft shadows of every group and pack them all into one file."""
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
                        if g.normal.dot(f.normal) > soft: n += g.normal * area[g.index]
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
        gentle = np.bincount(own, shade) / np.bincount(own)
        # Corners in the order they are first used.
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]
        index = rank[own].astype(np.uint16); gentle = gentle[order]
        assert len(first) < 65536
        print(f'{name}: {n // 3} triangles, {len(first)} corners, shade {gentle.mean():.2f}', flush=True)
        # Packed so that it squeezes well: places in millimetres as steps from the corner before, triangles as how far back each corner is from the newest one.
        steps = np.diff(np.round(P[first] * 1000).astype(np.int32), axis=0, prepend=0)
        steps = ((steps << 1) ^ (steps >> 31)).astype(np.uint16).T.ravel()
        newest = np.maximum.accumulate(np.concatenate([[-1], index.astype(np.int64)]))[:-1]
        back = (newest + 1 - index.astype(np.int64)).astype(np.uint16)
        split = lambda a: (a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes()
        out += struct.pack('<II', len(first), len(index)) + split(steps) + split(back) + np.round(N[first] * 40).astype(np.int8).T.tobytes() + C[first].astype(np.uint8).tobytes() + np.round(gentle * 60).astype(np.uint8).tobytes()
    out = gzip.compress(out, 9, mtime=0)
    Path(path).write_bytes(out)
    print(len(out) // 1024, 'KB')
