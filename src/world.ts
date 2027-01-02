// The planet you see: ground, rocks, deposits, sky, sun and dust.
import * as T from 'three';
import type { VehicleKind } from './vehicles.ts';
import { crags, cragsLeft, type CragKind } from './crags.ts';
import { DAY, MINERALS, type DepositKind } from './data.ts';
import { hasOre, type Deposit } from './game.ts';
import { simpler } from './far.ts';
import { LOOK } from './look.ts';
import { HALF, ROUND, clamp, lerp, near, smooth, type Point } from './maths.ts';
import { nearMouth } from './mines.ts';
import { CELL, CELLS, changedCorners, cornerAt, depositSpots, exactHeight, groundAt, holeAt, holeAtCorner, noise, rocks, stars as starSpots, type Rock } from './planet.ts';
import { placeNear } from './places.ts';
import { siteAt } from './sites.ts';
import { PILLARS, pillarUnits } from './pillars.ts';
import { FALL, bending } from './round.ts';
import { archShape, boulderShapes, cliffShapes, columnShapes, depositShape } from './stones.ts';
import { cragMaterial, cut, cutMaterial, oreMaterial, oreShine, rockMaterial, softSpot } from './surfaces.ts';

const { sin, cos, abs, hypot, PI } = Math;
export const scene = new T.Scene();
const fog = new T.Fog('#000', LOOK.fog.near, LOOK.fog.far);
scene.fog = fog;
const helper = new T.Object3D();

/* ---------- The bend of the planet ---------- */
/** Where the camera is, for what follows. */
const eyeNow = new T.Vector3(), lowered = new T.Sphere(), touches = T.Frustum.prototype.intersectsSphere;
// Things far away are drawn lower than they stand, see surfaces.ts. So something can be in the picture where it is drawn, and for shadows, which are not bent, where it stands.
T.Frustum.prototype.intersectsSphere = function (ball: T.Sphere): boolean {
  if (touches.call(this, ball)) return true;
  if (bending.value === 0) return false;
  const away = hypot(ball.center.x - eyeNow.x, ball.center.z - eyeNow.z), falls = away * away * FALL;
  if (away > 800) return false; // the giant and the stars are not bent
  lowered.center.copy(ball.center).y -= falls;
  lowered.radius = ball.radius + (2 * away + ball.radius) * ball.radius * FALL; // the far side of it hangs lower still
  return touches.call(this, lowered);
};

/* ---------- Things scattered over the planet ---------- */
/** Many copies of one shape, of which only those near the camera and in view are drawn. Those further away use a plainer shape. */
type Field = { mesh: T.InstancedMesh; plain: T.InstancedMesh; places: { x: number; z: number }[]; poses: T.Matrix4[]; small: boolean; wide: number; casting: number };
const fields: Field[] = [], CLOSE = 38; // metres from the camera within which the full shapes are used
const ROOM = 700; // the most copies of one shape that are drawn at a time
let stale = true;
const seenFrom = new T.Matrix4(), seeing = new T.Matrix4(), view = new T.Frustum(), ballAt = new T.Sphere(), lastCentre = new T.Vector2(Infinity, 0);
function scatter(shape: T.BufferGeometry, material: T.Material, places: { x: number; z: number }[], small = false, wide = small ? 5 : 16, far: number | T.BufferGeometry = 0.2): Field {
  const [mesh, plain] = [shape, typeof far === 'number' ? simpler(shape, far) : far].map(s => new T.InstancedMesh(s, material, Math.min(ROOM, places.length))), f: Field = { mesh, plain, places, poses: places.map(() => new T.Matrix4()), small, wide, casting: 0 };
  for (const m of [mesh, plain]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  // Of those far away only the first few can throw a shadow into the picture, see keepNear.
  let all = 0;
  plain.onBeforeShadow = () => { all = plain.count; plain.count = f.casting; };
  plain.onAfterShadow = () => { plain.count = all; };
  scene.add(mesh, plain);
  fields.push(f);
  return f;
}
const placed = new T.Matrix4(), silent: T.Matrix4[] = [], spare: T.Matrix4[] = [], sunThen = new T.Vector3();
/** Draw only what lies within `reach` metres of a place and, given a camera, in its picture. Some room is left around the edges for shadows that fall into it.
    Things on the far side of the line where the map joins up are drawn in their copy on this side. */
function keepNear(x: number, z: number, reach: number, camera: T.PerspectiveCamera | null): void {
  if (camera) { camera.updateMatrixWorld(); eyeNow.copy(camera.position); seeing.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse); } else { eyeNow.set(x, 0, z); seeing.identity(); }
  if (!stale && seeing.equals(seenFrom) && lastCentre.x === x && lastCentre.y === z && sunThen.dot(sunWay) > 0.9998) return;
  lastCentre.set(x, z);
  layGround(x, z, reach);
  seenFrom.copy(seeing);
  view.setFromProjectionMatrix(seeing);
  stale = false;
  const eye = camera?.position, ground = groundAt(x, z), lit = sun.shadow.camera.right + 14;
  sunThen.copy(sunWay);
  for (const f of fields) {
    const far = (f.small ? Math.min(reach, 170) : reach) + 14;
    ballAt.radius = f.wide;
    let n = 0, m = 0;
    silent.length = 0;
    for (let i = 0; i < f.places.length; i++) {
      const p = f.places[i], pose = f.poses[i];
      let dx = p.x - x, dz = p.z - z, over = 0, along = 0;
      if (dx > HALF) over = -ROUND; else if (dx < -HALF) over = ROUND;
      if (dz > HALF) along = -ROUND; else if (dz < -HALF) along = ROUND;
      dx += over; dz += along;
      if (abs(dx) > far || abs(dz) > far || hypot(dx, dz) > far || !pose.elements[15]) continue;
      placed.copy(pose);
      placed.elements[12] += over; placed.elements[14] += along;
      if (camera) {
        ballAt.center.setFromMatrixPosition(placed);
        const ex = ballAt.center.x - eyeNow.x, ez = ballAt.center.z - eyeNow.z;
        ballAt.center.y -= (ex * ex + ez * ez) * bending.value;
        if (!touches.call(view, ballAt)) continue;
      }
      if (!eye || hypot(x + dx - eye.x, groundAt(p.x, p.z) - eye.y, z + dz - eye.z) < CLOSE + f.wide) { if (n < ROOM) f.mesh.setMatrixAt(n++, placed); continue; }
      const dy = groundAt(p.x, p.z) - ground;
      if (abs(dx * sunSide.x + dy * sunSide.y + dz * sunSide.z) < lit + f.wide && abs(dx * sunUp.x + dy * sunUp.y + dz * sunUp.z) < lit + f.wide) { if (m < ROOM) f.plain.setMatrixAt(m++, placed); }
      else silent.push((spare[silent.length] ??= new T.Matrix4()).copy(placed));
    }
    f.casting = m;
    for (const pose of silent) if (m < ROOM) f.plain.setMatrixAt(m++, pose);
    for (const [mesh, count] of [[f.mesh, n], [f.plain, m]] as const) {
      mesh.count = count; mesh.visible = count > 0;
      if (!count) continue;
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, count * 16); mesh.instanceMatrix.needsUpdate = true;
    }
    f.plain.castShadow = !eye || eye.y - ground > 26; // low down, shadows do not reach that far
  }
}

