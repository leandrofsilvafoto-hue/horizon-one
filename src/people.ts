// The crew: where each of them is, what they were told to do, and what they need to keep going. No drawing here, see crew.ts.
// Steps can be a sixtieth of a second in play or fifteen seconds while the game was closed, so nothing here counts on short ones.
import { BLD, CREW, DAY, DIG, ITEMS, PEOPLE, RECIPES, RES, isPost, type BuildingKind, type Cost, type DepositKind, type ItemKind } from './data.ts';
import { cragsLeft } from './crags.ts';
import { hasOre, radiusOf, rovers, type Deposit, type Game } from './game.ts';
import { spotOf, usedAt, type Spot } from './hands.ts';
import { makesAt } from './jobs.ts';
import { angleBetween, clamp, distance, near, turn, type Point } from './maths.ts';
import { isBelow } from './mines.ts';
import { fromPlan, planOf } from './plans.ts';
import { buildingById, isPowered } from './power.ts';
import { crewAsleep, hourOf } from './sleep.ts';
import { alarmOn, eventNow } from './calendar.ts';
import { danger } from './aliens.ts';
import { OUTER, SHIP, isSite, levelOf, siteNeeds, stock, type Building, type Order, type Person, type Fallen, type State, type Wall } from './state.ts';
import { WALLS, isSolid, nearestWall, onWall, openness, underWay, wallMiddle, wallName, wallNeeds, wallsOf, wanting } from './walls.ts';
import { routeTo } from './route.ts';
import { RADIO, currentStep, span } from './story.ts';
import { emptyBin, isMachine, seamOf } from './underground.ts';
import { fieldAt, lava } from './vents.ts';
import { WEAR, beginRepair, broken, dustOf, harmOf, isBuilding, repairCost } from './wear.ts';

const { sin, cos, min, max, hypot, atan2, random, PI } = Math;

/** What somebody is doing now, for the pictures and the menus. Never saved. */
export type Doing = {
  task: Task; timer: number; heading: number; there: boolean;
  dig: Deposit | null; stroll: { at: Point; face: Point; left: number } | null;
  way: Point[]; wayTimer: number; wayTo: string; beat: number; near: Wall[];
  stuck: number; ghost: number; flees: number; weak: boolean; shot?: number; aims?: number; // flees: seconds they keep running. shot: seconds until a guard can fire again. aims: the mark they fire at
  walls: { x: number; z: number; r: number }[]; wallTimer: number;
};
/** at: where to stand. face: what to look at. inside: behind the door of this building. aboard: in the ship. seconds: how long until done() is called, or none for things that just go on. */
type Task = { key: string; at: Point; face: Point; text: string; inside?: Building; aboard?: true; tool?: boolean; digs?: true; bad?: boolean; seconds?: number; done?: () => void; still?: (d: number) => void };

export const crewOf = (g: Game): Person[] => g.s.people ?? [];
export const nameOf = (p: { who: number }): string => PEOPLE[p.who % PEOPLE.length].name;
export const tradeOf = (p: { who: number }) => PEOPLE[p.who % PEOPLE.length];
export const loadOf = (p: Person): number => ITEMS.reduce((n, k) => n + (p.load[k] ?? 0), 0);
export const doingOf = (g: Game, p: Person): Doing | null => g.crew.get(p.who) ?? null;
export const placeName = (g: Game, id: number): string => {
  const b = buildingById(g.s, id);
  if (id === OUTER) return 'Walls';
  if (!b) return 'Ship';
  const same = g.s.buildings.filter(o => o.kind === b.kind);
  return BLD[b.kind].name + (isMachine(b.kind) && b.kind !== 'quarry' ? `, ${RES[seamOf(b)!.kind].name.toLowerCase()}` : '') + (same.length > 1 ? ` ${same.indexOf(b) + 1}` : '');
};
const low = (text: string) => text[0].toLowerCase() + text.slice(1);
const the = (g: Game, id: number) => 'the ' + low(placeName(g, id));

/* ---------- What they live on ---------- */

/** People the running oxygen plants make air for. */
export const airFor = (g: Game): number => g.s.buildings.filter(b => b.kind === 'oxygen' && isPowered(g, b)).reduce((n, b) => n + CREW.air[levelOf(b) - 1], 0);
/** One entry for each bed that has power: the building it is in. */
export const beds = (g: Game): Building[] => g.s.buildings.filter(b => b.kind === 'habitat' && isPowered(g, b)).flatMap(b => Array<Building>(4 * levelOf(b)).fill(b));
/** Where the crew find something to eat or drink: their quarters first, then the ship. */
const larder = (g: Game, k: 'meals' | 'water') => [...g.s.buildings.filter(b => b.kind === 'habitat' && b.built >= 1 && b.tray).map(b => ({ id: b.id, things: b.tray! })), { id: SHIP, things: g.s.stores }].filter(o => o.things[k] >= 1);
export const kept = (g: Game, k: 'meals' | 'water'): number => larder(g, k).reduce((n, o) => n + o.things[k], 0);
/** Seconds that what is kept will last everybody. */
export const lasts = (g: Game, k: 'meals' | 'water'): number => kept(g, k) * CREW[k === 'meals' ? 'food' : 'water'] * (1 - CREW.ask) / (crewOf(g).length || 1);
/** Why somebody cannot work, in words for the player, or ''. */
export function trouble(g: Game, p: Person): string {
  if (doingOf(g, p)?.weak) return 'Wounded. Resting until they are better';
  if (p.ill !== undefined) return `${p.wound ? 'Wounded' : 'Radiation sickness'}. In bed for ${span(p.ill)}`;
  if (crewOf(g).indexOf(p) >= airFor(g)) return 'No air to go out with. Run another oxygen plant';
  if (p.water <= 0) return 'Too thirsty to work. Bring water to the living quarters';
  return p.food <= 0 ? 'Too hungry to work. Bring meals to the living quarters' : '';
}

