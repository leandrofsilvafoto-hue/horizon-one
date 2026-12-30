// The planet you see: ground, rocks, deposits, sky, sun and dust.
import * as T from 'three';
import { DAY, MINERALS, type DepositKind } from './data.ts';
import { hasOre, type Deposit } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, lerp, smooth } from './maths.ts';
import { depositShape, rockShape, solidMaterial } from './models.ts';
import { CELL, CELLS, SIZE, depositSpots, exactHeight, groundAt, heights, noise, rocks, stars as starSpots } from './planet.ts';

const { sin, cos, max, abs, hypot, PI } = Math;
export const scene = new T.Scene();
const fog = new T.Fog('#000', LOOK.fog.near, LOOK.fog.far);
scene.fog = fog;
const helper = new T.Object3D();

/* ---------- Ground and rocks ---------- */
{
  const g = new T.BufferGeometry(), places: number[] = [], colours: number[] = [], index: number[] = [], L = LOOK.ground;
  const low = new T.Color(L.low), mid = new T.Color(L.mid), high = new T.Color(L.high), cliff = new T.Color(L.cliff), c = new T.Color();
  for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) {
    const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, q = j * (CELLS + 1) + i, h = heights[q];
    const steep = hypot(exactHeight(x + 3, z) - exactHeight(x - 3, z), exactHeight(x, z + 3) - exactHeight(x, z - 3)) / 6;
    c.copy(low).lerp(mid, smooth(-9, -1, h)).lerp(high, smooth(2, 12, h) * 0.9).lerp(cliff, smooth(0.42, 0.8, steep)).multiplyScalar(0.93 + noise(x / 5, z / 5) * 0.13);
    places.push(x, h, z);
    colours.push(c.r, c.g, c.b);
    if (i < CELLS && j < CELLS) index.push(q, q + CELLS + 1, q + 1, q + CELLS + 1, q + CELLS + 2, q + 1);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const ground = new T.Mesh(g, solidMaterial);
  ground.receiveShadow = true;
  scene.add(ground);

  const field = new T.InstancedMesh(rockShape(), solidMaterial, rocks.length);
  field.castShadow = field.receiveShadow = true;
  field.frustumCulled = false;
  rocks.forEach((r, i) => {
    helper.position.set(r.x, groundAt(r.x, r.z) + r.size * 0.2, r.z);
    helper.rotation.set(r.rx, r.ry, r.rz);
    helper.scale.set(r.size, r.size * r.flat, r.size);
    helper.updateMatrix();
    field.setMatrixAt(i, helper.matrix);
  });
  scene.add(field);
}

/* ---------- Deposits ---------- */
const depositMeshes = {} as Record<DepositKind, T.InstancedMesh>;
const depositSlot: number[] = [];
const depositShown: number[] = [];
for (const kind of MINERALS) {
  const mine = depositSpots.filter(d => d.kind === kind), mesh = new T.InstancedMesh(depositShape(kind), solidMaterial, mine.length);
  mine.forEach((d, i) => { depositSlot[d.id] = i; });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  depositMeshes[kind] = mesh;
}
/** Resize any deposit whose amount changed since the last call. */
export function showDeposits(deposits: Deposit[]): void {
  for (const d of deposits) {
    if (depositShown[d.id] === d.amount) continue;
    depositShown[d.id] = d.amount;
    helper.position.set(d.x, groundAt(d.x, d.z) - 0.1, d.z);
    helper.rotation.set(0, d.angle, 0);
    helper.scale.setScalar(hasOre(d) ? d.size * (0.5 + 0.5 * d.amount / d.full) : 0.0001);
    helper.updateMatrix();
    depositMeshes[d.kind].setMatrixAt(depositSlot[d.id], helper.matrix);
    depositMeshes[d.kind].instanceMatrix.needsUpdate = true;
  }
}

