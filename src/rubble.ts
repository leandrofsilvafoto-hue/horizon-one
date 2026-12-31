// Loose stones on the ground around the camera. They always lie in the same places, but only those close by exist.
import * as T from 'three';
import { ROUND, type Point } from './maths.ts';
import { isBelow, nearMouth } from './mines.ts';
import { groundAt, holeAt, noise } from './planet.ts';
import { ROAD, roadSpots, toFoot, type Road } from './roads.ts';
import type { Building } from './state.ts';
import { pebbleShapes } from './stones.ts';
import { cragMaterial } from './surfaces.ts';
import { groundTurn, scene } from './world.ts';

const { floor, hypot, min, sin, imul, PI } = Math;
const CELL = 2.4, REACH = 40, ROOM = 520, SHAPES = 3;
const heaps = pebbleShapes().map(shape => {
  const mesh = new T.InstancedMesh(shape, cragMaterial, ROOM);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
});
/** The same number every time for the same square. */
const chance = (i: number, j: number, k: number) => { let h = imul(i, 374761393) ^ imul(j, 668265263) ^ imul(k, 1274126177); h = imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const MANY = ROUND / CELL, lap = (i: number) => i - MANY * floor((i + MANY / 2) / MANY);
const helper = new T.Object3D(), last = { x: Infinity, z: Infinity, key: '' };

/** at: the middle of the picture. distance: how far away the camera is. */
export function showRubble(at: Point, distance: number, buildings: Building[], roads: Road[]): void {
  const shown = distance < 72 && !isBelow(at), key = buildings.length + ':' + roads.length + ':' + groundTurn;
  for (const h of heaps) { h.visible = shown; h.castShadow = distance < 45; }
  if (!shown || (hypot(at.x - last.x, at.z - last.z) < 4 && key === last.key)) return;
  Object.assign(last, { x: at.x, z: at.z, key });
  const count = heaps.map(() => 0), ci = floor(at.x / CELL), cj = floor(at.z / CELL), n = floor(REACH / CELL);
  const near = buildings.filter(b => hypot(b.x - at.x, b.z - at.z) < REACH + 14), paved = roads.flatMap(r => roadSpots(r)).filter(p => hypot(p.x - at.x, p.z - at.z) < REACH + 4);
  // a and b: the square as it is drawn. i and j: the same square with its own number, so that it holds the same stones on both sides of the line where the map joins up.
  for (let b = cj - n; b <= cj + n; b++) for (let a = ci - n; a <= ci + n; a++) {
    const i = lap(a), j = lap(b), ox = (a - i) * CELL, oz = (b - j) * CELL;
    const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL;
    if (hypot(cx + ox - at.x, cz + oz - at.z) > REACH) continue;
    const heap = noise(cx / 13 + 31, cz / 13 + 77) * 1.5 + noise(cx / 4 + 9, cz / 4) * 0.7 - 1.12; // they gather in drifts
    if (heap <= 0) continue;
    const many = min(8, floor(heap * 14 + chance(i, j, 0)));
    for (let k = 1; k <= many; k++) {
      const x = (i + chance(i, j, k * 5)) * CELL, z = (j + chance(i, j, k * 5 + 1)) * CELL, s = 0.05 + chance(i, j, k * 5 + 2) ** 5 * 0.36, w = (i * 7 + j * 3 + k & 0x7fffffff) % SHAPES;
      if (count[w] >= ROOM || nearMouth({ x, z }, -3) || hypot(x, z) < 9 || holeAt({ x, z }) > 0.4 && chance(i, j, k * 5 + 4) > 0.3 || paved.some(p => hypot(p.x - x, p.z - z) < ROAD.half + 0.8) || near.some(o => toFoot(o, { x, z }) < 0.4)) continue;
      helper.position.set(x + ox, groundAt(x, z) + s * 0.25, z + oz);
      helper.rotation.set(sin(k * 9 + i) * 0.4, chance(i, j, k * 5 + 3) * 2 * PI, sin(k * 5 + j) * 0.4);
      helper.scale.setScalar(s);
      helper.updateMatrix();
      heaps[w].setMatrixAt(count[w]++, helper.matrix);
    }
  }
  heaps.forEach((h, w) => { h.count = count[w]; h.instanceMatrix.needsUpdate = true; });
}
