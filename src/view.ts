// The camera and the renderer.
import * as T from 'three';
import { BLD } from './data.ts';
import { DECK, offShip, toShip } from './aboard.ts';
import { inside, isAboard, type Game } from './game.ts';
import { BUILD_REACH, clamp, lerp, smooth, turn, type Point } from './maths.ts';
import { bending, FALL, fallAt } from './round.ts';
import { el } from './page.ts';
import { mineAt, type Mine } from './mines.ts';
import { groundAt } from './planet.ts';
import { lampHere, showTunnels } from './tunnels.ts';
import type { Building } from './state.ts';
import { focus, showDetail } from './actors.ts';
import { drawPicture, prepare } from './picture.ts';
import { cutMaterial, kitMaterial, reflections, seeThrough } from './surfaces.ts';
import { levelFor, showLevel } from './far.ts';
import { drawOnce } from './ready.ts';
import { showRubble } from './rubble.ts';
import { showTracks } from './tracks.ts';
import { air, showAir } from './air.ts';
import { dustAt, flareAt } from './storms.ts';
import { metalAt, showerAt } from './falling.ts';
import { weather, dimOutside, goBelow, light, mist, paintNebula, scene, sunShadowNow } from './world.ts';

const { sin, cos, hypot, min, max, PI } = Math;
export const renderer = new T.WebGLRenderer({ canvas: el<HTMLCanvasElement>('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
scene.environment = reflections(renderer);
paintNebula(renderer);
scene.add(air);
export const camera = new T.PerspectiveCamera(34, 1, 0.5, 1600);

/** The usual view: from above and well back, like a strategy game. Pinch to go anywhere from beside the commander to high over the base. */
const START = { yaw: PI * 0.2, pitch: 0.76, zoom: 54 };
export const look = { ...START, draggedAt: 0 };
export function turnCamera(dx: number, dy: number): void {
  look.yaw -= dx;
  look.pitch = clamp(look.pitch + dy, 0.12, 1.35);
  look.draggedAt = performance.now();
}
export const zoomCamera = (by: number) => { look.zoom = clamp(look.zoom * by, 9, 105); };

/** While laying out the base the camera hangs high over a point of its own instead of following the commander. */
let over: T.Vector3 | null = null, lookBefore = { pitch: 0, zoom: 0 };
export function lookOver(from: Point | null): void {
  if (!!from === !!over) return;
  if (from) { lookBefore = { pitch: look.pitch, zoom: look.zoom }; over = new T.Vector3(from.x, groundAt(from.x, from.z), from.z); look.pitch = 1.12; look.zoom = max(look.zoom, 66); } else { over = null; Object.assign(look, lookBefore); }
}
/** Move over to another place. */
export function hangOver(p: Point): void { over?.set(p.x, groundAt(p.x, p.z), p.z); }
/** Slide that point along with the fingers, in pixels. */
export function slideOver(dx: number, dy: number): void {
  if (!over) return;
  const metres = 2 * zoomNow * Math.tan(camera.fov * PI / 360) / innerHeight, x = -dx * metres, z = -dy * metres / sin(pitchNow), s = sin(look.yaw), c = cos(look.yaw);
  over.x = clamp(over.x + x * c + z * s, -BUILD_REACH, BUILD_REACH); over.z = clamp(over.z - x * s + z * c, -BUILD_REACH, BUILD_REACH);
  over.y = groundAt(over.x, over.z);
}
const ray = new T.Raycaster(), onGlass = new T.Vector2();
/** The place on the ground under a point of the screen, or null for the sky. */
export function groundUnder(x: number, y: number): Point | null {
  ray.setFromCamera(onGlass.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
  const { origin: o, direction: d } = ray.ray;
  if (d.y > -0.05) return null;
  // Step down to where the ray passes below the ground, then halve in on the spot.
  let from = 0, to = 0;
  // What you see there is the ground after it has fallen away around the planet.
  const seen = (t: number) => groundAt(o.x + d.x * t, o.z + d.z * t) - fallAt(d.x * t, d.z * t);
  while (o.y + d.y * to > seen(to)) { from = to; if ((to += 2) > 900) return null; }
  for (let i = 0; i < 8; i++) { const t = (from + to) / 2; if (o.y + d.y * t > seen(t)) from = t; else to = t; }
  return { x: o.x + d.x * to, z: o.z + d.z * to };
}

const centre = new T.Vector3(0, 3, 0);
const indoors = new T.Vector3();
let below: Mine | null = null, zoomAbove = START.zoom;
let dimNow = 0, roomNow: Building | 'ship' | null = null, zoomOut = START.zoom;
let distanceNow = START.zoom, zoomNow = START.zoom, riseNow = 0, pitchNow = START.pitch;
/** Coming closer also brings the camera down, towards eye level. */
const wantedPitch = () => look.pitch * lerp(0.42, 1, smooth(9, 38, look.zoom));
/** In or out of a mine: turn along with the way ahead, and be there at once. */
export function passThrough(turned: number): void { look.yaw += turned; jumped = true; }
/** Over the line where the map joins up. Everything moves along together, so nothing of it shows. */
export function shiftCamera(dx: number, dz: number): void { centre.x += dx; centre.z += dz; camera.position.x += dx; camera.position.z += dz; }
let jumped = false, pitchAbove = START.pitch;
/** Start a game with the camera already in place. */
export function resetCamera(): void { over = null; below = null; Object.assign(look, START); roomNow = null; distanceNow = zoomNow = look.zoom; pitchNow = wantedPitch(); centre.copy(focus); }

/** Pull the camera in when a building would block the view. */
function clearDistance(g: Game, wanted: number): number {
  if (wanted > 24) return distanceNow = wanted; // from up there buildings hide very little
  const dx = sin(look.yaw) * cos(pitchNow), dy = sin(pitchNow), dz = cos(look.yaw) * cos(pitchNow);
  const blocks = g.ship.circles.map(c => ({ ...c, h: groundAt(0, 0) + 5.6 }));
  for (const b of g.s.buildings) if (BLD[b.kind].height) blocks.push({ x: b.x, z: b.z, r: BLD[b.kind].radius + 0.5, h: groundAt(b.x, b.z) + BLD[b.kind].height + 0.5 });
  let clear = wanted;
  search: for (let t = 1.5; t < wanted; t += 0.6) for (const b of blocks)
    if (centre.y + dy * t < b.h && hypot(centre.x + dx * t - b.x, centre.z + dz * t - b.z) < b.r && hypot(centre.x - b.x, centre.z - b.z) > b.r) { clear = max(5, t - 0.8); break search; }
  return distanceNow = clear < distanceNow ? clear : lerp(distanceNow, clear, 0.06);
}

/** Something heavy has hit the ground. k: 1 is right beside it. */
let shock = 0;
export function jolt(k: number): void { shock = max(shock, min(1, k)); }

export function aimGameCamera(g: Game, d: number): void {
  lens();
  const watching = g.cutscene?.kind === 'crew', r = g.s.rover;
  if (g.s.inRover && r && performance.now() - look.draggedAt > 1800 && g.speed > 1.5) look.yaw = turn(look.yaw, r.heading + PI, min(1, d * 0.9));
  // Indoors it comes close and looks down into the room, and goes back out afterwards.
  const here = over ? null : isAboard(g) ? 'ship' : inside(g);
  // Down in a mine it comes close behind the commander and low, and goes back out afterwards.
  const mine = over || watching ? null : mineAt(focus);
  if (mine !== below) {
    if (mine && !below) { zoomAbove = look.zoom; pitchAbove = look.pitch; look.zoom = 13; look.pitch = 0.44; }
    if (!mine && below) { look.zoom = zoomAbove; look.pitch = pitchAbove; }
    below = mine;
    jumped = true;
  }
  showTunnels(mine);
  if (here !== roomNow) {
    if (here && !roomNow) { zoomOut = look.zoom; look.zoom = min(look.zoom, here === 'ship' ? 15 : g.s.inRover ? 27 : 20); }
    if (!here && roomNow) look.zoom = max(look.zoom, zoomOut);
    roomNow = here;
  }
  dimOutside(dimNow = lerp(dimNow, here ? 1 : 0, min(1, d * 4)));
  if (here === 'ship') {
    // Along the middle of the cabin, a little ahead of nobody: beside the commander, or over the bunk.
    const at = offShip(g.ship.heading, { x: 0, z: clamp(toShip(g.ship.heading, g.s).z, -4.6, 5) });
    indoors.set(at.x, groundAt(0, 0) + DECK + 0.8, at.z);
  } else if (here) indoors.set(here.x, groundAt(here.x, here.z) + 1.2, here.z).lerp(focus, 0.45); else indoors.copy(over ?? focus);
  // The camera glides: it zooms, tilts and follows with a little give.
  zoomNow = lerp(zoomNow, look.zoom, min(1, d * 7));
  pitchNow = lerp(pitchNow, here ? max(0.72, look.pitch) : below ? clamp(look.pitch, 0.3, 1.2) : wantedPitch(), min(1, d * (here ? 4 : 9)));
  if (jumped) { zoomNow = look.zoom; pitchNow = below ? look.pitch : wantedPitch(); centre.copy(focus); jumped = false; }
  const far = watching ? 60 : here || below ? distanceNow = zoomNow : clearDistance(g, zoomNow);
  centre.lerp(watching ? focus : indoors, watching ? 1 : min(1, d * lerp(10, 5, smooth(15, 45, zoomNow))));
  const flat = cos(pitchNow) * far;
  camera.position.set(centre.x + sin(look.yaw) * flat, centre.y + sin(pitchNow) * far, centre.z + cos(look.yaw) * flat);
  // Rise over any hill between the camera and the commander.
  let rise = 0;
  if (!below) for (let t = 2; t < flat; t += 1.5) rise = max(rise, (groundAt(centre.x + sin(look.yaw) * t, centre.z + cos(look.yaw) * t) + 0.9 - centre.y) / t * flat - sin(pitchNow) * far);
  riseNow = watching ? 0 : lerp(riseNow, rise, min(1, d * 6));
  camera.position.y = max(camera.position.y + riseNow, groundAt(camera.position.x, camera.position.z) + 1.2);
  // Look a little above the commander when the camera is low, to keep the horizon and sky in the picture.
  camera.lookAt(centre.x, centre.y + (watching ? 0 : far * 0.14 * clamp(1.1 - pitchNow * 1.6, 0, 1)), centre.z);
  if (shock > 0.002) {
    const t = performance.now() / 1000, k = shock * min(1.1, far * 0.022) * (here || below ? 0.4 : 1);
    camera.position.x += sin(t * 61) * k; camera.position.y += sin(t * 73 + 1) * k * 0.8; camera.position.z += sin(t * 67 + 2) * k;
    shock *= Math.exp(-d * 5.5);
  }
  // How far away the ground at the top of the picture is. Low down the camera sees to the horizon.
  const top = pitchNow - camera.fov * PI / 360 - 0.04, reach = g.cutscene ? 500 : top < 0.12 ? 340 : min(340, (camera.position.y - centre.y + 12) / Math.tan(top) + 20);
  showDetail(far < 30, smooth(20, 34, far));
  showRubble(centre, g.cutscene ? 40 : far, g.s.buildings, g.s.roads);
  showTracks(far, centre);
  showLevel(scene, g.cutscene ? 0 : levelFor(far), 3);
  goBelow(below ? lampHere(focus) : null);
  if (below) seeThrough.value.set(camera.position.distanceTo(focus), focus.y - 1.2);
  const calm = g.cutscene || below;
  Object.assign(weather, { dust: calm ? 0 : dustAt(g.s), flare: calm ? 0 : flareAt(g.s), metal: calm ? 0 : metalAt(g.s), shower: calm ? 0 : showerAt(g.s), clock: weather.clock + d });
  light(g.s.time, centre, camera.position, renderer.getPixelRatio(), null, watching ? 70 : far, reach, g.cutscene ? null : camera);
  showAir(centre, far, mist.day, mist.colour, below ? 0 : 1 - dimNow, g.s.buildings);
}

/** Draw a speck of everything once, before play begins: see ready.ts. extra: what is not in the scene yet. */
export function drawAllOnce(extra: T.Object3D[]): void {
  const patch = new T.Mesh(new T.PlaneGeometry(1, 1), cutMaterial); // the ground around a room, see cutGround in world.ts
  patch.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(12), 3));
  patch.receiveShadow = patch.castShadow = true;
  const tinted = new T.InstancedMesh(patch.geometry, kitMaterial, 1), outline = new T.Mesh(patch.geometry, new T.MeshBasicMaterial({ transparent: true })); // for machines that carry coloured rock, and the outline while placing
  tinted.setColorAt(0, new T.Color());
  drawOnce(scene, [...extra, patch, tinted, outline], () => prepare(renderer, scene, camera), () => { bending.value = FALL; sunShadowNow(); drawPicture(renderer, scene, camera, true, true, mist); });
  patch.geometry.dispose();
  tinted.dispose();
}
/** other: a scene to show in place of the planet's surface. */
export const draw = (other: T.Scene | null = null) => { bending.value = other ? 0 : FALL; drawPicture(renderer, other ?? scene, camera, QUALITY[quality].glow, QUALITY[quality].contact, other ? null : mist); bending.value = FALL; };

/* ---------- Sharpness ---------- */
// Start at full quality. If the device cannot keep up, step down a little at a time rather than let the frame rate fall.
const QUALITY = [{ sharp: 1, glow: true, contact: true }, { sharp: 0.85, glow: true, contact: true }, { sharp: 0.85, glow: true, contact: false }, { sharp: 0.85, glow: false, contact: false }, { sharp: 0.7, glow: false, contact: false }, { sharp: 0.6, glow: false, contact: false }];
let quality = 0, slowBefore = 0, zoomThen = 0, waitUntil = 0, easy = 0, firmUntil = 0, settling = 0;
/** How long to leave it alone after a change that did not work out, in milliseconds. Twice as long each time: every change makes all the pictures the frame is built from anew, which can be felt. */
let rest = 30000, firm = 90000;
const times: number[] = [], HITCHES = 4; // so many of the longest frames in each stretch say nothing about the picture
let spent = 0;
export let fps = 0;

export function fitScreen(): void {
  renderer.setPixelRatio(min(devicePixelRatio || 1, 1.75) * QUALITY[quality].sharp);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
/** The game looks through a long lens, which keeps buildings upright and calm. */
export const gameLens = (): number => innerWidth < innerHeight ? 44 : 34;
function lens(): void {
  const wide = gameLens();
  if (camera.fov !== wide) { camera.fov = wide; camera.updateProjectionMatrix(); }
}

const change = (by: 1 | -1) => { const was = QUALITY[quality].sharp; quality += by; if (QUALITY[quality].sharp !== was) fitScreen(); easy = 0; settling = 5; };
export function watchFrameRate(d: number): void {
  if (d > 0.2) { times.length = spent = 0; return; } // came back from the background
  if (settling) { settling--; return; } // the change itself takes a moment
  times.push(d);
  spent += d;
  if (spent < 1.5) return;
  fps = Math.round(times.length / spent);
  // A single hitch must not change the sharpness: that would be a second hitch, and going back a third.
  const steady = times.sort((a, b) => a - b).slice(0, Math.max(1, times.length - HITCHES)), average = steady.reduce((n, t) => n + t, 0) / steady.length, now = performance.now();
  times.length = spent = 0;
  const moved = Math.abs(zoomNow / zoomThen - 1) > 0.15; // the picture itself got easier or harder, so old results say nothing
  zoomThen = zoomNow;
  if (moved) { slowBefore = 0; waitUntil = min(waitUntil, now + 10000); return; }
  if (slowBefore && average > slowBefore * 0.97) { change(-1); slowBefore = 0; waitUntil = now + rest; rest = min(rest * 2, 480000); return; } // it did not help, so put it back and leave it for a while
  slowBefore = 0;
  if (average > 1 / 54) {
    if (now < waitUntil || quality === QUALITY.length - 1) return;
    if (easy < 0) { firmUntil = now + firm; firm = min(firm * 2, 720000); } // the sharper picture was too much after all
    slowBefore = average;
    change(1);
  } else if (quality && average < 1 / 58 && now > firmUntil && ++easy > 6) { change(-1); easy = -3; } // smooth for ten seconds, so try a sharper picture
  else if (easy < 0) easy++;
}
