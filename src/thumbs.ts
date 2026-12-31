// Small pictures of the buildings and rover for the Build and depot sheets, drawn once at the start.
import * as T from 'three';
import { BLD, BUILDINGS, WEAPON_IDS, type BuildingKind, type WeaponId } from './data.ts';
import { GUNS, gunModel } from './guns.ts';
import { LOOK } from './look.ts';
import { buildingModel, discard, meshes } from './models.ts';
import { stillQuarry } from './quarries.ts';
import { stillPost } from './guard.ts';
import { fit, makeVehicle } from './rover.ts';
import { VEHICLES, type VehicleKind } from './vehicles.ts';
import { renderer } from './view.ts';
import { scene as world } from './world.ts';

export const thumbs = {} as Record<BuildingKind | VehicleKind | WeaponId, string>;

export function drawThumbs(): void {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1.6, 0.1, 200), sun = new T.DirectionalLight('#fff', 3), accent = LOOK.accent;
  sun.position.set(5, 9, 7);
  scene.add(sun, new T.HemisphereLight('#c9dcee', LOOK.thumb.ground, 1.2));
  scene.background = new T.Color(LOOK.thumb.back);
  scene.environment = world.environment;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.setPixelRatio(1);
  renderer.setSize(640, 400, false);
  for (const kind of [...BUILDINGS, ...Object.keys(VEHICLES) as VehicleKind[]]) {
    let group: T.Group;
    const drives = kind in VEHICLES;
    if (drives) { const r = makeVehicle(kind as VehicleKind); fit(r, false, false); group = r.group; } else group = kind === 'quarry' ? stillQuarry(accent, 1) : kind === 'turret' || kind === 'searchlight' || kind === 'lamp' ? stillPost(kind, accent, 1) : meshes(buildingModel[kind as BuildingKind](accent));
    const tall = drives ? 0 : BLD[kind as BuildingKind].height, size = kind === 'light' ? 1.9 : drives ? 3.6 : Math.max(BLD[kind as BuildingKind].radius, tall * 0.5);
    scene.add(group);
    camera.position.set(size * 2.6, size * 2, size * 3.4);
    camera.lookAt(0, Math.max(size * 0.42, tall * 0.42), 0);
    renderer.render(scene, camera);
    thumbs[kind] = renderer.domElement.toDataURL('image/jpeg', 0.85);
    discard(group);
  }
  for (const id of WEAPON_IDS) {
    const group = meshes(gunModel(id)), long = GUNS[id].muzzle[2], back = id === 'pistol' ? 0.07 : id === 'plasma' ? 0.33 : 0.28, mid = (long - back) / 2, size = long + back;
    scene.add(group);
    camera.near = 0.01;
    camera.updateProjectionMatrix();
    camera.position.set(size * 1.25, 0.05 + size * 0.45, mid + size * 0.55);
    camera.lookAt(0, id === 'pistol' ? 0.01 : 0.045, mid);
    renderer.render(scene, camera);
    thumbs[id] = renderer.domElement.toDataURL('image/jpeg', 0.85);
    discard(group);
  }
  renderer.toneMapping = T.NoToneMapping;
}
