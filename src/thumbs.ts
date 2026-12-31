// Small pictures of the buildings and rover for the Build and depot sheets, drawn once at the start.
import * as T from 'three';
import { BLD, BUILDINGS, type BuildingKind } from './data.ts';
import { LOOK } from './look.ts';
import { buildingModel, discard, meshes } from './models.ts';
import { makeRover } from './rover.ts';
import { renderer } from './view.ts';
import { scene as world } from './world.ts';

export const thumbs = {} as Record<BuildingKind | 'rover', string>;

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
  for (const kind of [...BUILDINGS, 'rover'] as const) {
    let group: T.Group;
    if (kind === 'rover') { const r = makeRover(); r.arm.visible = r.rack.visible = false; group = r.group; } else group = meshes(buildingModel[kind](accent));
    const tall = kind === 'rover' ? 0 : BLD[kind].height, size = kind === 'rover' ? 3.6 : Math.max(BLD[kind].radius, tall * 0.5);
    scene.add(group);
    camera.position.set(size * 2.6, size * 2, size * 3.4);
    camera.lookAt(0, Math.max(size * 0.42, tall * 0.42), 0);
    renderer.render(scene, camera);
    thumbs[kind] = renderer.domElement.toDataURL('image/jpeg', 0.85);
    discard(group);
  }
  renderer.toneMapping = T.NoToneMapping;
}