/* ---------- Orders ---------- */

/** Minerals the crew can dig with the hand tools you have made. */
export const crewCanDig = (g: Game, k: DepositKind): boolean => DIG[k].tier <= 2 && !DIG[k].skill && (!DIG[k].hand || !!g.s.upgrades[DIG[k].hand!]);
/** Would another pair of hands help here? */
export const canHelp = (b: Building): boolean => b.built < 1 || b.improving !== undefined || b.mending !== undefined || isMachine(b.kind) || makesAt(b.kind).length > 0;
/** Can things be fetched from here? */
export const canFetch = (b: Building): boolean => outputs(b).length > 0;
/** What can be fetched from a building: what it gathers or makes and has no use for itself, and whatever else lies ready. */
export const outputs = (b: Building): ItemKind[] => b.built < 1 ? [] : ITEMS.filter(k => (isMachine(b.kind) && seamOf(b)?.kind === k) || (b.kind === 'quarry' && k === 'sand') || (!usedAt(b.kind, k) && (!!b.tray?.[k] || Object.values(RECIPES).some(r => r.at === b.kind && r.gives[k]))));
/** Can this item be put away here at all, now or later? */
export function takes(g: Game, id: number, k: ItemKind): boolean {
  if (id === SHIP) return true;
  if (id === OUTER) return wallsOf(g.s).some(w => wallNeeds(w, k) > 0);
  const b = buildingById(g.s, id);
  return !!b && (isSite(b) ? siteNeeds(b, k) > 0 : b.built >= 1 && !isMachine(b.kind) && usedAt(b.kind, k));
}
export function giveOrder(g: Game, p: Person, order: Order | null): void {
  p.order = order;
  const m = doingOf(g, p);
  if (m) { m.dig = m.stroll = null; m.timer = 0; }
  g.events.push({ type: 'sound', name: 'rotate' }, { type: 'save' });
}
/** An order in a few words. */
export function orderText(g: Game, o: Order | null): string {
  if (!o) return 'No orders';
  if (o.job === 'mine') return `Digs ${low(RES[o.item].name)} for ${the(g, o.to)}`;
  if (o.job === 'carry') return `Carries ${o.item ? low(RES[o.item].name) : 'things'} from ${the(g, o.from)} to ${the(g, o.to)}`;
  if (o.job === 'guard') return o.at === OUTER ? 'Walks along the walls' : `Holds ${the(g, o.at)}`;
  return o.job === 'mend' ? 'Repairs the base' : `Works at ${the(g, o.at)}`;
}

/** How good somebody is at this, as a multiple. Everyone has one thing they are better at. */
const GROW: BuildingKind[] = ['hydro', 'habitat', 'collector', 'well', 'oxygen'];
const skill = (p: Person, what: 'dig' | 'build' | 'grow' | 'craft') => (tradeOf(p).good === what ? CREW.better : 1) * (p.rest <= 0 ? 0.5 : 1);
const workKind = (b: Building) => b.built < 1 || b.improving !== undefined || b.mending !== undefined ? 'build' : b.kind === 'rig' || b.kind === 'quarry' ? 'dig' : GROW.includes(b.kind) ? 'grow' : 'craft';

/* ---------- Places ---------- */