/* ---------- Ground and rocks ---------- */
const shadeMaterial = new T.MeshBasicMaterial({ map: softSpot, color: '#000', transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const shadeSteps = (p: Pool) => p.radius > 4 ? 10 : 5;
/** One square of ground, made when somebody first comes near it. shade: the dark at the foot of its boulders and pillars. */
type Square = { u: number; v: number; ground: T.Mesh; shade: T.Mesh | null; old: boolean };
const ACROSS = 24, SQUARE = ACROSS * CELL, LAPS = CELLS / ACROSS; // corners along a square, metres, squares once around the planet
const squares: (Square | undefined)[] = [];
let room: { x: number; z: number; angle: number } | null = null;
const cutHere = (s: Square): boolean => { const x = s.u * SQUARE - HALF, z = s.v * SQUARE - HALF; return !!room && room.x > x - 12 && room.x < x + SQUARE + 12 && room.z > z - 12 && room.z < z + SQUARE + 12; };
/** Leave the ground out inside one room, or nowhere. edge: see cut in surfaces.ts. */
export function cutGround(at: { x: number; z: number; angle: number } | null, edge: readonly [number, number, number, number] = [0, 0, 0, 0]): void {
  if (at) { cut.room.value.set(at.x, at.z, Math.sin(at.angle), Math.cos(at.angle)); cut.edge.value.set(...edge); }
  room = at && { ...at };
  for (const s of squares) if (s) s.ground.material = cutHere(s) ? cutMaterial : rockMaterial;
}
const squareIndex = (() => {
  const index: number[] = [], W = ACROSS + 1;
  for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) { const q = j * W + i; index.push(q, q + W, q + 1, q + W, q + W + 1, q + 1); }
  return new T.Uint16BufferAttribute(index, 1);
})();
const G0 = LOOK.ground, [low, mid, high, cliff, tone] = [G0.low, G0.mid, G0.high, G0.cliff, '#000'].map(c => new T.Color(c));
/** Work out one corner of a square: its place, colour and lean. a, b: which corner of the planet. q: where its three numbers begin. */
function setCorner(a: number, b: number, q: number, places: ArrayLike<number> & { [n: number]: number }, colours: ArrayLike<number> & { [n: number]: number }, slopes: ArrayLike<number> & { [n: number]: number }): void {
    const x = a * CELL - HALF, z = b * CELL - HALF, h = cornerAt(a, b);
    const steep = hypot(exactHeight(x + 3, z) - exactHeight(x - 3, z), exactHeight(x, z + 3) - exactHeight(x, z - 3)) / 6;
    tone.copy(low).lerp(mid, smooth(-9, -1, h)).lerp(high, smooth(2, 12, h) * 0.9).lerp(cliff, smooth(0.42, 0.8, steep)).multiplyScalar(0.93 + noise(x / 5, z / 5) * 0.13);
    const dug = holeAtCorner(a, b);
    if (dug) tone.multiplyScalar(dug > 0 ? 1 - 0.38 * smooth(0, 1.6, dug) : 1.1); // fresh ground is darker, what was thrown out is pale
    tone.toArray(colours as number[], q);
    places[q] = x; places[q + 1] = h; places[q + 2] = z;
    // The lean of the six triangles that meet here, from the heights around, so that squares join without a seam.
    const w = cornerAt(a - 1, b), e = cornerAt(a + 1, b), n = cornerAt(a, b - 1), s = cornerAt(a, b + 1), ne = cornerAt(a + 1, b - 1), sw = cornerAt(a - 1, b + 1);
    const nx = 2 * (w - e) + (n - ne) + (sw - s), nz = 2 * (n - s) + (w - sw) + (ne - e), l = hypot(nx, 6 * CELL, nz);
    slopes[q] = nx / l; slopes[q + 1] = 6 * CELL / l; slopes[q + 2] = nz / l;
}
function makeSquare(u: number, v: number): Square {
  const W = ACROSS + 1, places = new Float32Array(W * W * 3), colours = new Float32Array(W * W * 3), slopes = new Float32Array(W * W * 3), g = new T.BufferGeometry();
  for (let j = 0, q = 0; j < W; j++) for (let i = 0; i < W; i++, q += 3) setCorner(u * ACROSS + i, v * ACROSS + j, q, places, colours, slopes);
  g.setAttribute('position', new T.BufferAttribute(places, 3));
  g.setAttribute('color', new T.BufferAttribute(colours, 3));
  g.setAttribute('normal', new T.BufferAttribute(slopes, 3));
  g.setIndex(squareIndex);
  g.computeBoundingSphere();
  const ground = new T.Mesh(g, rockMaterial), square: Square = { u, v, ground, shade: null, old: true };
  if (cutHere(square)) ground.material = cutMaterial;
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);
  return squares[v * LAPS + u] = square;
}
/** Which square a place on the surface lies in. */
const squareOf = (p: Point): number => { const i = (v: number) => ((Math.floor((v + HALF) / SQUARE) % LAPS) + LAPS) % LAPS; return i(p.z) * LAPS + i(p.x); };
/** What casts a dark foot, by square: boulders never change, pillars and arches go when something is built on them. */
const boulders = new Map<number, Pool[]>(), pillars = new Map<number, Pool[]>();
const lay = (into: Map<number, Pool[]>, p: Pool) => { const k = squareOf(p); if (into.has(k)) into.get(k)!.push(p); else into.set(k, [p]); };
/** Show the squares around a place, each in its nearest copy. A few that are still out of sight are made ahead of time, one in each frame. */
function layGround(x: number, z: number, reach: number): void {
  let ahead: [number, number] | null = null, least = Infinity;
  for (let v = 0; v < LAPS; v++) for (let u = 0; u < LAPS; u++) {
    const mx = (u + 0.5) * SQUARE - HALF, mz = (v + 0.5) * SQUARE - HALF, at = near({ x, z }, { x: mx, z: mz });
    const far = hypot(Math.max(0, abs(at.x - x) - SQUARE / 2), Math.max(0, abs(at.z - z) - SQUARE / 2)), k = v * LAPS + u;
    let s = squares[k];
    if (far < reach + 20) {
      s ??= makeSquare(u, v);
      if (s.old) {
        s.old = false;
        const pools = [...boulders.get(k) ?? [], ...pillars.get(k) ?? []];
        if (s.shade) { s.shade.geometry.dispose(); s.ground.remove(s.shade); s.shade = null; }
        if (pools.length) s.ground.add(s.shade = new T.Mesh(drape(pools, shadeSteps), shadeMaterial));
      }
      s.ground.visible = true;
      s.ground.position.set(at.x - mx, 0, at.z - mz);
    } else {
      if (s) s.ground.visible = false; else if (far < reach + 150 && far < least) { least = far; ahead = [u, v]; }
    }
  }
  if (ahead) makeSquare(...ahead);
}
{
  const shapes = boulderShapes(), plainBoulders = boulderShapes(true);
  for (const big of [true, false]) shapes.forEach((shape, k) => {
    const some: Rock[] = rocks.filter((r, i) => r.size > 0.9 === big && i % shapes.length === k && !nearMouth(r, 1) && !placeNear(r, r.size) && !siteAt(r, r.size)), field = scatter(shape, cragMaterial, some, !big, undefined, plainBoulders[k]);
    some.forEach((r, i) => {
      const s = r.size * 1.15;
      helper.position.set(r.x, groundAt(r.x, r.z) + s * 0.22, r.z);
      helper.rotation.set((r.rx - 1.5) * 0.25, r.ry, (r.rz - 1.5) * 0.25);
      helper.scale.set(s, s * (0.8 + r.flat * 0.5), s);
      helper.updateMatrix();
      field.poses[i].copy(helper.matrix);
      if (big) lay(boulders, { x: r.x, z: r.z, radius: r.size * 2.1, colour: '#000' });
    });
  });
}

