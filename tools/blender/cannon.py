# The cannon on the roof of the heavy rover. Run: v/bin/python tools/blender/cannon.py src/scans/cannon.bin
# base turns on its ring, its foot at 0. gun and siege tip up and down about the pin, which is at 0 for them and 0.62 above the foot. They look along z.
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from kit import *

group('base')
tube('dark', 0.74, 0.1, 28, (0, 0.05, 0)); ring('metal', 0.68, 0.035, 28, turn((0, 0.12, 0)))
for i in range(14): a = i / 14 * 2 * pi; tube('metal', 0.022, 0.03, 6, (sin(a) * 0.7, 0.115, cos(a) * 0.7))
lathe('hull', [(0.62, 0.13), (0.62, 0.24), (0.52, 0.34), (0.0, 0.34)], 8, turn(), False, pi / 8)
for s in both:  # two cheeks that hold the gun, armour outside and bare frame inside
    side('frame', [(-0.42, 0.28), (0.42, 0.28), (0.2, 0.78), (-0.22, 0.78)], 0.09, s * 0.36)
    side('hull', [(-0.55, 0.24), (0.5, 0.24), (0.32, 0.72), (0.12, 0.86), (-0.28, 0.86), (-0.5, 0.6)], 0.07, s * 0.45, 0.03)
    side('dark', [(-0.3, 0.36), (0.24, 0.36), (0.14, 0.58), (-0.22, 0.58)], 0.03, s * 0.49)
    tube('metal', 0.1, 0.14, 14, (s * 0.47, 0.62, 0), rz=pi / 2); tube('accent', 0.055, 0.16, 10, (s * 0.48, 0.62, 0), rz=pi / 2)
    for z in (-0.4, 0.34): tube('metal', 0.02, 0.03, 6, (s * 0.49, 0.3, z), rz=pi / 2)
box('hull', 0.5, 0.34, 0.46, (0, 0.5, -0.66), 0.05); box('dark', 0.52, 0.06, 0.38, (0, 0.5, -0.66)); box('band', 0.38, 0.05, 0.3, (0, 0.69, -0.66))  # the power pack behind
for x in (-0.14, 0, 0.14): box('strip', 0.07, 0.02, 0.012, (x, 0.58, -0.894))
for s in both: hose('tyre', 0.03, [(s * 0.16, 0.6, -0.5), (s * 0.2, 0.84, -0.36), (s * 0.15, 0.78, -0.12)], 7)
box('dark', 0.16, 0.14, 0.2, (0.56, 0.84, 0.16), 0.02); tube('glass', 0.05, 0.03, 12, (0.56, 0.85, 0.27), rx=pi / 2); tube('signal', 0.016, 0.02, 8, (0.6, 0.79, 0.265), rx=pi / 2)  # its eye
rod('metal', 0.02, (0.5, 0.72, 0.1), (0.56, 0.8, 0.14))

def gun(long, big):
    box('hull', 0.5, 0.36 * big, 0.95, (0, 0, -0.1), 0.06); box('dark', 0.54, 0.1, 0.7, (0, 0.02, -0.12), 0.02); box('band', 0.3, 0.06, 0.66, (0, 0.2 * big, -0.1))
    for z in (-0.38, -0.2, -0.02): box('dark', 0.34, 0.03, 0.06, (0, 0.235 * big, z))
    box('metal', 0.42, 0.28, 0.1, (0, 0, -0.62)); tube('dark', 0.13, 0.12, 14, (0, 0, -0.7), rx=pi / 2)
    for s in both:  # two rails with the coils around them
        box('metal', 0.07, 0.2 * big, long, (s * 0.1, 0, 0.36 + long / 2), 0.015); box('frame', 0.035, 0.09, long * 0.94, (s * 0.15, 0, 0.36 + long / 2), 0.01)
        box('lamp' if big > 1 else 'strip', 0.012, 0.03, long * 0.88, (s * 0.058, 0, 0.4 + long / 2), 0)
    n = int(long / 0.3)
    for i in range(n):
        z = 0.5 + i * (long - 0.2) / n; k = 1 - 0.28 * i / n
        lathe('hull' if i % 2 == 0 else 'dark', [(0.2 * k * big, -0.065), (0.245 * k * big, -0.05), (0.245 * k * big, 0.05), (0.2 * k * big, 0.065)], 8, turn((0, 0, z), rx=pi / 2), True, pi / 8)
        if i % 2: lathe('gold', [(0.215 * k * big, -0.018), (0.262 * k * big, 0), (0.215 * k * big, 0.018)], 8, turn((0, 0, z), rx=pi / 2), True, pi / 8)
    end = 0.36 + long
    for s in both: prism('hull', [(0, 0.17 * big), (0.14, 0.13 * big), (0.17, 0), (0.14, -0.13 * big), (0, -0.17 * big), (0.06, 0)], 0.34, turn((0, 0, end), ry=0 if s > 0 else pi), 0.012)
    for y in (-0.15, 0.15): box('accent', 0.1, 0.02, 0.2, (0, y * big, end))
    for s in both: hose('tyre', 0.022, [(s * 0.2, -0.1, 0.2), (s * 0.27, -0.16, 0.5), (s * 0.2, -0.13, 0.86)], 6)
    if big > 1:
        for s in both: box('hull', 0.1, 0.3, 0.8, (s * 0.3, 0.02, 0.1), 0.03, rz=s * 0.12); tube('metal', 0.045, 1.5, 10, (s * 0.2, 0.25, 0.85), rx=pi / 2)
        for s in both: tube('signal', 0.02, 0.03, 8, (s * 0.2, 0.25, 1.61), rx=pi / 2)
group('gun'); gun(2.0, 1.0)
group('siege'); gun(2.7, 1.25)
finish(sys.argv[1])