/* ---------- Dust and sparks ---------- */
const PUFFS = 160;
const puffs = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0 }));
const puffMesh = new T.InstancedMesh(new T.OctahedronGeometry(0.16), new T.MeshBasicMaterial(), PUFFS);
puffMesh.frustumCulled = false;
const puffColour = new T.Color('#fff');
for (let i = 0; i < PUFFS; i++) puffMesh.setColorAt(i, puffColour);
scene.add(puffMesh);
let nextPuff = 0;
export function puff(x: number, y: number, z: number, colour: string, count: number, spread = 3, size = 1): void {
  for (let i = 0; i < count; i++) {
    nextPuff = (nextPuff + 1) % PUFFS;
    Object.assign(puffs[nextPuff], { x, y, z, vx: (Math.random() - 0.5) * spread, vy: Math.random() * spread * 0.8, vz: (Math.random() - 0.5) * spread, life: 1, size: size * (0.6 + Math.random()) });
    puffMesh.setColorAt(nextPuff, puffColour.set(colour));
  }
  puffMesh.instanceColor!.needsUpdate = true;
}
export function movePuffs(d: number): void {
  puffs.forEach((p, i) => {
    if (p.life > 0) { p.life -= d * 1.1; p.vy -= d * 3; p.x += p.vx * d; p.y += p.vy * d; p.z += p.vz * d; }
    helper.position.set(p.x, p.y, p.z);
    helper.rotation.set(i, p.life * 5, 0);
    helper.scale.setScalar(max(0.0001, p.life * p.size));
    helper.updateMatrix();
    puffMesh.setMatrixAt(i, helper.matrix);
  });
  puffMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- Sky and light ---------- */
const L = LOOK.light;
const fill = new T.HemisphereLight(L.skyFill, L.groundFill, 2), sun = new T.DirectionalLight(L.sunDay, 3), lamp = new T.PointLight(L.lamp, 0, 26, 1.3);
sun.castShadow = true;
sun.shadow.mapSize.set(L.shadowMap, L.shadowMap);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 10, far: 320 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.06;
scene.add(fill, sun, sun.target, lamp);

const top = { value: new T.Color() }, horizon = { value: new T.Color() };
const dome = new T.Mesh(new T.SphereGeometry(1200, 24, 16), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: { top, horizon },
  vertexShader: 'varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform vec3 top, horizon; varying vec3 p; void main() { gl_FragColor = vec4(mix(horizon, top, smoothstep(0., .55, p.y)), 1.);\n#include <colorspace_fragment>\n}',
}));
dome.renderOrder = -3;
const starShape = new T.BufferGeometry();
starShape.setAttribute('position', new T.Float32BufferAttribute(starSpots.map(v => v * 1100), 3));
const starMaterial = new T.PointsMaterial({ color: LOOK.stars, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const starField = new T.Points(starShape, starMaterial);
starField.renderOrder = -2;
const giantMaterial = new T.MeshBasicMaterial({ fog: false, transparent: true }), ringMaterial = new T.MeshBasicMaterial({ color: LOOK.giant.ring, fog: false, transparent: true, side: T.DoubleSide });
const giant = new T.Mesh(new T.SphereGeometry(120, 40, 28), giantMaterial), ring = new T.Mesh(new T.RingGeometry(160, 215, 72), ringMaterial);
ring.rotation.set(1.25, 0.35, 0);
giant.position.set(-520, 330, -820);
giant.add(ring);
const heaven = new T.Group();
heaven.add(dome, starField, giant);
scene.add(heaven);

const mixed = new T.Color(), other = new T.Color();
const skyColour = (i: 0 | 1, day: number, dusk: number) => mixed.set(LOOK.sky.night[i]).lerp(other.set(LOOK.sky.day[i]), day).lerp(other.set(LOOK.sky.dusk[i]), dusk);

/** Set the sky and light for a time of day, centred on what the camera looks at. */
export function light(time: number, centre: T.Vector3, camera: T.Vector3): void {
  const angle = time / DAY * 2 * PI, h = sin(angle), day = smooth(-0.08, 0.35, h), dusk = smooth(0.42, 0.05, abs(h - 0.04)), G = LOOK.giant;
  top.value.copy(skyColour(0, day, dusk * 0.6));
  horizon.value.copy(skyColour(1, day, dusk * 0.75));
  fog.color.copy(horizon.value);
  starMaterial.opacity = 1 - day;
  giantMaterial.color.set(G.night).lerp(other.set(G.day), day);
  giantMaterial.opacity = lerp(G.opacityNight, G.opacityDay, day);
  ringMaterial.opacity = lerp(G.ringNight, G.ringDay, day);
  const night = h < 0, a = night ? 0.9 : clamp(angle % (2 * PI), 0.28, PI - 0.28);
  sun.position.set(centre.x + cos(a) * 120, centre.y + sin(a) * 110 + 18, centre.z + 55);
  sun.target.position.copy(centre);
  sun.intensity = lerp(L.sunStrength[0], L.sunStrength[1], day);
  sun.color.set(night ? L.moon : L.sunDay).lerp(other.set(L.sunDusk), dusk * 0.6);
  fill.intensity = lerp(L.fillStrength[0], L.fillStrength[1], day);
  lamp.intensity = (1 - day) * L.lampStrength;
  lamp.position.set(centre.x, centre.y + 4, centre.z);
  heaven.position.copy(camera);
}
