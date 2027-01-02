// Draws the base. All buildings of one kind share a single instanced model, so a large base stays fast.
import * as T from 'three';
import { BLD, BUILDINGS, type BuildingKind } from './data.ts';
import type { Placing } from './game.ts';
import { doorOpen } from './inside.ts';
import { LOOK } from './look.ts';
import { smooth } from './maths.ts';
import { buildingModel, decalMaterial, glassMaterial, type Door } from './models.ts';
import { groundAt } from './planet.ts';
import { levelOf, type Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { planOf } from './plans.ts';
import { canWear, setWear } from './worn.ts';
import { kickDust, scene, showLamplight, showPools, type Pool } from './world.ts';

type Batch = { meshes: T.InstancedMesh[]; list: Building[]; door?: { mesh: T.InstancedMesh; at: Door['at'] }; room: number };
const helper = new T.Object3D();
let batches = new Map<string, Batch>();
const accent = LOOK.accent;
let shown = '', plotted = '';
/** The colour each building's lights throw on the ground at night. */
const POOL: Partial<Record<BuildingKind, string>> = { battery: LOOK.model.statusOk, armory: LOOK.accent, medical: LOOK.model.airGlow, oxygen: LOOK.model.airGlow, habitat: LOOK.light.pool, workshop: LOOK.light.pool, depot: LOOK.light.pool, pad: LOOK.model.lamp };

function makeBatch(kind: BuildingKind, level: 1 | 2 | 3, room: number): Batch {
  const m = buildingModel[kind](accent, level), meshes: T.InstancedMesh[] = [], batch: Batch = { meshes, list: [], room };
  const add = (shape: T.BufferGeometry, material: T.Material, shadow: boolean) => {
    const mesh = new T.InstancedMesh(shape, material, room);
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.frustumCulled = false;
    meshes.push(mesh);
    scene.add(mesh);
  };
  add(m.solid, kitMaterial, true);
  for (const d of m.decals) add(d.shape, decalMaterial(d), false);
  if (m.glass) { add(m.glass, glassMaterial, false); meshes[meshes.length - 1].renderOrder = 1; }
  if (m.door) { add(m.door.shape, kitMaterial, true); batch.door = { mesh: meshes[meshes.length - 1], at: m.door.at }; }
  canWear(meshes, room);
  return batch;
}
/** Not drawn, but still throws the building's shadow, so a room stays dim while its roof is off. */
const unseen = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
let roof: T.Mesh | null = null, opened: Building | null = null;
const nowhere = new T.Matrix4().makeScale(0, 0, 0);
const roofs = new Map<string, number>(), DOWN = new T.Vector3(0, -1, 0);
/** How high a finished building is at a place in its own plan, in metres above the ground. */
export function roofAt(kind: BuildingKind, x: number, z: number, level = 1): number {
  const key = `${kind}${level}:${x},${z}`, known = roofs.get(key), batch = batches.get(kind + level), shape = batch?.meshes[0];
  if (known !== undefined || !shape) return known ?? BLD[kind].height;
  const fine = (shape.userData.fine ?? shape.geometry) as T.BufferGeometry, glass = batch!.meshes.find(m => m.material === glassMaterial)?.geometry;
  const ray = new T.Raycaster(new T.Vector3(x, 60, z), DOWN), hits = [fine, glass].flatMap(g => g ? ray.intersectObject(new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }))) : []);
  const top = Math.max(0, ...hits.map(h => h.point.y));
  roofs.set(key, top);
  return top;
}
function dropBatch(b: Batch): void { for (const m of b.meshes) { scene.remove(m); m.geometry.dispose(); m.dispose(); } }

/** For the cover of the game: which kinds are in the picture, and whether any of them is close enough for its shadow to count. */
export function inPicture(seen: (kind: string) => boolean, shadows: boolean): void {
  for (const [name, { meshes }] of batches) meshes.forEach(m => { m.visible = seen(name.slice(0, -1)); if (m.material === kitMaterial) m.castShadow = shadows; });
}
export function resetBuildings(): void {
  batches.forEach(dropBatch);
  batches = new Map();
  liftRoof(null);
  showPools([], []);
  showLamplight('buildings', []);
  shown = plotted = '';
}

/** Leave one building out, because the commander is inside it. Its shadow stays. */
function liftRoof(b: Building | null): void {
  if (opened === b) return;
  opened = b;
  if (roof) { roof.geometry.dispose(); roof.removeFromParent(); roof = null; }
  if (!b) return;
  roof = new T.Mesh(buildingModel[b.kind](accent, levelOf(b)).solid, unseen);
  roof.castShadow = true;
  roof.position.set(b.x, groundAt(b.x, b.z), b.z);
  roof.rotation.y = b.angle;
  scene.add(roof);
}