/** All the walls that wait for materials, as one place. What is put there goes to the nearest one that needs it. */
function wallSpot(g: Game, p: Point): Spot {
  const all = wanting(g.s, p), sum = (of: (w: Wall, k: ItemKind) => number) => stock(Object.fromEntries(ITEMS.map(k => [k, all.reduce((n, w) => n + of(w, k), 0)])));
  return { name: 'Walls', size: null, things: () => sum((w, k) => w.fed![k]), room: k => all.reduce((n, w) => n + wallNeeds(w, k), 0), add: (k, n) => { for (const w of all) { const some = min(n, wallNeeds(w, k)); w.fed![k] += some; n -= some; } } };
}
const spot = (g: Game, id: number, p: Point = { x: 0, z: 0 }): Spot | null => id === OUTER ? wallSpot(g, p) : spotOf(g, id === SHIP ? { at: 'ship' } : { at: 'building', id });
/** Where person number i stands at a place, clear of the others. */
function standAt(g: Game, id: number, i: number, p: Point = { x: 0, z: 0 }): Pick<Task, 'at' | 'face'> {
  const b = buildingById(g.s, id), aside = (i % 4 - 1.5) * 1.1;
  if (id === OUTER) return wallSide(wanting(g.s, p)[0] ?? nearestWall(g.s, p, Infinity, underWay) ?? wallsOf(g.s)[0], p, aside);
  if (b) return { at: fromPlan(b, { x: (planOf(b)?.door?.x ?? 0) + aside, z: radiusOf(b) + 1 }), face: b };
  const a = g.ship.heading + 1.9 + (i % 4) * 0.22;
  let r = 5;
  while (r < 30 && g.ship.circles.some(c => hypot(sin(a) * r - c.x, cos(a) * r - c.z) < c.r + 1)) r += 0.5;
  return { at: { x: sin(a) * r, z: cos(a) * r }, face: { x: 0, z: 0 } };
}
/** Beside a wall, on the side of the ship. */
function wallSide(w: Wall | undefined, p: Point, aside: number): Pick<Task, 'at' | 'face'> {
  if (!w) return { at: p, face: p };
  const m = wallMiddle(w), long = distance(w.a, w.b), ux = (w.b.x - w.a.x) / long, uz = (w.b.z - w.a.z) / long, side = m.x * uz - m.z * ux > 0 ? -1 : 1, on = { x: m.x + ux * aside, z: m.z + uz * aside };
  return { at: { x: on.x + uz * side * 1.5, z: on.z - ux * side * 1.5 }, face: on };
}
const hasDoor = (b: Building | null): Building | undefined => b && b.built >= 1 && (b.kind === 'habitat' || planOf(b)?.room) ? b : undefined;
/** At a place, and inside of it if it has a door. */
const go = (g: Game, id: number, i: number, p?: Point) => ({ ...standAt(g, id, i, p), inside: hasDoor(buildingById(g.s, id)) });

/** Put away what they carry, as far as there is room. */
function unload(g: Game, p: Person, id: number): void {
  const to = spot(g, id, p);
  for (const k of ITEMS) {
    const n = min(p.load[k] ?? 0, to?.room(k) ?? 0);
    if (n <= 0 || !takes(g, id, k)) continue;
    to!.add(k, n);
    p.load[k]! -= n;
    if (!p.load[k]) delete p.load[k];
    g.brought += n;
  }
}

/* ---------- Taking cover ---------- */

/** The alarm sounds, so this one hides. In an attack, guards stay at their posts. While the game is closed everybody looks after themselves. */
export const hides = (g: Game, p: Person): boolean => alarmOn(g) && !g.away && !(p.order?.job === 'guard' && eventNow(g)?.kind === 'attack');
/** Out in the open, where a storm can reach them. */
export const outdoors = (g: Game, p: Person): boolean => { const m = doingOf(g, p); return !m || !m.there || !(m.task.inside || m.task.aboard); };
/** The nearest living quarters that still stand, or the ship. */
function cover(g: Game, p: Person, i: number, runs = false): Task {
  const home = g.s.buildings.filter(b => b.kind === 'habitat' && b.built >= 1 && !broken(b)).sort((a, b) => distance(a, p) - distance(b, p))[0], ship = !home || distance(p, { x: 0, z: 0 }) < distance(p, home) - radiusOf(home);
  return { key: 'hide', ...go(g, ship ? SHIP : home.id, i), ...(ship && { aboard: true as const }), text: runs ? 'Running for cover' : ship ? 'Taking cover in the ship' : 'Taking cover in the living quarters', still: d => { p.rest = min(1, p.rest + d / CREW.sleep / 2); } };
}

/* ---------- What to do next ---------- */

