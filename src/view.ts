// The camera and the renderer.
import * as T from 'three';
import { BLD } from './data.ts';
import type { Game } from './game.ts';
import { clamp, lerp, turn } from './maths.ts';
import { el } from './page.ts';
import { groundAt } from './planet.ts';
import { focus } from './actors.ts';
import { light, scene } from './world.ts';

const { sin, cos, hypot, min, max, PI } = Math;
export const renderer = new T.WebGLRenderer({ canvas: el<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
export const camera = new T.PerspectiveCamera(52, 1, 0.3, 1600);

export const look = { yaw: PI * 0.12, pitch: 0.42, zoom: 13, draggedAt: 0 };
export function turnCamera(dx: number, dy: number): void {
  look.yaw -= dx;
  look.pitch = clamp(look.pitch + dy, 0.12, 1.25);
  look.draggedAt = performance.now();
}
export const zoomCamera = (by: number) => { look.zoom = clamp(look.zoom * by, 6, 34); };

const centre = new T.Vector3(0, 3, 0);
let distanceNow = 13;
/** Start a game with the camera already in place. */
export function resetCamera(): void { Object.assign(look, { yaw: PI * 0.12, pitch: 0.42, zoom: 13 }); centre.copy(focus); }

/** Pull the camera in when a building would block the view. */
function clearDistance(g: Game, wanted: number): number {
  const dx = sin(look.yaw) * cos(look.pitch), dy = sin(look.pitch), dz = cos(look.yaw) * cos(look.pitch);
  const blocks = [{ x: 0, z: 0, r: 2.6, h: 12 }];
  for (const b of g.s.buildings) if (BLD[b.kind].height) blocks.push({ x: b.x, z: b.z, r: BLD[b.kind].radius + 0.5, h: groundAt(b.x, b.z) + BLD[b.kind].height + 0.5 });
  let clear = wanted;
  search: for (let t = 1.5; t < wanted; t += 0.6) for (const b of blocks)
    if (centre.y + dy * t < b.h && hypot(centre.x + dx * t - b.x, centre.z + dz * t - b.z) < b.r && hypot(centre.x - b.x, centre.z - b.z) > b.r) { clear = max(5, t - 0.8); break search; }
  return distanceNow = clear < distanceNow ? clear : lerp(distanceNow, clear, 0.06);
}

export function aimTitleCamera(): void {
  const t = performance.now() / 1000 * 0.05 + 0.5, tall = innerWidth < innerHeight, far = tall ? 34 : 25, side = tall ? 0 : -8;
  camera.position.set(sin(t) * far, 6 + groundAt(sin(t) * far, cos(t) * far), cos(t) * far);
  camera.lookAt(cos(t) * side, tall ? 7 : 7.5, -sin(t) * side);
  light(1.1 / (2 * PI) * 420, centre.set(0, 0, 0), camera.position);
}

export function aimGameCamera(g: Game, d: number): void {
  const watching = g.cutscene && g.cutscene.kind !== 'blackout', r = g.s.rover;
  if (g.s.inRover && r && performance.now() - look.draggedAt > 1800 && g.speed > 3) look.yaw = turn(look.yaw, r.heading + PI, min(1, d * 0.9));
  const far = watching ? 34 : clearDistance(g, look.zoom);
  centre.lerp(focus, watching ? 1 : min(1, d * 12));
  const flat = cos(look.pitch) * far;
  camera.position.set(centre.x + sin(look.yaw) * flat, centre.y + sin(look.pitch) * far, centre.z + cos(look.yaw) * flat);
  camera.position.y = max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 1.2);
  camera.lookAt(centre);
  light(g.s.time, centre, camera.position);
}

export const draw = () => renderer.render(scene, camera);

/* ---------- Sharpness ---------- */
// Start sharp. If the device cannot keep up, drop the resolution a little rather than the frame rate.
let sharpness = 1, frames = 0, spent = 0, slowBefore = 0, settled = false;
export let fps = 0;

export function fitScreen(): void {
  renderer.setPixelRatio(min(devicePixelRatio || 1, 1.75) * sharpness);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 62 : 52;
  camera.updateProjectionMatrix();
}

export function watchFrameRate(d: number): void {
  if (d > 0.2) { frames = spent = 0; return; } // came back from the background
  frames++;
  spent += d;
  if (spent < 2) return;
  const average = spent / frames;
  fps = Math.round(1 / average);
  frames = spent = 0;
  if (settled) return;
  if (slowBefore && average > slowBefore * 0.92) { sharpness /= 0.85; settled = true; fitScreen(); return; } // it did not help, so put it back
  if (average > 1 / 54 && sharpness > 0.6) { slowBefore = average; sharpness *= 0.85; fitScreen(); } else slowBefore = 0;
}
