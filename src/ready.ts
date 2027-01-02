// Gets everything ready while a game opens, so that nothing has to be made in the middle of play. Each thing made or first drawn during play stops the picture for a moment.
import * as T from 'three';
import { readyShips } from './actors.ts';
import { readyCabin } from './cabin.ts';
import { readyCache } from './caches.ts';
import { readyLevels, showLevel } from './far.ts';
import type { Game } from './game.ts';
import { readyRoom } from './inside.ts';
import { readyRelic } from './relics.ts';

/** Make one thing that play may need later. Returns false when there is nothing left to make. */
function makeOne(g: Game, now: boolean): boolean {
  const made = readyCabin() ?? readyRoom(g.s.buildings) ?? readyShips(g) ?? readyRelic() ?? readyCache();
  if (!made) return false;
  readyLevels(made, now);
  return true;
}
/** While a game opens: everything at once. */
export function readyAll(g: Game): void { while (makeOne(g, true)); }
/** In play: one thing now and then, for what has been built since. */
let wait = 0;
export function readyMore(g: Game): void { if (++wait % 20 === 0) makeOne(g, false); }

type Drawn = T.Mesh | T.Points | T.Sprite;
/** Draw a first speck of everything there is, seen or not, so that the graphics chip has all the shapes and has prepared itself for every material. draw: draws the scene once. */
export function drawOnce(scene: T.Scene, extra: T.Object3D[], prepare: () => void, draw: () => void): void {
  const back: (() => void)[] = [], added = extra.filter(o => !o.parent), cut = new Set<T.BufferGeometry>();
  for (const o of added) scene.add(o);
  scene.traverse(o => {
    if ((o as T.Light).isLight) return;
    const seen = o.visible, m = o as Drawn;
    o.visible = true;
    back.push(() => { o.visible = seen; });
    if (!m.geometry || !(m as T.Mesh).isMesh && !(m as T.Points).isPoints) return;
    if (!m.geometry.attributes.position?.count) { o.visible = false; return; }
    const culled = m.frustumCulled;
    m.frustumCulled = false;
    back.push(() => { m.frustumCulled = culled; });
    const many = m as T.InstancedMesh;
    if (many.isInstancedMesh) { const count = many.count; many.count = Math.min(1, many.instanceMatrix.count); back.push(() => { many.count = count; }); }
  });
  prepare();
  // One triangle of each is enough: the whole shape goes to the graphics chip all the same.
  const shorten = () => scene.traverse(o => { const g = (o as T.Mesh).geometry; if (g && !cut.has(g)) { cut.add(g); const { start, count } = g.drawRange; g.setDrawRange(0, 3); back.push(() => g.setDrawRange(start, count)); } });
  for (const level of [1, 2, 0] as const) { showLevel(scene, level); shorten(); draw(); }
  for (const undo of back) undo();
  for (const o of added) o.removeFromParent();
}