/** Decided anew every step, from nothing but the state of things, so an order can change at any moment. */
function decide(g: Game, p: Person, i: number, m: Doing): Task {
  const bed = beds(g)[i], wait = (key: string, id: number, text: string, bad = true): Task => ({ key, ...go(g, id, i), inside: undefined, text, bad });
  if (hides(g, p) || m.flees > 0) return cover(g, p, i, m.flees > 0);
  // Nobody at a post sits down to eat or goes to bed in the middle of an attack.
  if (p.order?.job === 'guard' && underAttack(g) && !trouble(g, p)) return guard(g, p, m, p.order.at);
  if (bed && restsNow(g, p)) return { key: 'sleep', ...go(g, bed.id, i), text: 'Asleep', still: d => { p.rest = min(1, p.rest + d / CREW.sleep); } };
  const food = larder(g, 'meals')[0], water = larder(g, 'water')[0], from = p.water < CREW.ask && water ? water : p.food < CREW.ask && food ? food : null;
  if (from) return {
    key: 'eat', ...go(g, from.id, i), text: from === food ? 'Eating' : 'Drinking', seconds: CREW.eat,
    done: () => { // whatever they came for, they have some of both
      const have = from.things;
      if (have.water >= 1 && p.water < 0.8) { have.water--; p.water = 1; }
      if (have.meals >= 1 && p.food < 0.5) { have.meals--; p.food = 1; }
    },
  };
  const no = trouble(g, p);
  if (m.weak || (p.ill !== undefined && !bed)) return { key: 'ill', ...go(g, SHIP, i), aboard: true, text: no, bad: true };
  if (no) return bed ? { key: 'home', ...go(g, bed.id, i), text: no, bad: true } : wait('home', SHIP, no);
  const o = p.order;
  if (!o) return stroll(g, m);
  if (o.job === 'work') return o.at === OUTER ? workWalls(g, p, i) : work(g, p, i, buildingById(g.s, o.at)!);
  if (o.job === 'guard') return guard(g, p, m, o.at);
  if (o.job === 'mend') return mend(g, p, i);
  const load = loadOf(p), name = the(g, o.to), keep = (k: ItemKind) => takes(g, o.to, k) && (!o.item || k === o.item), put = (id: number): Task => ({ key: 'put' + id, ...go(g, id, i, p), text: `Bringing ${ITEMS.filter(k => p.load[k]).map(k => low(RES[k].name)).join(', ')} to ${the(g, id)}`, seconds: CREW.handle, done: () => unload(g, p, id) });
  if (ITEMS.some(k => p.load[k] && !keep(k))) return put(SHIP); // left over from something else
  const to = spot(g, o.to)!, full = ITEMS.some(k => p.load[k]) && ITEMS.every(k => !p.load[k] || to.room(k) < 1);
  if (full) return wait('full', o.to, `${name[0].toUpperCase() + name.slice(1)} has no room for more`);
  if (o.job === 'mine') {
    if (load >= CREW.pack || (load && to.room(o.item) <= load)) return put(o.to);
    if (to.room(o.item) < 1) return wait('full', o.to, `${name[0].toUpperCase() + name.slice(1)} has no room for more`);
    const home = standAt(g, o.to, i).at;
    if (!m.dig || !hasOre(m.dig) || m.dig.kind !== o.item) m.dig = depositNear(g, o.item, home);
    const d = m.dig;
    if (!d) return load ? put(o.to) : wait('none', o.to, `No ${low(RES[o.item].name)} on the map within ${CREW.reach} m. Scan further out`);
    const at = near(d, home), a = atan2(at.x - d.x, at.z - d.z) + (i - 1.5) * 0.7;
    return { key: 'dig' + d.id, at: { x: d.x + sin(a) * 2.1, z: d.z + cos(a) * 2.1 }, face: d, tool: true, digs: true, text: `Digging ${low(RES[o.item].name)}, ${load} of ${CREW.pack}`, seconds: CREW.dig[g.s.upgrades.drill ? 1 : 0] / skill(p, 'dig'), done: () => { if (!hasOre(d)) return; d.amount--; p.load[o.item] = (p.load[o.item] ?? 0) + 1; } };
  }
  if (load) return put(o.to);
  const picks = toFetch(g, o), many = picks.reduce((n, [, c]) => n + c, 0), source = the(g, o.from);
  if (!many) return wait('wait', o.from, toFetch(g, o, true).length ? `There is enough at ${name} for now` : `Nothing to fetch from ${source} yet`, false);
  if (many < CREW.least && o.from !== SHIP && o.to !== OUTER && !isSite(buildingById(g.s, o.to) ?? { built: 1 } as Building)) return wait('wait', o.from, `Waiting for more at ${source}`, false);
  return {
    key: 'get' + o.from, ...go(g, o.from, i), text: `Fetching ${picks.map(([k]) => low(RES[k].name)).join(', ')} from ${source}`, seconds: CREW.handle,
    done: () => {
      const b = buildingById(g.s, o.from), bin = b && isMachine(b.kind) && b.kind !== 'quarry' ? b : null; // a quarry keeps its stone and sand apart
      for (const [k, n] of toFetch(g, o)) {
        const got = bin ? emptyBin(bin, n)?.count ?? 0 : n;
        if (!bin) (b ? b.tray! : g.s.stores)[k] -= n;
        if (got) p.load[k] = (p.load[k] ?? 0) + got;
      }
    },
  };
}

/** Guards stand watch at night, so they sleep by day. */
const restsNow = (g: Game, p: Person): boolean => p.order?.job === 'guard' ? hourOf(g.s) >= CREW.offDuty[0] && hourOf(g.s) < CREW.offDuty[1] : crewAsleep(g);
/** Hold a post, or walk from wall to wall along the inside. */
function guard(g: Game, p: Person, m: Doing, at: number): Task {
  if (at === OUTER) {
    const all = wallsOf(g.s).map(w => ({ w, a: atan2(wallMiddle(w).x, wallMiddle(w).z) })).sort((a, b) => a.a - b.a || a.w.id - b.w.id), w = all[(m.beat + p.who * Math.ceil(all.length / 4)) % all.length].w, place = wallSide(w, p, 0);
    return { key: 'beat' + w.id, ...place, face: { x: place.face.x * 2 - place.at.x, z: place.face.z * 2 - place.at.z }, text: 'Walking along the walls', seconds: 5, done: () => { m.beat++; } };
  }
  const b = buildingById(g.s, at)!, far = hypot(b.x, b.z) || 1, r = radiusOf(b) + 0.9, ux = b.x / far, uz = b.z / far; // on the side of the ship, looking out past it
  return { key: 'guard' + at, at: { x: b.x - ux * r, z: b.z - uz * r }, face: { x: b.x + ux * 9, z: b.z + uz * 9 }, text: b.built < 1 ? `Waiting until ${the(g, at)} is finished` : `Holding ${the(g, at)}`, still: () => { if (b.built >= 1) g.manned.add(at); } };
}
function workWalls(g: Game, p: Person, i: number): Task {
  const w = nearestWall(g.s, p, Infinity, underWay), aside = (i % 4 - 1.5) * 1.6;
  if (!w) return { key: 'walls', ...go(g, OUTER, i, p), text: 'Waiting for materials at the walls', bad: true };
  return { key: 'wall' + w.id, ...wallSide(w, p, aside), tool: true, text: 'Building the walls', still: () => { g.help.set(w.id, (g.help.get(w.id) ?? 0) + CREW.help * skill(p, 'build')); } };
}