/** The lamp over a door shines on the ground before it. */
function doorLight(b: Building): Pool[] {
  const door = planOf(b)?.door;
  if (!door) return [];
  const s = Math.sin(b.angle), c = Math.cos(b.angle), wide = door.wide * 0.6 + 2.2, z = door.z + wide * 0.55;
  return [{ x: b.x + door.x * c + z * s, z: b.z - door.x * s + z * c, radius: wide, colour: LOOK.light.flood, angle: b.angle, long: 1.15 }];
}
/** Match the drawn base to the saved one. Does nothing when nothing changed. */
export function showBuildings(all: Building[], inside: Building | null = null): void {
  liftRoof(inside);
  arrange(all, inside);
  for (const { meshes, list } of batches.values()) list.forEach((b, i) => setWear(meshes[0], i, b, b.id)); // the others share it
}
function arrange(all: Building[], inside: Building | null): void {
  const key = all.length + ':' + all.reduce((n, b) => n + b.built + doorOpen(b) + levelOf(b) * 7, 0) + ':' + (inside ? all.indexOf(inside) : '');
  if (key === shown) return;
  shown = key;
  const plot = all.map(b => b.id + (b.built >= 1 ? '+' : '')).join(), grown = plot !== plotted; // not at every step of the work: laying all the light out again cost time in every frame while something was being built
  plotted = plot;
  if (grown) {  showPools(all.filter(b => b.built >= 1 && POOL[b.kind]).map(b => ({ x: b.x, z: b.z, radius: BLD[b.kind].radius * 2.1, colour: POOL[b.kind]! })),
    all.map(b => ({ x: b.x, z: b.z, radius: BLD[b.kind].radius * 1.7, colour: '#000' })));
    showLamplight('buildings', [{ x: 0, z: 0, radius: 9, colour: LOOK.light.flood }, ...all.filter(b => b.built >= 1).flatMap(doorLight)]); }
  for (const kind of BUILDINGS) for (const level of [1, 2, 3] as const) {
    const name = kind + level, list = all.filter(b => b.kind === kind && levelOf(b) === level);
    let batch = batches.get(name);
    if (!list.length) { if (batch) { dropBatch(batch); batches.delete(name); } continue; }
    if (!batch || batch.room < list.length) {
      if (batch) dropBatch(batch);
      batches.set(name, batch = makeBatch(kind, level, Math.ceil(list.length / 8) * 8));
    }
    batch.list = list;
    list.forEach((b, i) => {
      helper.position.set(b.x, groundAt(b.x, b.z), b.z);
      helper.rotation.set(0, b.angle, 0);
      helper.scale.set(1, Math.max(0.02, smooth(0, 1, b.built)), 1);
      helper.updateMatrix();
      for (const m of batch.meshes) m.setMatrixAt(i, b === inside ? nowhere : helper.matrix);
      if (batch.door && b !== inside) batch.door.mesh.setMatrixAt(i, leaf.makeTranslation(...batch.door.at).multiply(squash.makeScale(1, 1 - doorOpen(b) * 0.94, 1)).premultiply(helper.matrix));
    });
    for (const m of batch.meshes) { m.count = list.length; m.instanceMatrix.needsUpdate = true; }
  }
}

export function buildingDust(all: Building[]): void {
  for (const b of all) if (b.built < 1 && Math.random() < 0.4) {
    const spread = BLD[b.kind].radius * 2;
    kickDust(b.x + (Math.random() - 0.5) * spread, groundAt(b.x, b.z) + 0.4, b.z + (Math.random() - 0.5) * spread, 1, 3, 1.5);
  }
}

/* ---------- The outline while placing ---------- */
const ghostMaterial = new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false });
const ringMaterial = new T.MeshBasicMaterial({ transparent: true, opacity: 0.9, side: T.DoubleSide, depthTest: false });
const ring = new T.Mesh(new T.RingGeometry(0.94, 1, 40).rotateX(-Math.PI / 2), ringMaterial);
const ghost = new T.Group();
ring.visible = ghost.visible = false;
scene.add(ring, ghost);
const leaf = new T.Matrix4(), squash = new T.Matrix4();
let ghostKind: BuildingKind | null = null;

export function showPlacing(p: Placing | null): void {
  ring.visible = ghost.visible = !!p;
  if (!p) return;
  if (ghostKind !== p.kind) {
    ghostKind = p.kind;
    ghost.children.forEach(c => (c as T.Mesh).geometry.dispose());
    ghost.clear();
    const m = buildingModel[p.kind](accent);
    ghost.add(new T.Mesh(m.solid, ghostMaterial));
    if (m.door) { const d = new T.Mesh(m.door.shape, ghostMaterial); d.position.set(...m.door.at); ghost.add(d); }
  }
  const y = groundAt(p.x, p.z), colour = p.problem ? LOOK.placing.bad : LOOK.placing.ok;
  ghost.position.set(p.x, y, p.z);
  ghost.rotation.y = p.angle;
  ring.position.set(p.x, y + 0.25, p.z);
  ring.scale.setScalar(BLD[p.kind].radius + 0.4);
  ghostMaterial.color.set(colour);
  ringMaterial.color.set(colour);
}