/** Loose rocks by the corner of the ground nearest to them, for when somebody digs there. */
const lying = new Map<number, { field: Field; i: number; high: number }[]>();
const nearestCorner = (p: Point) => ((Math.round((p.z + HALF) / CELL) + CELLS) % CELLS) * CELLS + (Math.round((p.x + HALF) / CELL) + CELLS) % CELLS;
for (const field of fields) field.places.forEach((p, i) => { const q = nearestCorner(p), o = { field, i, high: field.poses[i].elements[13] - groundAt(p.x, p.z) }; if (lying.has(q)) lying.get(q)!.push(o); else lying.set(q, [o]); });

/* ---------- Rock formations ---------- */
const plain = { columns: columnShapes(true), cliff: cliffShapes(true).map(c => simpler(c, 0.9)) };
const formations: { field: Field; mine: typeof crags; stand: T.Matrix4[]; foot: number[] }[] = [];
for (const [kind, shapes] of [['columns', columnShapes()], ['cliff', cliffShapes()], ['arch', [archShape(5), archShape(12), archShape(31)]]] as [CragKind, T.BufferGeometry[]][]) shapes.forEach((shape, k) => {
  const mine = crags.filter(c => c.kind === kind && c.shape === k);
  if (!mine.length) return shape.dispose();
  const field = scatter(shape, cragMaterial, mine, false, 22, kind === 'arch' ? 0.5 : plain[kind][k]);
  mine.forEach((c, i) => {
    // Stand on the lowest ground under it, so no edge hangs in the air.
    const low = Math.min(...[-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => groundAt(c.x + a * c.reach * 0.5, c.z + b * c.reach * 0.45))));
    helper.position.set(c.x, c.kind === 'cliff' ? low - 1.8 : lerp(low, groundAt(c.x, c.z), 0.35) - 0.3, c.z);
    helper.rotation.set(0, c.angle, 0);
    helper.scale.setScalar(c.size);
    helper.updateMatrix();
    field.poses[i].copy(helper.matrix);
  });
  formations.push({ field, mine, stand: field.poses.map(p => p.clone()), foot: field.poses.map(p => p.elements[13]) });
});
let left = crags;
/** Take away the formations that stand where something has been built. */
export function showCrags(buildings: Point[], roads: { a: Point; b: Point; c: Point }[]): void {
  const now = cragsLeft(buildings, roads);
  if (now === left) return;
  left = now;
  shadeCrags();
  for (const f of formations) f.mine.forEach((c, i) => { f.field.poses[i].copy(f.stand[i]); if (!now.includes(c)) f.field.poses[i].elements[15] = 0; });
  stale = true;
}

/* ---------- Digging ---------- */
/** Goes up whenever the shape of the ground changes, for things that lie on it. */
export let groundTurn = 0;
/** Bring the drawn ground, the rocks on it and the pillars up to date with what has been dug. dug: State.seams. */
let sunk = '';
export function showDigging(dug: Record<string, number> | undefined): void {
  if (changedCorners.size) {
    const again = new Set<number>(), touched = new Set<Square>();
    for (const q of changedCorners) for (const j of [-1, 0, 1]) for (const i of [-1, 0, 1]) again.add(((Math.floor(q / CELLS) + j + CELLS) % CELLS) * CELLS + (q % CELLS + i + CELLS) % CELLS);
    for (const q of again) {
      const a = q % CELLS, b = Math.floor(q / CELLS), i = a % ACROSS, j = b % ACROSS;
      // A corner on an edge belongs to the squares on both sides.
      for (const [u, x] of i ? [[Math.floor(a / ACROSS), i]] : [[a / ACROSS, 0], [(a / ACROSS + LAPS - 1) % LAPS, ACROSS]]) for (const [v, z] of j ? [[Math.floor(b / ACROSS), j]] : [[b / ACROSS, 0], [(b / ACROSS + LAPS - 1) % LAPS, ACROSS]]) {
        const s = squares[v * LAPS + u];
        if (!s) continue;
        const { position, color, normal } = s.ground.geometry.attributes as Record<string, T.BufferAttribute>;
        setCorner(u * ACROSS + x, v * ACROSS + z, (z * (ACROSS + 1) + x) * 3, position.array, color.array, normal.array);
        touched.add(s);
      }
      for (const { field, i: n, high } of lying.get(q) ?? []) { // rocks go down with the ground, and are gone once it is a real hole
        const p = field.places[n], pose = field.poses[n].elements;
        pose[13] = groundAt(p.x, p.z) + high; pose[15] = holeAt(p) > 0.35 ? 0 : 1;
      }
    }
    changedCorners.clear();
    for (const s of touched) { for (const k of ['position', 'color', 'normal']) s.ground.geometry.attributes[k].needsUpdate = true; s.ground.geometry.computeBoundingSphere(); s.old = true; }
    groundTurn++;
    stale = true;
  }
  let key = '';
  for (const c of crags) if (c.kind === 'columns') key += dug?.[PILLARS + c.id] ?? 0;
  if (key === sunk) return;
  sunk = key;
  for (const f of formations) if (f.mine[0].kind === 'columns') f.mine.forEach((c, i) => {
    // Cut down from the top, and sinking a little as what holds it goes.
    const share = Math.min(1, (dug?.[PILLARS + c.id] ?? 0) / pillarUnits(c)), pose = f.stand[i].elements;
    pose[4] = 0; pose[6] = 0; pose[5] = c.size * (1 - 0.82 * share);
    pose[13] = f.foot[i] - share * 2.6;
    const gone = f.field.poses[i].elements[15] === 0;
    f.field.poses[i].copy(f.stand[i]);
    if (gone) f.field.poses[i].elements[15] = 0;
  });
  stale = true;
}