/** What one trip would bring: [item, how many]. From a building only what it has no use for itself, unless you asked for just that. anyway: also when there is plenty. */
function toFetch(g: Game, o: Order & { job: 'carry' }, anyway = false): [ItemKind, number][] {
  const b = buildingById(g.s, o.from), dest = buildingById(g.s, o.to), to = spot(g, o.to), picks: [ItemKind, number][] = [];
  if (!to) return picks;
  const there = to.things(), have = (k: ItemKind) => !b ? g.s.stores[k] : isMachine(b.kind) ? spot(g, b.id)?.things()[k] ?? 0 : k === o.item || !usedAt(b.kind, k) ? b.tray?.[k] ?? 0 : 0;
  let left: number = CREW.pack;
  // The scarcest there goes first, and one kind never fills up the whole place.
  for (const k of ITEMS.filter(k => (!o.item || k === o.item) && takes(g, o.to, k)).sort((a, b) => there[a] - there[b])) {
    const n = Math.floor(min(left, have(k), to.room(k), dest && !isSite(dest) && !anyway ? max(0, CREW.fill - there[k]) : Infinity));
    if (n > 0) { picks.push([k, n]); left -= n; }
  }
  return picks;
}

const depositNear = (g: Game, kind: DepositKind, home: Point): Deposit | null => {
  let best: Deposit | null = null, far: number = CREW.reach;
  for (const d of g.deposits) if (d.kind === kind && d.mine === undefined && hasOre(d) && g.found.has(d.id) && !isBelow(d)) { const m = distance(d, home); if (m < far) { far = m; best = d; } }
  return best;
};
/** Metres to the nearest one they could dig for this place, or null. */
export const digFrom = (g: Game, kind: DepositKind, id: number): number | null => { const at = standAt(g, id, 0).at, d = depositNear(g, kind, at); return d && distance(d, at); };

function work(g: Game, p: Person, i: number, b: Building): Task {
  const place = { key: 'work' + b.id, ...go(g, b.id, i) }, name = the(g, b.id);
  if (isSite(b)) return { ...place, text: `Waiting for materials at ${name}`, bad: true };
  const more = CREW.help * skill(p, workKind(b));
  return { ...place, tool: !place.inside, text: b.built < 1 ? `Building ${name}` : b.mending !== undefined ? `Repairing ${name}` : b.improving !== undefined ? `Improving ${name}` : `Working at ${name}`, still: () => { g.help.set(b.id, (g.help.get(b.id) ?? 0) + more); } };
}

/** Go round the base: repair what is badly worn, worst first, with materials from the ship's hold, and brush off sand. */
function mend(g: Game, p: Person, i: number): Task {
  const load = loadOf(p), up: (Building | Wall)[] = [...g.s.buildings, ...wallsOf(g.s)].filter(b => b.built >= 1), aside = (i % 4 - 1.5) * 1.6, worst = up.filter(b => b.mending !== undefined || harmOf(b) >= CREW.mendFrom).sort((a, b) => harmOf(b) - harmOf(a));
  const to = (t: Building | Wall) => isBuilding(t) ? go(g, t.id, i) : { ...wallSide(t, p, aside), inside: undefined }, name = (t: Building | Wall) => isBuilding(t) ? the(g, t.id) : `the ${low(wallName(t))}`;
  const covers = (have: Readonly<Cost>, b: Building | Wall) => Object.entries(repairCost(b)).every(([k, n]) => (have[k as ItemKind] ?? 0) >= n);
  // Finish what is begun. Two of them do not start on the same one, because it is being repaired by then.
  const begun = worst.find(b => b.mending !== undefined), can = worst.find(b => b.mending === undefined && covers(p.load, b));
  if (begun && !load) return isBuilding(begun) ? work(g, p, i, begun) : { key: 'work' + begun.id, ...to(begun), tool: true, text: `Repairing ${name(begun)}`, still: () => { g.help.set(begun.id, (g.help.get(begun.id) ?? 0) + CREW.help * skill(p, 'build')); } };
  if (can) return { key: 'mend' + can.id, ...to(can), text: `Repairing ${name(can)}`, tool: true, seconds: CREW.handle, done: () => {
    for (const [k, n] of Object.entries(repairCost(can)) as [ItemKind, number][]) { p.load[k]! -= n; if (!p.load[k]) delete p.load[k]; }
    beginRepair(g, can);
  } };
  const back: Task = { key: 'back', ...go(g, SHIP, i), text: 'Taking materials back to the ship', seconds: CREW.handle, done: () => unload(g, p, SHIP) };
  if (load) return back;
  const next = worst.find(b => b.mending === undefined && covers(g.s.stores, b));
  if (next) return { key: 'parts' + next.id, ...go(g, SHIP, i), text: `Fetching materials to repair ${name(next)}`, seconds: CREW.handle, done: () => {
    if (!covers(g.s.stores, next)) return;
    for (const [k, n] of Object.entries(repairCost(next)) as [ItemKind, number][]) { g.s.stores[k] -= n; p.load[k] = (p.load[k] ?? 0) + n; }
  } };
  const sandy = up.filter(b => dustOf(b) > WEAR.dustTop + 0.02).sort((a, b) => +isBuilding(b) - +isBuilding(a) || dustOf(b) - dustOf(a) || a.id - b.id), dusty = sandy[i % (sandy.length || 1)];
  if (dusty) return { key: 'sweep' + dusty.id, ...to(dusty), inside: undefined, tool: true, text: `Brushing the sand off ${name(dusty)}`, still: d => { const left = dustOf(dusty) - d / CREW.sweep; if (left > 0) dusty.dust = left; else delete dusty.dust; } };
  if (worst.length) return { key: 'short', ...go(g, SHIP, i), inside: undefined, bad: true, text: `The ship lacks materials to repair ${the(g, worst[0].id)}: ${Object.entries(repairCost(worst[0])).map(([k, n]) => `${n} ${low(RES[k as ItemKind].name)}`).join(', ')}` };
  return { key: 'fine', ...go(g, SHIP, i), inside: undefined, text: 'Everything is in order' };
}

