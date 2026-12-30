// The camera and the renderer.
import * as T from 'three';
import { BLD } from './data.ts';
import type { Game } from './game.ts';
import { clamp, lerp, turn } from './maths.ts';
import { el } from './page.ts';
import { groundAt } from './planet.ts';
import { HILL, focus } from './actors.ts';
import { drawPicture } from './picture.ts';
import { reflections } from './surfaces.ts';
import { light, paintNebula, scene } from './world.ts';

const { sin, cos, hypot, min, max, PI } = Math;
export const renderer = new T.WebGLRenderer({ canvas: el<HTMLCanvasElement>('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
scene.environment = reflections(renderer);
paintNebula(renderer);
export const camera = new T.PerspectiveCamera(52, 1, 0.3, 1600);

export const look = { yaw: PI * 0.12, pitch: 0.24, zoom: 13, draggedAt: 0 };
export function turnCamera(dx: number, dy: number): void {
  look.yaw -= dx;
  look.pitch = clamp(look.pitch + dy, 0.12, 1.25);
  look.draggedAt = performance.now();
}
export const zoomCamera = (by: number) => { look.zoom = clamp(look.zoom * by, 6, 34); };

const centre = new T.Vector3(0, 3, 0);
let distanceNow = 13, riseNow = 0;
/** Start a game with the camera already in place. */
export function resetCamera(): void { Object.assign(look, { yaw: PI * 0.12, pitch: 0.24, zoom: 13 }); centre.copy(focus); }

/** Pull the camera in when a building would block the view. */
function clearDistance(g: Game, wanted: number): number {
  const dx = sin(look.yaw) * cos(look.pitch), dy = sin(look.pitch), dz = cos(look.yaw) * cos(look.pitch);
  const blocks = g.ship.circles.map(c => ({ ...c, h: groundAt(0, 0) + 5.6 }));
  for (const b of g.s.buildings) if (BLD[b.kind].height) blocks.push({ x: b.x, z: b.z, r: BLD[b.kind].radius + 0.5, h: groundAt(b.x, b.z) + BLD[b.kind].height + 0.5 });
  let clear = wanted;
  search: for (let t = 1.5; t < wanted; t += 0.6) for (const b of blocks)
    if (centre.y + dy * t < b.h && hypot(centre.x + dx * t - b.x, centre.z + dz * t - b.z) < b.r && hypot(centre.x - b.x, centre.z - b.z) > b.r) { clear = max(5, t - 0.8); break search; }
  return distanceNow = clear < distanceNow ? clear : lerp(distanceNow, clear, 0.06);
}

/** The cover: behind the commander on a hill, looking past the lander at the giant. */
function aimCover(): void {
  const t = performance.now() / 1000, tall = innerWidth < innerHeight, yaw = Math.atan2(HILL.x, HILL.z), ahead = { x: -sin(yaw), z: -cos(yaw) }, side = { x: -ahead.z, z: ahead.x };
  const back = tall ? 9.5 : 9, across = (tall ? -1.3 : -1.7) + sin(t * 0.11) * 0.22, y = groundAt(HILL.x, HILL.z);
  camera.position.set(HILL.x - ahead.x * back + side.x * across, y + 1.75 + sin(t * 0.17) * 0.06, HILL.z - ahead.z * back + side.z * across);
  camera.position.y = max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.7);
  const aside = tall ? 2.4 : 0.2, up = tall ? 3.4 : 3.7;
  camera.lookAt(camera.position.x + ahead.x * 20 + side.x * aside, camera.position.y + up, camera.position.z + ahead.z * 20 + side.z * aside);
  light(300, centre.set(HILL.x, y + 1, HILL.z), camera.position, renderer.getPixelRatio(), yaw);
}

/** Behind the menus: the cover, or the lander up close while choosing a corporation. */
export function aimTitleCamera(cover: boolean): void {
  if (cover) return aimCover();
  const t = 0.42 + sin(performance.now() / 1000 * 0.06) * 0.2, tall = innerWidth < innerHeight, far = tall ? 34 : 25, side = tall ? 0 : -8;
  camera.position.set(sin(t) * far, 6 + groundAt(sin(t) * far, cos(t) * far), cos(t) * far);
  camera.lookAt(cos(t) * side, tall ? 7 : 7.5, -sin(t) * side);
  light(0.2 / (2 * PI) * 420, centre.set(0, 0, 0), camera.position, renderer.getPixelRatio());
}

export function aimGameCamera(g: Game, d: number): void {
  const watching = g.cutscene && g.cutscene.kind !== 'blackout', r = g.s.rover;
  if (g.s.inRover && r && performance.now() - look.draggedAt > 1800 && g.speed > 3) look.yaw = turn(look.yaw, r.heading + PI, min(1, d * 0.9));
  const far = watching ? 34 : clearDistance(g, look.zoom);
  centre.lerp(focus, watching ? 1 : min(1, d * 12));
  const flat = cos(look.pitch) * far;
  camera.position.set(centre.x + sin(look.yaw) * flat, centre.y + sin(look.pitch) * far, centre.z + cos(look.yaw) * flat);
  // Rise over any hill between the camera and the commander.
  let rise = 0;
  for (let t = 2; t < flat; t += 1.5) rise = max(rise, (groundAt(centre.x + sin(look.yaw) * t, centre.z + cos(look.yaw) * t) + 0.9 - centre.y) / t * flat - sin(look.pitch) * far);
  riseNow = watching ? 0 : lerp(riseNow, rise, min(1, d * 6));
  camera.position.y = max(camera.position.y + riseNow, groundAt(camera.position.x, camera.position.z) + 1.2);
  // Look a little above the commander, more so when the camera is low, to keep the horizon and sky in the picture.
  camera.lookAt(centre.x, centre.y + (watching ? 0 : far * 0.16 * clamp(1.2 - look.pitch, 0, 1)), centre.z);
  light(g.s.time, centre, camera.position, renderer.getPixelRatio());
}

/** other: a scene to show in place of the planet's surface. */
export const draw = (other: T.Scene | null = null) => drawPicture(renderer, other ?? scene, camera, QUALITY[quality].glow);

/* ---------- Sharpness ---------- */
// Start at full quality. If the device cannot keep up, step down a little at a time rather than let the frame rate fall.
const QUALITY = [{ sharp: 1, glow: true }, { sharp: 0.85, glow: true }, { sharp: 0.85, glow: false }, { sharp: 0.7, glow: false }, { sharp: 0.6, glow: false }];
let quality = 0, frames = 0, spent = 0, slowBefore = 0, settled = false;
export let fps = 0;

export function fitScreen(): void {
  renderer.setPixelRatio(min(devicePixelRatio || 1, 1.75) * QUALITY[quality].sharp);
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
  if (slowBefore && average > slowBefore * 0.97) { quality--; settled = true; fitScreen(); return; } // it did not help, so put it back
  if (average > 1 / 54 && quality < QUALITY.length - 1) { slowBefore = average; quality++; fitScreen(); } else slowBefore = 0;
}