/* ---------- Deposits ---------- */
const depositFields = {} as Record<DepositKind, Field>;
const depositSlot: number[] = [];
const depositShown: number[] = [];
for (const kind of MINERALS) {
  const mine = depositSpots.filter(d => d.kind === kind);
  mine.forEach((d, i) => { depositSlot[d.id] = i; });
  depositFields[kind] = scatter(depositShape(kind), oreMaterial, mine, false, 7, 0.22);
}
/** Resize any deposit whose amount changed since the last call. */
export function showDeposits(deposits: Deposit[]): void {
  for (const d of deposits) {
    if (depositShown[d.id] === d.amount) continue;
    depositShown[d.id] = d.amount;
    helper.position.set(d.x, groundAt(d.x, d.z) - 0.1, d.z);
    helper.rotation.set(0, d.angle, 0);
    helper.scale.setScalar(d.size * (0.5 + 0.5 * d.amount / d.full));
    helper.updateMatrix();
    const pose = depositFields[d.kind].poses[depositSlot[d.id]].copy(helper.matrix);
    if (!hasOre(d)) pose.elements[15] = 0; // nothing left to draw
    stale = true;
  }
}

/* ---------- Dust and sparks ---------- */
type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number };
/** A pool of soft specks that always face the camera. */
function specks(room: number, material: T.Material, size: number, fall: number, grow: number, fades = 1.1, shape: T.BufferGeometry = new T.PlaneGeometry(size, size)) {
  const list: Puff[] = Array.from({ length: room }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0 }));
  const mesh = new T.InstancedMesh(shape, material, room), tint = new T.Color('#fff');
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  for (let i = 0; i < room; i++) mesh.setColorAt(i, tint);
  scene.add(mesh);
  let next = 0;
  return {
    add(x: number, y: number, z: number, colour: string, power: number, count: number, spread: number, scale: number, rise = 0.8): void {
      for (let i = 0; i < count; i++) {
        next = (next + 1) % room;
        Object.assign(list[next], { x, y, z, vx: (Math.random() - 0.5) * spread, vy: Math.random() * spread * rise, vz: (Math.random() - 0.5) * spread, life: 1, size: scale * (0.6 + Math.random()) });
        mesh.setColorAt(next, tint.set(colour).multiplyScalar(power));
      }
      mesh.instanceColor!.needsUpdate = true;
    },
    shift(dx: number, dz: number): void { for (const p of list) { p.x += dx; p.z += dz; } },
    move(d: number, facing: T.Quaternion): void {
      if (!(mesh.visible = list.some(p => p.life > 0))) return;
      list.forEach((p, i) => {
        if (p.life > 0) { p.life -= d * fades; p.vy -= d * fall; p.x += p.vx * d; p.y += p.vy * d; p.z += p.vz * d; }
        helper.position.set(p.x, p.y, p.z);
        helper.quaternion.copy(facing);
        helper.scale.setScalar(p.life > 0 ? p.size * (grow ? sin(p.life * PI) * (1 + grow * (1 - p.life)) : p.life) : 0);
        helper.updateMatrix();
        mesh.setMatrixAt(i, helper.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
const dustMaterial = new T.MeshBasicMaterial({ map: softSpot, transparent: true, opacity: 0.3, depthWrite: false });
const sparks = specks(140, new T.MeshBasicMaterial({ map: softSpot, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), 0.42, 3, 0);
const dust = specks(220, dustMaterial, 0.9, 0.6, 1.6);
/** How many clouds of smoke there can be at once, each lasting about three seconds. */
export const SMOKES = 150;
const smokes = specks(SMOKES, new T.MeshBasicMaterial({ map: softSpot, transparent: true, opacity: 0.5, depthWrite: false }), 0.9, -0.6, 2.2, 0.32);
const chips = specks(90, new T.MeshStandardMaterial({ roughness: 0.9 }), 1, 9, 0, 1.3, new T.TetrahedronGeometry(0.048));
const rubble = new T.Color(), ground = new T.Color();
/** Broken bits of rock that jump out and fall. They glow no more than the ground does. */
export const chip = (x: number, y: number, z: number, colour: string, count: number, spread = 3.2, size = 1): void => chips.add(x, y, z, '#' + rubble.set(colour).lerp(ground.set(LOOK.dust), 0.55).multiplyScalar(0.75).getHexString(), 1, count, spread, size, 1.1);
/** What comes out of the hole while somebody drills. bite: where, and how hard, from Man. */
export function drillDust(bite: { at: T.Vector3; push: number } | null, colour: string, d: number): void {
  if (!bite || !d) return;
  const { at, push } = bite;
  if (Math.random() < d * (10 + 34 * push)) chip(at.x, at.y, at.z, Math.random() < 0.4 ? colour : LOOK.dust, 1, 3.4, 0.6 + push * 0.6);
  if (Math.random() < d * (5 + 13 * push)) kickDust(at.x, at.y - 0.05, at.z, 1, 1.1, 0.42 + push * 0.3, 0.7);
}
/** Glowing sparks. */
export const puff = (x: number, y: number, z: number, colour: string, count: number, spread = 3, size = 1): void => sparks.add(x, y, z, colour, 5, count, spread, size);
export const kickDust = (x: number, y: number, z: number, count: number, spread = 3, size = 1, rise = 0.8): void => dust.add(x, y, z, LOOK.dust, 1, count, spread, size, rise);
/** Dark smoke that rises slowly from something broken. */
export const smoke = (x: number, y: number, z: number, size: number): void => smokes.add(x, y, z, LOOK.wear.smoke, 1, 1, 0.5, size, 4);
/** Over the line where the map joins up: what is still in the air comes along. */
export function shiftPuffs(dx: number, dz: number): void { sparks.shift(dx, dz); chips.shift(dx, dz); dust.shift(dx, dz); smokes.shift(dx, dz); }
export function movePuffs(d: number, facing: T.Quaternion): void { sparks.move(d, facing); chips.move(d, facing); dust.move(d, facing); smokes.move(d, facing); }

/* ---------- Pools of light on the ground ---------- */
/** angle and long: turned that way, and stretched to this many times its width. */
export type Pool = { x: number; z: number; radius: number; colour: string; angle?: number; long?: number };
const poolMaterial = new T.MeshBasicMaterial({ map: softSpot, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const poolMesh = new T.Mesh(new T.BufferGeometry(), poolMaterial);
poolMesh.renderOrder = 1;
poolMesh.frustumCulled = false;
scene.add(poolMesh);
const shadeMesh = new T.Mesh(new T.BufferGeometry(), shadeMaterial);
scene.add(shadeMesh);

/** Soft round sheets that follow the ground. */
function drape(pools: Pool[], steps: (p: Pool) => number, lift = 0.05): T.BufferGeometry {
  const places: number[] = [], uvs: number[] = [], colours: number[] = [], index: number[] = [], c = new T.Color();
  for (const p of pools) {
    const first = places.length / 3, N = steps(p);
    c.set(p.colour);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, across = (u * 2 - 1) * p.radius, along = (v * 2 - 1) * p.radius * (p.long ?? 1), s = sin(p.angle ?? 0), k = cos(p.angle ?? 0), x = p.x + across * k + along * s, z = p.z - across * s + along * k, q = first + j * (N + 1) + i;
      places.push(x, groundAt(x, z) + lift, z);
      uvs.push(u, v);
      colours.push(c.r, c.g, c.b);
      if (i < N && j < N) index.push(q, q + N + 1, q + 1, q + N + 1, q + N + 2, q + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setIndex(index);
  return g;
}
/** Light spilling from each lit thing, and the dark where things meet the ground. Cheap: no real lamps, only sheets on the ground. */
export function showPools(pools: Pool[], footprints: Pool[]): void {
  poolMesh.geometry.dispose();
  poolMesh.geometry = drape([{ x: 0, z: 0, radius: 11, colour: LOOK.light.pool }, ...pools], () => 14);
  shadeMesh.geometry.dispose();
  shadeMesh.geometry = drape([{ x: 0, z: 0, radius: 7, colour: '#000' }, ...footprints], shadeSteps);
}
/** Lamplight on the ground. It multiplies what is already drawn, so grit, slabs and road marks show up in it as under a real lamp, at almost no cost. */
const lampPower = { value: 0 };
const lampMaterial = new T.ShaderMaterial({
  defines: { USE_FOG: '' }, // so that it bends with the ground it lies on, see surfaces.ts
  uniforms: { lampPower }, vertexColors: true, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
  vertexShader: 'varying vec2 at; varying vec3 tint; varying float far; void main() { at = uv * 2. - 1.; tint = color;\n#include <begin_vertex>\n#include <project_vertex>\nfar = -mvPosition.z; }',
  fragmentShader: 'uniform float lampPower; varying vec2 at; varying vec3 tint; varying float far; void main() { float r = dot(at, at), edge = max(1. - r, 0.); gl_FragColor = vec4(tint * lampPower * edge * edge / (1. + 5. * r) * exp(-far * .004), 1.); }',
});
const lampSheets = new Map<string, T.Mesh>();
/** what: whose lamps these are, so each owner can change its own. */
export function showLamplight(what: string, lamps: Pool[]): void {
  let sheet = lampSheets.get(what);
  if (!sheet) { lampSheets.set(what, sheet = new T.Mesh(new T.BufferGeometry(), lampMaterial)); sheet.renderOrder = 0; scene.add(sheet); }
  sheet.geometry.dispose();
  sheet.geometry = drape(lamps, p => p.radius * (p.long ?? 1) > 6 ? 12 : 5, 0.09);
}
/** Spots of light that move every frame, so their sheet is kept and only pushed about. */
const beams = new T.Mesh(new T.BufferGeometry(), lampMaterial);
let beamCount = 0;
beams.frustumCulled = false;
export function showBeams(spots: Pool[]): void {
  if (!spots.length) { beamCount = 0; beams.visible = false; return; }
  if (beamCount !== spots.length) { beams.geometry.dispose(); beams.geometry = drape(spots, () => 12, 0.09); beamCount = spots.length; if (!beams.parent) { scene.add(beams); lampSheets.set('beams', beams); } beams.visible = true; return; }
  const place = beams.geometry.attributes.position as T.BufferAttribute;
  let n = 0;
  for (const p of spots) { const s = sin(p.angle ?? 0), k = cos(p.angle ?? 0); for (let j = 0; j <= 12; j++) for (let i = 0; i <= 12; i++) { const across = (i / 6 - 1) * p.radius, along = (j / 6 - 1) * p.radius * (p.long ?? 1), x = p.x + across * k + along * s, z = p.z - across * s + along * k; place.setXYZ(n++, x, groundAt(x, z) + 0.09, z); } }
  place.needsUpdate = true;
}
/** The dark at the foot of the pillars and arches, so they stand in the ground and not on it. */
function shadeCrags(): void {
  const before = new Set(pillars.keys());
  pillars.clear();
  for (const c of left) if (c.kind !== 'cliff') for (const w of c.walls) lay(pillars, { x: w.x, z: w.z, radius: w.r * 2.3, colour: '#000' });
  for (const k of [...before, ...pillars.keys()]) if (squares[k]) squares[k].old = true;
}
shadeCrags();

/* ---------- Lights ---------- */
const L = LOOK.light;
const fill = new T.HemisphereLight(L.skyFill, L.groundFill, 1), sun = new T.DirectionalLight(L.sunDay, 3), lamp = new T.PointLight(L.lamp, 0, 24, 1.4);
const torch = new T.SpotLight(L.torch, 0, 70, 0.5, 0.75, 1.5);
sun.castShadow = true;
sun.shadow.autoUpdate = false;
let oddFrame = false;
sun.shadow.mapSize.set(L.shadowMap, L.shadowMap);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 10, far: 420 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.06;
scene.add(fill, sun, sun.target, lamp, torch, torch.target);
let torchOn = false, torchPower = 1;
/** Borrow the lamp for a film shot. It goes back to its own place on the next frame. */
export function filmLamp(at: T.Vector3, strength: number, colour: string): void {
  lamp.position.copy(at);
  lamp.intensity = strength;
  lamp.color.set(colour);
}
/** Where the light of each starts, ahead and up, clear of its own body and arm. */
const HEADLIGHT: Record<VehicleKind, [number, number]> = { light: [2.2, 2.2], heavy: [3.3, 3.2], digger: [5.4, 2.8] };
/** Point the helmet lamp, or the rover's headlights. */
export function aimTorch(at: T.Vector3, heading: number, rover: VehicleKind | null, on: boolean): void {
  const x = sin(heading), z = cos(heading), ahead = rover ? HEADLIGHT[rover][0] : 0.4, reach = rover ? 26 : 13;
  torchOn = on;
  torch.angle = rover ? 0.62 : 0.5;
  torchPower = rover ? 3.5 : 1;
  torch.position.set(at.x + x * ahead, at.y + (rover ? HEADLIGHT[rover][1] : 2.2), at.z + z * ahead);
  torch.target.position.set(at.x + x * reach, groundAt(at.x + x * reach, at.z + z * reach) + 0.3, at.z + z * reach);
}

/* ---------- Sky ---------- */
export const NOISE = `
  float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float cloud(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * soft(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;
const DIRECTION = 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const colour = (c: string) => ({ value: new T.Color(c) });

/** The band of gas and faint stars. Too slow to work out every frame, so it is drawn once onto a cube. */
const nebula = new T.WebGLCubeRenderTarget(1024, { type: T.HalfFloatType });
export const nebulaMap = nebula.texture;
export function paintNebula(renderer: T.WebGLRenderer): void {
  const room = new T.Scene(), ball = new T.Mesh(new T.SphereGeometry(10, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, uniforms: { cool: colour(LOOK.nebula.cool), warm: colour(LOOK.nebula.warm) }, vertexShader: DIRECTION,
    fragmentShader: `uniform vec3 cool, warm; varying vec3 p;\n${NOISE}
      void main() {
        vec3 d = normalize(p);
        float across = dot(d, normalize(vec3(.42, .62, .66))) + (cloud(d * 2.2) - .5) * .5;
        float band = exp(-across * across * 11.);
        float gas = cloud(d * 3.4 + cloud(d * 5. + 3.) * 1.4), lanes = smoothstep(.42, .68, cloud(d * 6.5 + 11.));
        vec3 c = mix(cool, warm, smoothstep(.38, .62, cloud(d * 1.9 + 20.))) * band * pow(gas, 2.2) * 2.6 * (1. - lanes * .85);
        c += vec3(.75, .85, 1.) * pow(hash(floor(d * 600.)), 160.) * (.05 + band) * .2;
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  room.add(ball);
  new T.CubeCamera(0.1, 20, nebula).update(renderer, room);
}

/** What the sky is up to, each 0 to 1: dust in the air, and how hard the star burns. clock: seconds, for things that move with it. */
export const weather = { dust: 0, flare: 0, metal: 0, shower: 0, clock: 0 };
const flare = { value: 0 }, skyClock = { value: 0 }, S = LOOK.storm;
const top = { value: new T.Color() }, horizon = { value: new T.Color() }, sunAt = { value: new T.Vector3() }, sunColour = { value: new T.Color() }, gas = { value: 1 }, haze = { value: 1 };
const dome = new T.Mesh(new T.SphereGeometry(1200, 32, 20), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: { top, horizon, sunAt, sunColour, gas, flare, skyClock, green: colour(S.curtains[0]), red: colour(S.curtains[1]), nebula: { value: nebula.texture } }, vertexShader: DIRECTION,
  fragmentShader: `uniform vec3 top, horizon, sunAt, sunColour, green, red; uniform float gas, flare, skyClock; uniform samplerCube nebula; varying vec3 p;
${NOISE}
    void main() {
      vec3 d = normalize(p);
      float up = max(d.y, 0.), near = max(dot(d, sunAt), 0.);
      vec3 c = mix(horizon, top, 1. - exp(-up * 4.6));
      c += textureCube(nebula, vec3(-d.x, d.y, d.z)).rgb * gas * smoothstep(.02, .3, d.y);
      c += sunColour * (smoothstep(.99955, .9998, near) * 14. + pow(near, 700.) * .9 + pow(near, 24.) * .09);
      // A solar storm sets the thin air alight: folded curtains, green at the foot and red above.
      if (flare > .004 && d.y > .01) {
        float reach = max(length(d.xz), .001), rise = d.y / reach, t = skyClock * .05; vec2 n = d.xz / reach;
        for (float i = 0.; i < 2.; i++) {
          float foot = .1 + .2 * i + .42 * (soft(vec3(n * (2.1 + i), t + i * 7.)) - .5) + .07 * soft(vec3(n * 9., t * 3. + i)), over = rise - foot;
          if (over < 0.) continue;
          // Thin upright rays, each of its own height, that flicker and drift along the fold.
          float ray = soft(vec3(n * 34., t * 7. + i * 5.)), tall = (.2 + .13 * i) * (.35 + 1.5 * ray * ray);
          float sheet = smoothstep(0., .03, over) * exp(-over / tall) * (.35 + .9 * ray) * smoothstep(.3, .72, soft(vec3(n * 1.7, t * 1.6 + 20. + i * 9.)));
          c += mix(green, red, smoothstep(.04, .42, over + .1 * ray)) * sheet * flare * smoothstep(.02, .1, d.y) * 1.25;
        }
      }
      gl_FragColor = vec4(c, 1.);
    }`,
}));
dome.renderOrder = -3;

const starShape = new T.BufferGeometry(), starSizes = starSpots.filter((_, i) => i % 3 === 0).map((_, i) => 0.3 + ((i * 0.618) % 1) ** 9 * 2.6);
starShape.setAttribute('position', new T.Float32BufferAttribute(starSpots.map(v => v * 1100), 3));
starShape.setAttribute('size', new T.Float32BufferAttribute(starSizes, 1));
const starLight = { value: 1 }, starScale = { value: 1 };
const starField = new T.Points(starShape, new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { starLight, starScale },
  vertexShader: 'attribute float size; uniform float starScale; varying float power; varying vec3 tint; void main() { power = size; tint = mix(vec3(.65, .8, 1.), vec3(1., .82, .62), fract(position.x * 7.3)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = (1.6 + size * 1.5) * starScale; }',
  fragmentShader: 'uniform float starLight; varying float power; varying vec3 tint; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tint * power * starLight * pow(max(1. - r, 0.), 1.6) * 1.8, 1.); }',
}));
starField.renderOrder = -2;

/* The giant that hangs over the horizon, lit from one side, and its rings. */
const G = LOOK.giant, GIANT = 235, giantLight = new T.Vector3(0.86, 0.32, 0.12).normalize(), tilt = new T.Euler(0.28, 0.2, -0.36);
const lightOnGiant = { value: giantLight.clone().applyQuaternion(new T.Quaternion().setFromEuler(tilt).invert()) };
const giant = new T.Mesh(new T.SphereGeometry(GIANT, 72, 48), new T.ShaderMaterial({
  uniforms: { light: lightOnGiant, pale: colour(G.light), deep: colour(G.dark), storm: colour(G.storm), rim: colour(G.rim), horizon, haze, at: { value: new T.Vector3() } }, transparent: true,
  vertexShader: 'varying vec3 n, away, see; uniform vec3 at; void main() { n = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); away = normalize(w.xyz - cameraPosition); see = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 light, pale, deep, storm, rim, horizon; uniform float haze; varying vec3 n, away, see;\n${NOISE.replace('i < 6', 'i < 4')}
    void main() {
      vec3 d = normalize(n);
      float stir = cloud(d * vec3(3., 9., 3.)) - .5, lat = d.y + stir * .09;
      float bands = soft(vec3(lat * 13., 3., 1.)) * .65 + soft(vec3(lat * 34. + stir * 2., 9., 4.)) * .35;
      vec3 c = mix(deep, pale, smoothstep(.22, .75, bands));
      c = mix(c, storm, smoothstep(.62, .85, soft(vec3(lat * 21., 1., 8.)) + stir * .3) * .5);
      float sun = dot(d, light), edge = 1. - clamp(dot(d, normalize(see)), 0., 1.);
      // The rings lay a thin shadow across the clouds.
      float ringAt = length((d - light * (d.y / light.y)).xz);
      float shade = 1. - .55 * smoothstep(1.32, 1.38, ringAt) * (1. - smoothstep(1.8, 1.9, ringAt)) * step(d.y * light.y, 0.);
      c *= (smoothstep(-.06, .55, sun) * 1.15 * shade + .012) * (1. - .35 * edge);
      c += rim * pow(edge, 3.5) * smoothstep(-.25, .5, sun) * 1.3;
      float low = exp(-max(away.y, 0.) * 11.) * haze;
      gl_FragColor = vec4(mix(c, horizon, clamp(low, 0., 1.)), 1.);
    }`,
}));
const ring = new T.Mesh(new T.RingGeometry(GIANT * 1.34, GIANT * 2.1, 128, 1).rotateX(-PI / 2), new T.ShaderMaterial({
  uniforms: { light: lightOnGiant, tint: colour(G.ring), haze }, transparent: true, depthWrite: false, side: T.DoubleSide,
  vertexShader: 'varying vec3 q, away; void main() { q = position; vec4 w = modelMatrix * vec4(position, 1.); away = normalize(w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 light, tint; uniform float haze; varying vec3 q, away;\n${NOISE}
    void main() {
      float r = length(q) / ${GIANT}., v = soft(vec3(r * 46., 1., 1.)) * .6 + soft(vec3(r * 150., 5., 1.)) * .4;
      float a = (.25 + .75 * v) * smoothstep(1.34, 1.4, r) * (1. - smoothstep(2.02, 2.1, r)) * (1. - .85 * smoothstep(1.735, 1.75, r) * (1. - smoothstep(1.785, 1.8, r)));
      // The giant's own shadow falls across the far side.
      float along = dot(q, light); vec3 off = q - light * along;
      float lit = along > 0. ? 1. : smoothstep(.97, 1.03, length(off) / ${GIANT}.);
      gl_FragColor = vec4(tint * (.03 + .8 * lit), a * .75 * (1. - clamp(exp(-max(away.y, 0.) * 11.) * haze, 0., 1.)));
    }`,
}));
giant.rotation.copy(tilt);
giant.position.set(-470, 300, -830);
giant.renderOrder = -1;
ring.renderOrder = -1;
giant.add(ring);
/** The same giant for the space scene, clear of this planet's haze. */
export function farGiant(light: T.Vector3): T.Mesh {
  const copy = giant.clone();
  copy.traverse(o => {
    const m = (o as T.Mesh<T.BufferGeometry, T.ShaderMaterial>), own = m.material.clone();
    own.uniforms.haze.value = 0;
    own.uniforms.light.value = light; // in the giant's own directions
    m.material = own;
    m.geometry = m.geometry.clone();
  });
  copy.rotation.copy(tilt);
  return copy;
}
const heaven = new T.Group();
heaven.add(dome, starField, giant);
scene.add(heaven);

const mixed = new T.Color(), other = new T.Color();
const skyColour = (i: 0 | 1, day: number, dusk: number) => mixed.set(LOOK.sky.night[i]).lerp(other.set(LOOK.sky.day[i]), day).lerp(other.set(LOOK.sky.dusk[i]), dusk);

/** On the cover the giant hangs straight ahead, dark, with the star behind it. In the game it always has the same place. */
let coverNow: number | null = null;
const coverTurn = new T.Quaternion(), upright = new T.Vector3(0, 1, 0);
function hangGiant(yaw: number | null): void {
  coverNow = yaw;
  if (yaw === null) { giant.position.set(-470, 300, -830); giant.rotation.copy(tilt); giant.scale.setScalar(1); lightOnGiant.value.copy(giantLight); }
  else {
    coverTurn.setFromAxisAngle(upright, yaw);
    giant.position.set(290, 318, -900).applyQuaternion(coverTurn);
    giant.quaternion.copy(coverTurn).multiply(new T.Quaternion().setFromEuler(new T.Euler(0.06, 0, 0.42)));
    giant.scale.setScalar(0.86);
    lightOnGiant.value.set(0.62, 0.42, -0.5).normalize().applyQuaternion(coverTurn);
  }
  lightOnGiant.value.applyQuaternion(giant.quaternion.clone().invert());
}
function lightCover(centre: T.Vector3): void {
  const C = LOOK.cover;
  top.value.set(C.sky[0]);
  horizon.value.set(C.sky[1]);
  fog.color.copy(horizon.value).multiplyScalar(0.3);
  gas.value = C.gas;
  sun.position.set(0.72, 0.42, -0.6).normalize().multiplyScalar(130).applyQuaternion(coverTurn).add(centre);
  sun.color.set(C.key);
  sun.intensity = C.keyStrength;
  sunAt.value.set(0.585, 0.185, -0.9).normalize().applyQuaternion(coverTurn);
  sunColour.value.set(C.star).multiplyScalar(0.3);
  fill.intensity = C.fill;
  lamp.intensity = 0;
  dustMaterial.color.setScalar(0.75);
}

/** Keep the sky centred on a camera that is somewhere else than the game's. */
export const centreSky = (at: T.Vector3): void => void heaven.position.copy(at);

/** Low drifting mist, drawn by picture.ts. */
export const mist = { colour: new T.Color(), thick: 0, shade: 0, centre: new T.Vector3(), sunAt: sunAt.value, sun: new T.Color(), day: 0, near: LOOK.mist.near, wind: 1, rays: 0 };

/** Indoors, the world outside goes dim, so the room stands out. 0 to 1. */
let indoors = 0;
export const dimOutside = (much: number): void => { indoors = much; };

/** Which way the sun is, for things that work out their own light. */
export const sunDirection = new T.Vector3();
const sunWay = sunDirection, sunSide = new T.Vector3(), sunUp = new T.Vector3(), shadowAt = new T.Vector3();
/** Shadows cover what the camera can see. They move in whole dots of the shadow map, so their edges do not crawl as the camera glides. */
function aimSun(centre: T.Vector3, across: number): void {
  const half = clamp(Math.ceil(across * 1.15 / 8) * 8, 24, 112), c = sun.shadow.camera, dot = half * 2 / L.shadowMap;
  if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half }); c.updateProjectionMatrix(); sun.shadow.normalBias = 0.03 + half * 0.0008; }
  sunSide.set(0, 1, 0).cross(sunWay).normalize();
  sunUp.copy(sunWay).cross(sunSide);
  const u = centre.dot(sunSide), v = centre.dot(sunUp);
  shadowAt.copy(centre).addScaledVector(sunSide, Math.round(u / dot) * dot - u).addScaledVector(sunUp, Math.round(v / dot) * dot - v);
  sun.target.position.copy(shadowAt);
  sun.position.copy(shadowAt).addScaledVector(sunWay, 170);
}

/** Down in a mine there is no sky: only the lamps, whose light the rock already holds (see tunnels.ts), the helmet, and this much of the nearest lamps on whoever walks there. */
let below: { colour: T.Color; strength: number } | null = null;
export const goBelow = (l: { colour: T.Color; strength: number } | null): void => { below = l; };
function lightMine(centre: T.Vector3): void {
  const M = LOOK.mine;
  sun.intensity = 0;
  sun.shadow.needsUpdate = false;
  fill.color.set(M.fill[0]); fill.groundColor.set(M.fill[1]); fill.intensity = M.fillStrength;
  scene.environmentIntensity = 0.12;
  fog.color.set(M.dark); fog.near = 16; fog.far = 78;
  mist.colour.set(M.mist); mist.thick = M.mistThick; mist.shade = 0; mist.sun.setScalar(0);
  lamp.color.copy(below!.colour);
  lamp.intensity = Math.min(below!.strength, 6) * 6;
  lamp.position.set(centre.x, centre.y + 2.6, centre.z);
  torch.intensity = M.torch * torchPower;
  dustMaterial.color.setScalar(0.25);
}

/** Dust dims and colours everything. A flare burns hotter than daylight, and lights of its own wander over the ground. */
const haze2 = new T.Color();
function storm(day: number, across: number): void {
  const { dust, flare: f, clock: t } = weather, k = dust ** 0.7;
  flare.value = f * (1 - dust);
  skyClock.value = t;
  mist.wind = 1 + dust * 9;
  mist.near = lerp(LOOK.mist.near, 0.5, k);
  mist.rays = f * (1 - indoors);
  if (dust) {
    haze2.set(S.dust[1]).lerp(other.set(S.dust[0]), day);
    top.value.lerp(haze2, k); horizon.value.lerp(haze2, k); fog.color.lerp(haze2, k);
    gas.value *= 1 - k; starLight.value *= 1 - k; haze.value += k * k * 9000;
    sun.intensity *= lerp(1, 0.16, k); fill.intensity *= lerp(1, 1.5, k); fill.color.set(L.skyFill).lerp(haze2, k * 0.8);
    scene.environmentIntensity *= lerp(1, 0.5, k);
    sunColour.value.multiplyScalar(1 - 0.96 * k);
    mist.colour.lerp(haze2, k).multiplyScalar(1 + 0.35 * k * (0.7 + 0.3 * sin(t * 0.7) * sin(t * 0.31)));
    mist.thick = lerp(mist.thick, S.drifts * (1 - indoors), k); mist.shade *= 1 - 0.5 * k;
  }
  // The sky glows a dull red behind the fire that falls out of it.
  const hot = Math.max(weather.metal, weather.shower * 0.45);
  if (hot) {
    const beat = 0.85 + 0.15 * sin(t * 2.7) * sin(t * 1.1);
    haze2.set(LOOK.metal.sky[1]).lerp(other.set(LOOK.metal.sky[0]), day);
    top.value.lerp(haze2, hot * 0.75); horizon.value.lerp(haze2, hot * 0.6); fog.color.lerp(haze2, hot * 0.6);
    gas.value *= 1 - hot * 0.7; starLight.value *= 1 - hot * 0.6;
    sun.intensity *= 1 - 0.5 * hot; sun.color.lerp(other.set(LOOK.metal.glow), hot * 0.3);
    fill.color.set(L.skyFill).lerp(other.set(LOOK.metal.glow), hot * 0.6); fill.intensity += hot * lerp(0.9, 0.35, day) * beat * (1 - 0.8 * indoors);
    mist.colour.lerp(haze2, hot * 0.5); mist.thick *= 1 + hot * 0.8 * (1 - indoors);
  }
  if (f) {
    // It comes in surges, like a fire in the wind.
    const surge = 0.72 + 0.28 * sin(t * 1.9) * sin(t * 0.83 + 1) + 0.12 * sin(t * 11) * sin(t * 2.3), wave = 0.5 + 0.5 * sin(t * 0.6);
    sun.color.lerp(other.set(S.burn), f * 0.7); sun.intensity *= 1 + f * 0.55 * surge * day;
    fill.color.set(L.skyFill).lerp(haze2.set(S.glow[0]).lerp(other.set(S.glow[1]), wave), f * 0.75);
    fill.intensity += f * surge * lerp(1.5, 0.5, day) * (1 - 0.8 * indoors);
    sunColour.value.lerp(other.set(S.sun), f * 0.5).multiplyScalar(1 + f * surge);
    mist.colour.lerp(haze2, f * 0.3);
  }
}

/** Draw the shadows with the next picture, whether it is their turn or not. */
export const sunShadowNow = (): void => { sun.shadow.needsUpdate = true; };
/** Set the sky and light for a time of day, centred on what the camera looks at. */
export function light(time: number, centre: T.Vector3, camera: T.Vector3, sharpness: number, coverYaw: number | null = null, across = 46, reach = 500, seen: T.PerspectiveCamera | null = null): void {
  keepNear(centre.x, centre.z, reach, seen);
  const angle = time / DAY * 2 * PI, h = sin(angle), day = smooth(-0.08, 0.35, h), dusk = smooth(0.42, 0.05, abs(h - 0.04));
  top.value.copy(skyColour(0, day, dusk * 0.6));
  horizon.value.copy(skyColour(1, day, dusk * 0.7));
  fog.color.copy(horizon.value).multiplyScalar(LOOK.fogShade);
  gas.value = lerp(LOOK.nebula.strengthNight, LOOK.nebula.strengthDay, day);
  starLight.value = lerp(1, 0.4, day);
  starScale.value = sharpness;
  haze.value = lerp(0.9, 1, day);
  const night = h < 0, a = night ? 0.9 : clamp(angle % (2 * PI), 0.28, PI - 0.28);
  // The sun never climbs high, so everything has a long shadow and a bright side.
  sunWay.set(cos(a) * 1.15, 0.3 + sin(a) * 0.5, -0.42).normalize();
  aimSun(centre, across);
  sun.intensity = lerp(L.sunStrength[0], L.sunStrength[1], day) * lerp(1, 0.3, indoors);
  sun.color.set(night ? L.moon : L.sunDay).lerp(other.set(L.sunDusk), dusk * 0.6);
  // The sun itself sinks to the horizon even though its shadows stop getting longer.
  sunAt.value.set(cos(angle) * 120, h * 110 + 4, -44).normalize();
  sunColour.value.set(L.sunDay).lerp(other.set(L.sunDusk), dusk).multiplyScalar(smooth(-0.12, 0.02, h));
  fill.intensity = lerp(L.fillStrength[0], L.fillStrength[1], day);
  scene.environmentIntensity = lerp(L.reflections[0], L.reflections[1], day);
  lamp.intensity = (1 - day) * L.lampStrength;
  lamp.color.set(L.lamp);
  lamp.position.set(centre.x, centre.y + 4, centre.z);
  torch.intensity = torchOn ? lerp(L.torchStrength[0], L.torchStrength[1], day) * torchPower : 0;
  mist.colour.set(LOOK.mist.night).lerp(other.set(LOOK.mist.day), day).lerp(other.set(LOOK.sky.dusk[1]).multiplyScalar(1.5), dusk * 0.6);
  mist.thick = coverYaw !== null ? 0 : lerp(LOOK.mist.thick[0], LOOK.mist.thick[1], day) * (1 + dusk * 0.35) * (1 - indoors);
  mist.shade = lerp(LOOK.mist.shade[0], LOOK.mist.shade[1], day) * (1 - indoors);
  mist.day = day;
  mist.centre.copy(centre);
  mist.sun.copy(sunColour.value);
  fill.color.set(L.skyFill); fill.groundColor.set(L.groundFill);
  if (coverYaw !== null) weather.dust = weather.flare = weather.metal = weather.shower = 0;
  storm(day, across);
  poolMaterial.opacity = lerp(L.poolGlow, 0.01, day);
  lampPower.value = L.lampOnGround * (1 - day) * (1 - indoors);
  for (const sheet of lampSheets.values()) sheet.visible = (sheet !== beams || beamCount > 0) && day < 0.97 && !below;
  dustMaterial.color.setScalar(lerp(0.25, 1.1, day));
  if (coverYaw !== coverNow) hangGiant(coverYaw);
  if (coverYaw !== null) lightCover(centre);
  heaven.position.copy(camera);
  heaven.visible = !below;
  oreShine.value = below ? 5 : 1;
  if (below) return lightMine(centre);
  // Far off everything drowns in the dust. Counted from the camera, so the middle of the picture stays clear at any height.
  const k = weather.dust ** 0.6;
  fog.near = lerp(LOOK.fog.near, across * S.sees[0], k); fog.far = lerp(LOOK.fog.far, across * S.sees[1] + 24, k);
  sun.shadow.needsUpdate = oddFrame = !oddFrame; // redrawing shadows every second frame halves their cost and cannot be seen
}