/** Nothing to do: look in on one building after another. */
function stroll(g: Game, m: Doing): Task {
  if (!m.stroll || m.stroll.left <= 0) {
    const all = g.s.buildings.filter(b => b.built >= 1 && b.kind !== 'pad' && b.kind !== 'spaceport' && !isMachine(b.kind) && !isPost(b.kind) && distance(b, { x: 0, z: 0 }) < 120), b = all[Math.floor(random() * all.length)], a = random() * 2 * PI, r = b ? radiusOf(b) + 1 : 0;
    m.stroll = b ? { at: { x: b.x + sin(a) * r, z: b.z + cos(a) * r }, face: b, left: 4 + random() * 10 } : { ...standAt(g, SHIP, Math.floor(random() * 4)), left: 8 };
  }
  const s = m.stroll;
  return { key: 'stroll', at: s.at, face: s.face, text: 'Waiting for orders', still: d => { s.left -= d; } };
}

/* ---------- Going on ---------- */

/** Who comes down next: somebody new, with the trade the base has the fewest of. */
function nextWho(s: State): number {
  const been = new Set([...s.people ?? [], ...s.fallen ?? []].map(p => p.who)), many = (who: number) => (s.people ?? []).filter(p => p.who % 4 === who % 4).length;
  let best = -1;
  for (let who = 0, seen = 0; seen < 4; who++) if (!been.has(who)) { seen++; if (best < 0 || many(who) < many(best)) best = who; }
  return best;
}
/** Give names to whoever has landed and has none yet. */
export function meetCrew(g: Game): void {
  const s = g.s, all = s.people ??= [];
  if (all.length >= s.crew) return;
  while (all.length < s.crew) {
    const who = nextWho(s), pad = s.buildings.find(b => b.kind === 'spaceport' && b.built >= 1), { at } = standAt(g, pad?.id ?? SHIP, who);
    all.push({ who, x: at.x, z: at.z, food: 0.85 - who % 4 * 0.06, water: 0.8 - who % 4 * 0.05, rest: 1, load: {}, order: null });
  }
  if (!s.fallen && ['signal', 'home'].includes(currentStep(s).id)) g.events.push({ type: 'radio', text: RADIO.orders });
}

/** Orders that have come to an end, or make no sense any more. */
function tidy(g: Game, p: Person): void {
  const o = p.order;
  if (!o) return;
  const gone = (id: number) => id === OUTER ? !g.s.walls : id !== SHIP && !buildingById(g.s, id), end = (text: string) => { p.order = null; g.events.push({ type: 'toast', text: `${nameOf(p)}: ${text}`, time: 5 }, { type: 'save' }); };
  if (o.job === 'guard') { if (gone(o.at)) p.order = null; return; }
  if (o.job === 'work' && o.at === OUTER) { if (!wallsOf(g.s).some(w => underWay(w) || w.fed)) end('the walls are finished. What next?'); return; }
  if (o.job === 'work') { const b = buildingById(g.s, o.at); if (!b) p.order = null; else if (!canHelp(b)) end(`the ${low(BLD[b.kind].name)} is finished. What next?`); return; }
  if (o.job === 'mend') return;
  if (gone(o.to) || (o.job === 'carry' && gone(o.from))) { p.order = null; return; }
  if (o.to === OUTER && (o.item ? !takes(g, OUTER, o.item) : !wanting(g.s, p).length)) return end('everything is at the walls. What next?');
  const b = buildingById(g.s, o.to);
  if (!b) return;
  if (b.built < 1 ? !isSite(b) || (o.item && !siteNeeds(b, o.item)) : o.item && !usedAt(b.kind, o.item)) end(`everything is at the ${low(BLD[b.kind].name)}. What next?`);
}

