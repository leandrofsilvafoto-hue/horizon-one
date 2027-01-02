// The dark room behind the menus: shows the commander, a building or the rover on a measuring floor. It is drawn in place of the planet while a menu needs it.
import * as T from 'three';
import { BLD, WEAPONS, type BuildingKind, type SlotId, type WeaponId } from './data.ts';
import { GUNS, makeGun } from './guns.ts';
import type { ArmourSlot, GearId } from './gear.ts';
import { LOOK } from './look.ts';
import { clamp, lerp, turn } from './maths.ts';
import { makeMan, type Man, type ToolKind } from './man.ts';
import { LANDED, makeShip } from './ship.ts';
import { buildingModel, discard, meshes } from './models.ts';
import { stillQuarry } from './quarries.ts';
import { stillPost } from './guard.ts';
import { ROOMY, stillRelic } from './relics.ts';
import { cacheRoom, stillCache } from './caches.ts';
import type { CacheId } from './salvage.ts';
import type { PlaceId } from './places.ts';
import { fit as fitOut, makeVehicle, type VehicleMesh } from './rover.ts';
import type { VehicleKind } from './vehicles.ts';
import { el } from './page.ts';
import type { Worn } from './state.ts';
import { wearAlone } from './worn.ts';
import { camera } from './view.ts';
import { scene as world } from './world.ts';

const { sin, cos, PI, max, tan } = Math;
export type Subject = 'commander' | VehicleKind | 'ship' | BuildingKind | WeaponId | `at-${PlaceId}` | `cache-${CacheId}`;
type Fit = { tool?: ToolKind; armour?: readonly GearId[]; primary?: WeaponId | null; sidearm?: WeaponId | null; worn?: Worn; level?: 1 | 2 | 3; arm?: boolean; rack?: boolean; cannon?: 0 | 1 | 2 };
type View = { yaw: number; pitch: number; y: number; size: number }; // size: metres that should fit in the window

const L = LOOK.stage, FOV = 24;
const room = new T.Scene();
room.background = backdrop();
const key = new T.SpotLight(L.key, 1, 0, 0.5, 0.7, 0), left = new T.DirectionalLight(L.rim, L.rimStrength), right = new T.DirectionalLight(L.rim, L.rimStrength * 0.5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0006;
room.add(key, key.target, left, right, new T.HemisphereLight(L.fill[0], L.fill[1], L.fillStrength));
const floor = new T.Mesh(new T.CircleGeometry(1, 96).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: L.floor, roughness: 0.62, metalness: 0.3, transparent: true, alphaMap: fade(), depthWrite: false }));
floor.receiveShadow = true;
const dial = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: rings(), transparent: true, depthWrite: false, opacity: 0.75 }));
dial.position.y = 0.004;
dial.renderOrder = 1;
room.add(floor, dial);

