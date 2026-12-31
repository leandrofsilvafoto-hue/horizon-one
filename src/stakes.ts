// A survey stake and a circle on the ground above every underground deposit that has been found and has no rig yet, and on free vents while you place a collector.
import * as T from 'three';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import { groundAt } from './planet.ts';
import { isFree, seams, spotsFor } from './underground.ts';
import { scene } from './world.ts';

const pole = new T.CylinderGeometry(0.05, 0.07, 2.6, 6).translate(0, 1.3, 0), lamp = new T.OctahedronGeometry(0.24).translate(0, 2.8, 0), metal = new T.MeshStandardMaterial({ color: LOOK.model.metal, roughness: 0.5, metalness: 0.6 });
const shown = new Map<number, T.Group>();

/** A broken circle that follows the ground. */
function circle(x: number, z: number): T.BufferGeometry {
  const places: number[] = [];
  for (let i = 0; i < 72; i++) if (i % 9 < 6) {
    const [a, b] = [i, i + 1].map(n => n / 72 * Math.PI * 2), at = (angle: number, r: number) => { const px = x + Math.sin(angle) * r, pz = z + Math.cos(angle) * r; return [px - x, groundAt(px, pz) - groundAt(x, z) + 0.1, pz - z]; };
    const [p, q, r, s] = [at(a, 4.6), at(a, 4.85), at(b, 4.6), at(b, 4.85)];
    places.push(...p, ...q, ...r, ...q, ...s, ...r);
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(places, 3));
}

export function showStakes(g: Game | null): void {
  for (const seam of [...seams, ...spotsFor('collector'), ...spotsFor('well'), ...spotsFor('quarry')]) {
    const on = !!g && isFree(g, seam) && (seam.angle !== undefined ? g.placing?.kind === 'quarry' : !seam.vent || g.placing?.kind === (seam.kind === 'water' ? 'well' : 'collector'));
    let stake = shown.get(seam.id);
    if (!on) { if (stake) stake.visible = false; continue; }
    if (!stake) {
      const light = new T.MeshBasicMaterial({ color: LOOK.mineral[seam.kind], side: T.DoubleSide, transparent: true, opacity: 0.9 });
      stake = new T.Group().add(new T.Mesh(pole, metal), new T.Mesh(lamp, light), new T.Mesh(circle(seam.x, seam.z), light));
      stake.position.set(seam.x, groundAt(seam.x, seam.z), seam.z);
      scene.add(stake);
      shown.set(seam.id, stake);
    }
    stake.visible = true;
  }
}