const fresh = (p: Person): Doing => ({ task: { key: '', at: p, face: p, text: '' }, timer: 0, heading: 0, there: false, dig: null, stroll: null, way: [], wayTimer: 0, wayTo: '', beat: 0, near: [], stuck: 0, ghost: 0, flees: 0, weak: false, walls: [], wallTimer: 0 });

/** Everybody goes on for one step. */
export function runPeople(g: Game, d: number): void {
  g.help.clear();
  g.manned.clear();
  const all = crewOf(g);
  all.forEach((p, i) => {
    let m = g.crew.get(p.who);
    if (!m) g.crew.set(p.who, m = fresh(p));
    p.food = max(0, p.food - d / CREW.food);
    p.water = max(0, p.water - d / CREW.water);
    p.rest = max(0, p.rest - d / CREW.awake);
    tidy(g, p);
    feel(g, p, m, d);
    let left = d;
    for (let i2 = 0; left > 1e-9 && i2 < 30; i2++) {
      const t = decide(g, p, i, m);
      if (t.key !== m.task.key) m.timer = 0;
      m.task = t;
      if (!(m.there = distance(p, t.at) < 0.7)) { left = walk(g, p, m, t, left); if (!(m.there = distance(p, t.at) < 0.7)) return; continue; }
      const to = near(p, t.face);
      m.heading = turn(m.heading, atan2(to.x - p.x, to.z - p.z), min(1, left * 4));
      if (t.seconds === undefined) { t.still?.(left); return; }
      m.timer += left;
      if (m.timer < t.seconds) return;
      left = m.timer - t.seconds;
      m.timer = 0;
      t.done!();
    }
  });
  speakUp(g, all);
  g.s.hungry = all.some(p => p.food <= 0);
}

/** An attack is on, or about to begin. */
const underAttack = (g: Game): boolean => !g.away && eventNow(g)?.kind === 'attack';
/** On watch outside, with a weapon if the base has any. */
export const guardsPost = (g: Game, p: Person): boolean => { const k = doingOf(g, p)?.task.key ?? ''; return p.order?.job === 'guard' && (k.startsWith('guard') || k.startsWith('beat')); };
const armed = (g: Game) => g.s.buildings.some(b => b.kind === 'armory' && b.built >= 1);
/** Wounds, and running away from whatever makes them. */
function feel(g: Game, p: Person, m: Doing, d: number): void {
  m.flees = max(0, m.flees - d);
  if (!g.away && g.wild.all.length && outdoors(g, p) && !(p.order?.job === 'guard' && armed(g) && !m.weak) && danger(g, p, CREW.flee)) m.flees = 6;
  if (p.health === undefined) { m.weak = false; return; }
  const care = g.s.buildings.some(b => b.kind === 'medical' && b.built >= 1 && isPowered(g, b));
  if (m.there && (m.task.inside || m.task.aboard)) p.health += d / (care ? CREW.healsCared : CREW.heals); else if (!m.weak) p.health += d / CREW.heals / 4;
  m.weak = p.health < (m.weak ? 0.75 : CREW.weak);
  if (p.health >= 1) delete p.health;
}
/** One of the crew is hurt, and may die of it. */
export function harmCrew(g: Game, p: Person, amount: number, why: Fallen['why']): void {
  const s = g.s, was = p.health ?? 1, now = was - amount;
  p.health = max(0, now);
  if (now > 0) { if (was >= CREW.weak && now < CREW.weak) g.events.push({ type: 'toast', text: `${nameOf(p)} is badly hurt`, time: 5 }, { type: 'sound', name: 'caution' }); return; }
  s.people = crewOf(g).filter(o => o !== p);
  s.crew = s.people.length;
  g.crew.delete(p.who);
  (s.fallen ??= []).push({ who: p.who, sol: Math.floor(s.time / DAY + 0.25) + 1, why });
  g.events.push({ type: 'fallen', who: p.who, x: p.x, z: p.z }, { type: 'radio', text: RADIO.fallen(nameOf(p), s.fallen.length === 1) }, { type: 'sound', name: 'alarm' }, { type: 'save' });
}

/** The commander slept, and this much of the crew's night went by in a moment. */
export function restCrew(g: Game, clock: number): void {
  if (!crewAsleep(g)) return;
  const n = beds(g).length;
  crewOf(g).forEach((p, i) => { if (i < n && p.order?.job !== 'guard') p.rest = min(1, p.rest + clock / CREW.sleep); });
}

/** Control says it once when the crew stop for want of something. */
function speakUp(g: Game, all: Person[]): void {
  const now = { water: all.some(p => p.water <= 0), food: all.some(p => p.food <= 0), air: all.length > airFor(g) };
  for (const k of ['water', 'food', 'air'] as const) {
    if (now[k] && !g.told.has(k)) { g.told.add(k); g.events.push({ type: 'radio', text: RADIO[k] }); } else if (!now[k]) g.told.delete(k);
  }
}
/** What the crew are missing, in one line for the overlay, or ''. */
export function shortOf(g: Game): string {
  const all = crewOf(g), n = (list: Person[], what: string) => list.length ? `${list.length} ${what}` : '';
  return n(all.filter(p => doingOf(g, p)?.weak), 'wounded') || n(all.filter(p => p.ill !== undefined), 'ill') || n(all.slice(airFor(g)), 'without air') || n(all.filter(p => p.water <= 0), 'thirsty') || n(all.filter(p => p.food <= 0), 'hungry');
}

