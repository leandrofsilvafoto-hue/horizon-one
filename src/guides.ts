// Lines of light on the ground while you plan: the road being drawn, where roads can join, and which way an entrance faces.
import * as T from 'three';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import type { Point } from './maths.ts';
import { groundAt } from './planet.ts';
import { FOOT } from './plans.ts';
import { ROAD, roadBefore, roadSpots, type Road } from './roads.ts';
import { scene } from './world.ts';

const { sin, cos, PI } = Math;
/** A flat shape that follows the ground. Points are rows of places across it. */
class Ribbon {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  key = '';
  constructor(opacity: number) {
    this.mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ transparent: true, opacity, depthTest: false, depthWrite: false, side: T.DoubleSide }));
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  /** key says what is drawn, so an unchanged shape costs nothing. */
  show(key: string, colour: string, rows: () => Point[][]): void {
    this.mesh.visible = !!key;
    if (!key) return;
    this.mesh.material.color.set(colour);
    if (key === this.key) return;
    this.key = key;
    const places: number[] = [], index: number[] = [];
    for (const row of rows()) {
      const first = places.length / 3;
      for (const p of row) places.push(p.x, groundAt(p.x, p.z) + 0.12, p.z);
      for (let i = 2; i < row.length; i += 2) index.push(first + i - 2, first + i - 1, first + i, first + i - 1, first + i + 1, first + i);
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(places, 3)).setIndex(index);
  }
}
/** Pairs of places along a road, between two distances from its middle. */
const strip = (r: Road, from: number, to: number): Point[] => roadSpots(r).flatMap(p => [from, to].map(w => ({ x: p.x + cos(p.dir) * w, z: p.z - sin(p.dir) * w })));
const ring = (at: Point, from: number, to: number, parts = 48): Point[] => Array.from({ length: parts + 1 }, (_, i) => i * 2 * PI / parts).flatMap(a => [from, to].map(r => ({ x: at.x + sin(a) * r, z: at.z + cos(a) * r })));

const bed = new Ribbon(0.3), edges = new Ribbon(0.95), joints = new Ribbon(0.6), start = new Ribbon(0.95), entrance = new Ribbon(0.95);

/** doomed: a road about to be removed. */
export function showGuides(g: Game | null, doomed: Road | null): void {
  const v = g?.paving ?? null, piece = doomed ?? v?.piece ?? null, colour = doomed || v?.problem ? LOOK.placing.bad : LOOK.placing.ok;
  const shape = piece ? [piece.a, piece.b, piece.c].map(p => `${p.x.toFixed(2)},${p.z.toFixed(2)}`).join(' ') : '';
  bed.show(shape, colour, () => [strip(piece!, -ROAD.half, ROAD.half)]);
  edges.show(shape, colour, () => [strip(piece!, -ROAD.half, 0.22 - ROAD.half), strip(piece!, ROAD.half - 0.22, ROAD.half)]);
  // Where a road can begin: the circle around the ship, and the end of every road.
  joints.show(v ? 'joints ' + g!.s.roads.map(r => r.id).join() : '', LOOK.placing.ok, () => [ring({ x: 0, z: 0 }, ROAD.ship - 0.15, ROAD.ship + 0.15, 96), ...g!.s.roads.flatMap(r => [ring(r.a, 0.75, 1), ring(r.b, 0.75, 1)])]);
  const at = doomed ? null : (v?.from ?? v?.near)?.at;
  start.show(at ? `${at.x.toFixed(2)},${at.z.toFixed(2)}` : '', LOOK.accent, () => [ring(at!, 1.1, 1.6)]);

  // Three arrowheads from the entrance towards the road.
  const p = g?.placing;
  entrance.show(p ? `${p.kind} ${p.x.toFixed(1)} ${p.z.toFixed(1)} ${p.angle.toFixed(2)}` : '', p?.problem ? LOOK.placing.bad : LOOK.accent, () => {
    const way = roadBefore(g!.s.roads, p!), s = sin(p!.angle), c = cos(p!.angle), f = FOOT[p!.kind], from = way?.from ?? { x: p!.x + (f.door ?? 0) * c + f.front * s, z: p!.z - (f.door ?? 0) * s + f.front * c };
    const place = (across: number, out: number): Point => ({ x: from.x + across * c + out * s, z: from.z - across * s + out * c });
    return [0.5, 1.9, 3.3].map(o => [place(-1.5, o), place(-1.5, o + 0.55), place(0, o + 1.2), place(0, o + 1.75), place(1.5, o), place(1.5, o + 0.55)]);
  });
}
