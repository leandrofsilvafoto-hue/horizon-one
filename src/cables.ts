// Draws the power cables: black, lying on the ground, with light running along the ones that carry power.
import * as T from 'three';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import { buildingById, gridOf, placeOf } from './power.ts';
import { groundAt } from './planet.ts';
import { scene } from './world.ts';

const { hypot, sin, cos, max, min, round, PI } = Math;
const SIDES = 6, THICK = 0.13, CLIP = 9; // metres between the orange clips
const time = { value: 0 };

const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });
material.onBeforeCompile = s => {
  s.uniforms.time = time;
  s.uniforms.spark = { value: new T.Color(LOOK.cable.light) };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 flow; varying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time; uniform vec3 spark; varying vec2 vFlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += spark * vFlow.y * (.015 + 3. * pow(fract(vFlow.x / 7. - time * .7), 14.));');
};

type End = { x: number; z: number };
type Run = { from: End; to: End; on: boolean; colour?: string };
/** One shape for all of them, so any number of cables is a single thing to draw. */
function shape(runs: Run[]): T.BufferGeometry {
  const places: number[] = [], normals: number[] = [], colours: number[] = [], flow: number[] = [], index: number[] = [];
  const plain = new T.Color(LOOK.cable.skin), clip = new T.Color(LOOK.accent);
  for (const { from, to, on, colour } of runs) {
    const dx = to.x - from.x, dz = to.z - from.z, long = max(0.5, hypot(dx, dz)), steps = max(3, min(90, round(long / 0.8))), bend = sin(from.x * 3 + to.z * 5) * min(1.6, long * 0.07), skin = colour ? new T.Color(colour) : plain;
    const at = (t: number): [number, number] => { const off = sin(t * PI) * bend + sin(t * PI * 3) * bend * 0.3; return [from.x + dx * t - dz / long * off, from.z + dz * t + dx / long * off]; };
    const nx = -dz / long, nz = dx / long;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, [x, z] = at(t), first = places.length / 3, near = (t * long) % CLIP, held = !colour && near < long / steps && i > 0 && i < steps, r = held ? THICK * 1.5 : THICK, c = held ? clip : skin;
      for (let k = 0; k < SIDES; k++) {
        const a = k / SIDES * 2 * PI, side = cos(a), up = sin(a), px = x + nx * side * r, pz = z + nz * side * r;
        places.push(px, groundAt(x, z) + THICK * 0.7 + up * r, pz);
        normals.push(nx * side, up, nz * side);
        colours.push(c.r, c.g, c.b);
        flow.push(t * long, on ? 1 : 0);
        if (i < steps) { const l = (k + 1) % SIDES; index.push(first + k, first + k + SIDES, first + l, first + l, first + k + SIDES, first + l + SIDES); }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setAttribute('flow', new T.Float32BufferAttribute(flow, 2));
  g.setIndex(index);
  return g;
}

const laid = new T.Mesh(new T.BufferGeometry(), material), held = new T.Mesh(new T.BufferGeometry(), material);
laid.receiveShadow = true;
laid.visible = held.visible = held.frustumCulled = false;
scene.add(laid, held);
let shown = '', carried = '';

/** Where a cable leaves a building, on the side that faces the other end. */
function edge(p: End & { radius: number }, to: End): End {
  const m = hypot(to.x - p.x, to.z - p.z) || 1, r = min(p.radius * 0.86, m * 0.5);
  return { x: p.x + (to.x - p.x) / m * r, z: p.z + (to.z - p.z) / m * r };
}

export function resetCables(): void { shown = carried = ''; laid.visible = held.visible = false; }

/** Match the drawn cables to the game. Rebuilds only when one is added, removed, or goes live or dead. */
export function showCables(g: Game, d: number): void {
  time.value = (time.value + d) % 1000;
  const s = g.s, live = (id: number) => { const grid = gridOf(g, id); return grid.level < 2 && (grid.stored > 0 || grid.net > 0); };
  const key = s.cables.map(c => `${c.a}-${c.b}${live(c.a) ? '+' : ''}`).join();
  if (key !== shown) {
    shown = key;
    const runs = s.cables.flatMap(c => { const a = placeOf(s, c.a), b = placeOf(s, c.b); return a && b ? [{ from: edge(a, b), to: edge(b, a), on: live(c.a) && (!c.b || (buildingById(s, c.b)?.built ?? 0) >= 1) }] : []; });
    laid.geometry.dispose();
    laid.geometry = shape(runs);
    laid.visible = runs.length > 0;
  }
  const c = g.cabling, from = c && c.from !== null ? placeOf(s, c.from) : null;
  held.visible = !!from;
  if (!c || !from) { carried = ''; return; }
  const end = c.to === null ? null : placeOf(s, c.to), to = end ? edge(end, from) : s, bad = !!c.problem && c.to !== null || c.pieces > s.stores.cable;
  const now = `${c.from}:${to.x.toFixed(2)},${to.z.toFixed(2)}${bad}`;
  if (now === carried) return;
  carried = now;
  held.geometry.dispose();
  held.geometry = shape([{ from: edge(from, to), to: { x: to.x, z: to.z }, on: false, colour: bad ? LOOK.placing.bad : LOOK.placing.ok }]);
}