/** A soft light on the wall behind, fading to black at the edges of the screen. */
function backdrop(): T.Texture { return paint([[0, L.haze], [0.55, L.back], [1, L.back]]); }
/** Lets the floor melt into the dark. */
function fade(): T.Texture { return paint([[0, '#fff'], [0.3, '#fff'], [1, '#000']]); }
function paint(stops: [number, string][]): T.Texture {
  const sheet = document.createElement('canvas'), c = sheet.getContext('2d')!, g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
  sheet.width = sheet.height = 512;
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  const t = new T.CanvasTexture(sheet);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

/** Rings and marks for the floor, like the plate of an instrument. */
function rings(): T.Texture {
  const sheet = document.createElement('canvas'), c = sheet.getContext('2d')!, n = 1024;
  sheet.width = sheet.height = n;
  c.translate(n / 2, n / 2);
  c.strokeStyle = L.lines;
  const ring = (r: number, wide: number, a: number, dash: number[] = []) => { c.globalAlpha = a; c.lineWidth = wide; c.setLineDash(dash); c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.setLineDash([]); };
  ring(500, 2, 0.35); ring(330, 3, 0.9); ring(318, 1.5, 0.35); ring(210, 1.5, 0.3, [3, 9]); ring(420, 1.5, 0.25, [40, 14]);
  for (let i = 0; i < 180; i++) {
    const a = i * PI / 90, from = 336, to = i % 15 ? i % 5 ? 344 : 352 : 372;
    c.globalAlpha = i % 15 ? 0.45 : 0.95; c.lineWidth = i % 15 ? 1.5 : 3;
    c.beginPath(); c.moveTo(sin(a) * from, cos(a) * from); c.lineTo(sin(a) * to, cos(a) * to); c.stroke();
  }
  c.globalAlpha = 0.3; c.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; c.beginPath(); c.moveTo(sin(a) * 380, cos(a) * 380); c.lineTo(sin(a) * 500, cos(a) * 500); c.stroke(); }
  const t = new T.CanvasTexture(sheet);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Where to look for each piece of gear, and where on the suit its line ends. */
const GEAR: Record<SlotId | ArmourSlot, View & { at: [number, number, number] }> = {
  head: { yaw: 0.45, pitch: 0.06, y: 1.66, size: 0.85, at: [0.09, 1.76, 0.1] },
  chest: { yaw: 0.35, pitch: 0.08, y: 1.34, size: 1.15, at: [0.08, 1.4, 0.2] },
  arms: { yaw: 0.75, pitch: 0.08, y: 1.22, size: 1.3, at: [0.25, 1.47, 0.03] },
  legs: { yaw: 0.4, pitch: 0.08, y: 0.5, size: 1.35, at: [0.12, 0.56, 0.1] },
  tool: { yaw: -0.75, pitch: 0.1, y: 1.2, size: 1.65, at: [-0.25, 1.12, 0.42] },
  pack: { yaw: PI - 0.55, pitch: 0.12, y: 1.36, size: 1.35, at: [0, 1.42, -0.25] },
  air: { yaw: PI + 0.95, pitch: 0.1, y: 1.4, size: 1.25, at: [-0.19, 1.42, -0.17] },
  suit: { yaw: 0.3, pitch: 0.08, y: 1.3, size: 1.5, at: [0.1, 1.5, 0.14] },
  primary: { yaw: PI + 0.45, pitch: 0.12, y: 1.4, size: 1.6, at: [0.12, 1.62, -0.3] },
  sidearm: { yaw: -0.95, pitch: 0.06, y: 1.0, size: 1.3, at: [-0.23, 0.9, 0.03] },
};
/** Seen from the front, the things on the back are pointed at where they stick out. */
const FRONT: Partial<Record<SlotId | ArmourSlot, [number, number, number]>> = { pack: [0.11, 1.57, -0.2], air: [0.19, 1.43, -0.17] };
const WHOLE: View = { yaw: 0.42, pitch: 0.07, y: 0.98, size: 2.15 };

const SIZE: Record<string, number> = { light: 2, heavy: 3.7, digger: 4.4 };
const isGun = (to: string): to is WeaponId => to in WEAPONS;
const isPlace = (to: string): to is `at-${PlaceId}` => to.startsWith('at-');
const isCache = (to: string): to is `cache-${CacheId}` => to.startsWith('cache-');
/** Things that lie out on the planet: how wide and how high they are. */
const roomOf = (to: string): [number, number] | null => isPlace(to) ? ROOMY[to.slice(3) as PlaceId] : isCache(to) ? cacheRoom(to.slice(6) as CacheId) : null;
const drives = (to: string): to is VehicleKind => to in SIZE;
let vehicle: VehicleMesh | null = null;
let subject: Subject | null = null, thing: T.Object3D | null = null, man: Man | null = null, clear = () => {};
let level: 1 | 2 | 3 = 1, tool: ToolKind = 'drill';
/** The real thing that is shown, with its damage and dust, or none for something new. */
let worn: Worn | undefined, dress: ReturnType<typeof wearAlone> | undefined;
let gear: SlotId | ArmourSlot | null = null, view: View = WHOLE, now: View = { ...WHOLE }, spun = 0, spin = 0, touched = 0, time = 0;

/** Show something, or null to go back to the planet. */
export function setStage(to: Subject | null, fit: Fit = {}): void {
  const same = to === subject && (fit.level ?? 1) === level;
  worn = fit.worn;
  tool = fit.tool ?? 'drill';
  if (!same) {
    dress = undefined;
    clear();
    clear = () => {};
    thing = man = vehicle = null;
    subject = to;
    level = fit.level ?? 1;
    if (!to) { camera.clearViewOffset(); return; }
    if (to === 'commander') { const m = man = makeMan(LOOK.accent, 1, true); thing = m.group; clear = () => m.discard(); }
    else if (to === 'ship') { const s = makeShip(LOOK.accent); s.pose(LANDED); thing = s.group; clear = () => s.discard(); }
    else if (isGun(to)) {
      // On two thin pins over the floor, in the middle of its own length.
      const group = thing = new T.Group(), gun = makeGun(to), long = GUNS[to].muzzle[2];
      gun.position.set(0, 0.42, -(long - (to === 'pistol' ? 0.07 : 0.3)) / 2);
      group.add(gun);
      clear = () => discard(group);
    }
    else if (isPlace(to)) { const group = thing = stillRelic(to.slice(3) as PlaceId); clear = () => discard(group); }
    else if (isCache(to)) { const group = thing = stillCache(to.slice(6) as CacheId); clear = () => discard(group); }
    else { const group = thing = drives(to) ? (vehicle = makeVehicle(to)).group : to === 'quarry' ? stillQuarry(LOOK.accent, level) : to === 'turret' || to === 'searchlight' || to === 'lamp' ? stillPost(to, LOOK.accent, level) : meshes(buildingModel[to](LOOK.accent, level)); clear = () => discard(group); dress = vehicle?.wear ?? wearAlone(group); }
    room.add(thing);
    room.environment = world.environment;
    room.environmentIntensity = 0.8;
    const out = roomOf(to), r = to === 'commander' ? 1.05 : isGun(to) ? to === 'pistol' ? 0.22 : 0.55 : drives(to) ? SIZE[to] : to === 'ship' ? 8.5 : out ? out[0] : BLD[to as BuildingKind].radius;
    view = to === 'commander' ? WHOLE : isGun(to) ? { yaw: 1.15, pitch: 0.2, y: 0.46, size: to === 'pistol' ? 0.46 : to === 'plasma' ? 1.16 : 1.04 } : to === 'ship' ? { yaw: 0.75, pitch: 0.3, y: 2.6, size: 23 } : out ? { yaw: 0.6, pitch: 0.3, y: out[1] * 0.45, size: max(r * 2.3, out[1] * 1.35) } : { yaw: 0.6, pitch: 0.42, y: drives(to) ? SIZE[to] * 0.45 : max(0.3, BLD[to as BuildingKind].height * 0.42), size: (1 + 0.1 * (level - 1)) * (to === 'quarry' ? 1.25 : 1) * max(r * 2.75, drives(to) ? 0 : BLD[to as BuildingKind].height * 1.4) };
    now = { ...view, size: view.size * 1.12 };
    gear = null;
    spun = spin = 0;
    floor.scale.setScalar(r * 5);
    dial.scale.set(r * 1.62, 1, r * 1.62);
    key.position.set(r * 3, r * 6, r * 5);
    key.intensity = L.keyStrength;
    Object.assign(key.shadow.camera, { near: r, far: r * 16 });
    key.shadow.camera.updateProjectionMatrix();
    left.position.set(-5, 3.4, -5); right.position.set(6, 2, -4);
  }
  man?.wear(fit.primary ?? null, fit.sidearm ?? null, null);
  man?.dress(fit.armour ?? []);
  if (vehicle) fitOut(vehicle, !!fit.arm, !!fit.rack, fit.cannon);
}
/** Turn the commander to show one piece of gear, or null for all of them. */
export function showGear(slot: SlotId | ArmourSlot | null): void { gear = slot; spun = 0; }
/** Work out the commander's fine body while the game starts, so the menu opens at once. */
export const readyStage = () => makeMan(LOOK.accent, 1, true).discard();

/** Draw the room once with the commander in it, so that the first menu opens without a stop. Before the camera is set for the planet. */
export function drawStageOnce(drawIt: (room: T.Scene) => void): void {
  setStage('commander');
  drawIt(moveStage(0)!);
  setStage(null);
}

/** Move everything on and return the scene to draw, or null when no menu needs it. */
export function moveStage(d: number): T.Scene | null {
  if (!thing) return null;
  time += d;
  dress?.(worn ?? {}, 0.3);
  const want = gear ? GEAR[gear] : view, ease = 1 - Math.exp(-d * 5.5);
  if (man) man.move({ x: 0, z: 0, heading: 0, working: !gear || gear === 'tool', tool, still: true }, d);
  else if (performance.now() - touched > 2500) spun += d * 0.16;
  spin = lerp(spin, 0, 1 - Math.exp(-d * 4));
  spun += spin * d;
  now = { yaw: turn(now.yaw, want.yaw + spun, ease), pitch: lerp(now.pitch, want.pitch, ease), y: lerp(now.y, want.y, ease), size: lerp(now.size, want.size, ease) };

  // Fit it into the empty window the page leaves for it.
  const hole = el('sheetBody').querySelector('.window')?.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
  thing.visible = floor.visible = dial.visible = hole.height > 70; // on a phone held sideways a large tree can take all of it
  const metres = now.size / max(60, Math.min(hole.height * 0.9, hole.width * (man ? 2.1 : 1.05))), far = metres * innerHeight / (2 * tan(FOV * PI / 360));
  camera.fov = FOV;
  camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - hole.x - hole.width / 2, innerHeight / 2 - hole.y - hole.height / 2, innerWidth, innerHeight);
  camera.position.set(sin(now.yaw) * cos(now.pitch) * far, now.y + sin(now.pitch) * far, cos(now.yaw) * cos(now.pitch) * far);
  camera.lookAt(0, now.y, 0);
  camera.updateMatrixWorld();
  // The lights stay with the camera, so every side is lit well.
  for (const [light, a, y, n] of [[key, 0.75, 1.15, 5], [left, PI - 0.75, 0.5, 5], [right, PI + 0.85, 0.35, 5]] as const) light.position.set(sin(now.yaw + a) * n * now.size / 2, now.size * y * 2, cos(now.yaw + a) * n * now.size / 2);
  key.target.position.set(0, now.y * 0.6, 0);
  dial.rotation.y = time * 0.02;
  return room;
}

const spot = new T.Vector3();
/** Where a piece of gear is on the screen. */
export function gearOnScreen(slot: SlotId | ArmourSlot): { x: number; y: number } {
  spot.set(...(gear ? GEAR[slot].at : FRONT[slot] ?? GEAR[slot].at)).project(camera);
  return { x: (spot.x + 1) / 2 * innerWidth, y: (1 - spot.y) / 2 * innerHeight };
}

/* Drag in the window to turn it. */
let drag = NaN;
const body = el('sheetBody');
body.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('.window')) { drag = e.clientX; touched = performance.now(); (e.target as HTMLElement).setPointerCapture(e.pointerId); } });
body.addEventListener('pointermove', e => { if (drag !== drag) return; const by = e.clientX - drag; drag = e.clientX; spun -= by * 0.01; spin = clamp(-by * 0.25, -3, 3); touched = performance.now(); });
for (const t of ['pointerup', 'pointercancel']) body.addEventListener(t, () => { drag = NaN; });
