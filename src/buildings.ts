// Draws the base. All buildings of one kind share a single instanced model, so a large base stays fast.
import * as T from 'three';
import { BLD, BUILDINGS, type BuildingKind } from './data.ts';
import type { Placing } from './game.ts';
import { LOOK } from './look.ts';
import { smooth } from './maths.ts';
import { buildingModel, decalMaterial } from './models.ts';
import { showPaths } from './paths.ts';
import { groundAt } from './planet.ts';
import type { Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { kickDust, scene, showPools } from './world.ts';

type Batch = { meshes: T.InstancedMesh[]; room: number };
const helper = new T.Object3D();
let batches = new Map<BuildingKind, Batch>();
const accent = LOOK.accent;
let shown = '';
/** The colour each building's lights throw on the ground at night. */
const POOL: Partial<Record<BuildingKind, string>> = { battery: LOOK.model.statusOk, oxygen: LOOK.model.airGlow, habitat: LOOK.light.pool, workshop: LOOK.light.pool, depot: LOOK.light.pool, pad: LOOK.model.lamp };

function makeBatch(kind: BuildingKind, room: number): Batch {
  const m = buildingModel[kind](accent), meshes: T.InstancedMesh[] = [];
  const add = (shape: T.BufferGeometry, material: T.Material, shadow: boolean) => {
    const mesh = new T.InstancedMesh(shape, material, room);
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.frustumCulled = false;
    meshes.push(mesh);
    scene.add(mesh);
  };
  add(m.solid, kitMaterial, true);
  for (const d of m.decals) add(d.shape, decalMaterial(d), false);
  return { meshes, room };
}
function dropBatch(b: Batch): void { for (const m of b.meshes) { scene.remove(m); m.geometry.dispose(); m.dispose(); } }

export function resetBuildings(): void {
  batches.forEach(dropBatch);
  batches = new Map();
  showPools([], []);
  showPaths([]);
  shown = '';
}

/** Match the drawn base to the saved one. Does nothing when nothing changed. */
export function showBuildings(all: Building[]): void {
  const key = all.length + ':' + all.reduce((n, b) => n + b.built, 0);
  if (key === shown) return;
  shown = key;
  showPaths(all);
  showPools(all.filter(b => b.built >= 1 && POOL[b.kind]).map(b => ({ x: b.x, z: b.z, radius: BLD[b.kind].radius * 2.1, colour: POOL[b.kind]! })),
    all.map(b => ({ x: b.x, z: b.z, radius: BLD[b.kind].radius * 1.7, colour: '#000' })));
  for (const kind of BUILDINGS) {
    const list = all.filter(b => b.kind === kind);
    let batch = batches.get(kind);
    if (!list.length) { if (batch) { dropBatch(batch); batches.delete(kind); } continue; }
    if (!batch || batch.room < list.length) {
      if (batch) dropBatch(batch);
      batches.set(kind, batch = makeBatch(kind, Math.ceil(list.length / 8) * 8));
    }
    list.forEach((b, i) => {
      helper.position.set(b.x, groundAt(b.x, b.z), b.z);
      helper.rotation.set(0, b.angle, 0);
      helper.scale.set(1, Math.max(0.02, smooth(0, 1, b.built)), 1);
      helper.updateMatrix();
      for (const m of batch.meshes) m.setMatrixAt(i, helper.matrix);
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
  }
  const y = groundAt(p.x, p.z), colour = p.problem ? LOOK.placing.bad : LOOK.placing.ok;
  ghost.position.set(p.x, y, p.z);
  ghost.rotation.y = p.angle;
  ring.position.set(p.x, y + 0.25, p.z);
  ring.scale.setScalar(BLD[p.kind].radius + 0.4);
  ghostMaterial.color.set(colour);
  ringMaterial.color.set(colour);
}