/** Move towards where the work is. Returns the time that is left over. */
function walk(g: Game, p: Person, m: Doing, t: Task, d: number): number {
  const v = m.flees > 0 ? CREW.dash : p.order || t.key !== 'stroll' ? CREW.run : CREW.stroll, to = near(p, t.at), far = distance(p, to), s = g.s;
  let goal = to, step = far;
  if (d > 0.2) { // too long a step to walk round things: straight there, a little slower to make up for it
    const step = min(far, v * 0.85 * d);
    p.x += (to.x - p.x) / far * step; p.z += (to.z - p.z) / far * step;
    if (step >= far) { p.x = t.at.x; p.z = t.at.z; }
    return d - step / (v * 0.85);
  }
  if ((m.wallTimer -= d) <= 0) { m.wallTimer = 0.4; m.walls = wallsNear(g, p); m.near = wallsOf(s).filter(w => isSolid(w) && onWall(w, p).far < 5); }
  // Around the walls and through the gates, one corner after another.
  if (s.walls) {
    const key = `${t.key} ${t.at.x.toFixed()} ${t.at.z.toFixed()}`;
    if ((m.wayTimer -= d) <= 0 || key !== m.wayTo) { m.wayTimer = 1.5; m.wayTo = key; m.way = routeTo(s, p, to) ?? [to]; }
    while (m.way.length > 1 && distance(p, m.way[0]) < 0.9) m.way.shift();
    if (m.way.length > 1) { goal = m.way[0]; step = distance(p, goal) || 0.01; }
  }
  let x = (goal.x - p.x) / step, z = (goal.z - p.z) / step;
  const walls = m.ghost > 0 ? [] : [...m.walls, { x: g.s.x, z: g.s.z, r: g.s.inRover ? 0.1 : 1.1 }];
  m.ghost -= d;
  for (const w of walls) {
    const dx = p.x - w.x, dz = p.z - w.z, m = hypot(dx, dz) || 0.01, gap = m - w.r;
    if (gap > 1.6 || x * dx + z * dz > 0) continue;
    const side = x * -dz + z * dx > 0 ? 1 : -1, k = 1 - max(0, gap) / 1.6;
    x += (-dz / m * side * 1.6 + dx / m * 0.5) * k;
    z += (dx / m * side * 1.6 + dz / m * 0.5) * k;
  }
  m.heading = turn(m.heading, atan2(x, z), min(1, d * 5));
  const speed = v * clamp(cos(angleBetween(m.heading, atan2(x, z))), 0.25, 1);
  p.x += sin(m.heading) * speed * d;
  p.z += cos(m.heading) * speed * d;
  for (const w of walls) { const far = hypot(p.x - w.x, p.z - w.z) || 0.01; if (far < w.r) { p.x = w.x + (p.x - w.x) / far * w.r; p.z = w.z + (p.z - w.z) / far * w.r; } }
  if (m.ghost <= 0) for (const w of m.near) { const at = onWall(w, p), r = WALLS.thick[levelOf(w) - 1] / 2 + 0.35; if (at.far < r && at.far > 1e-4 && openness(g, w) < 0.5) { p.x = at.x + (p.x - at.x) / at.far * r; p.z = at.z + (p.z - at.z) / at.far * r; } }
  // Caught behind something: after a while they simply get through.
  m.stuck = distance(p, goal) > step - v * d * 0.2 ? m.stuck + d : max(0, m.stuck - d * 0.5);
  if (m.stuck > 5) { m.stuck = 0; m.ghost = 4; if (t.key === 'stroll') m.stroll = null; }
  return 0;
}

/** Round shapes to walk around, close by. */
function wallsNear(g: Game, p: Point): Doing['walls'] {
  const s = g.s, all = [
    ...rovers(s).map(r => ({ x: r.x, z: r.z, r: 3.2 })), ...g.ship.circles.map(c => ({ x: c.x, z: c.z, r: c.r + 0.4 })),
    ...s.buildings.filter(b => b.kind !== 'pad' && b.kind !== 'spaceport').map(b => ({ x: b.x, z: b.z, r: radiusOf(b) + 0.4 })),
    ...g.deposits.filter(d => distance(d, p) < 12 && hasOre(d)).map(d => ({ x: d.x, z: d.z, r: 1.7 })),
    ...cragsLeft(s.buildings, s.roads).filter(c => distance(c, p) < c.reach + 12).flatMap(c => c.walls.map(w => ({ x: w.x, z: w.z, r: w.r + 0.5 }))),
    ...fieldAt(p) ? lava.map(l => ({ x: l.x, z: l.z, r: l.r + 0.7 })) : [],
  ];
  return all.filter(w => distance(w, p) < w.r + 9).map(w => ({ ...near(p, w), r: w.r }));
}

/** Whoever stands close enough to talk to, and is not behind a door. */
export function personNear(g: Game, at: Point, reach: number): Person | null {
  return crewOf(g).filter(p => { const m = doingOf(g, p); return m && !(m.there && m.task.inside) && distance(p, at) < reach; }).sort((a, b) => distance(a, at) - distance(b, at))[0] ?? null;
}
