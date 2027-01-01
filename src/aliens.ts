// The creatures of Veyra: what they are, where they live, whom they go for, and their attacks on the base. Rules only; wild.ts draws them.
// Each one is a Mark in g.marks as well, so the commander, turrets and searchlights deal with them like with any target.
// Every number is a guess, made to be changed after playing. Distances in metres, times in seconds.
import { hurt } from './body.ts';
import { beginEvent, endEvent, eventNow, type EventNow } from './calendar.ts';
import { cragsLeft } from './crags.ts';
import { bag, bagFull, bagSize, inside, isAboard, me, radiusOf, rovers, sealed, total, type Game } from './game.ts';
import { angleBetween, clamp, distance, near, turn, type Point } from './maths.ts';
import { isBelow } from './mines.ts';
import { crewOf, doingOf, guardsPost, harmCrew, outdoors } from './people.ts';
import { groundAt } from './planet.ts';
import { routeTo } from './route.ts';
import { finished, type Building, type Person, type RoverState, type Wall, type Wild } from './state.ts';
import { dustAt, type Warning } from './storms.ts';
import { RADIO } from './story.ts';
import { lava } from './vents.ts';
import { vehicleOf } from './vehicles.ts';
import { crossing, isSolid, onWall, openness, wallMiddle, wallsOf } from './walls.ts';
import { clearWay, strike as shoot, wayTo, type Mark } from './weapons.ts';
import { broken, isBuilding, isWall, strike as wreck, type Thing } from './wear.ts';

const { sin, cos, atan2, hypot, min, max, random, PI, abs, floor, round } = Math;

export type AlienKind = 'skitter' | 'spitter' | 'breaker' | 'matriarch' | 'colossus';
export type Tier = 1 | 2 | 3;
type Stats = { name: string; health: number; pace: number; reach: number; every: number; bite: number; blow: number; r: number; up: number; wide: number; cost: number; shy: number; range?: number; boss?: true };
/**
 * health: what it takes to bring one down. pace: metres a second. reach: from its middle to what it can hit. every: seconds between blows. bite: share of somebody's health one blow takes. blow: points of damage to things.
 * r, up: its size as a target, and how high its middle is. wide: room it takes up on the ground. cost: what it counts for when an attack is put together. shy: after how many attacks they join in.
 * boss: only the cannon of a rover gets through its armour.
 */
export const ALIENS: Record<AlienKind, Stats> = {
  skitter: { name: 'Skitter', health: 45, pace: 3.6, reach: 1.5, every: 1.1, bite: 0.07, blow: 2.6, r: 0.6, up: 0.55, wide: 0.6, cost: 1, shy: 0 },
  spitter: { name: 'Spitter', health: 90, pace: 2.5, reach: 2, every: 3.2, bite: 0.13, blow: 9, r: 0.85, up: 1.6, wide: 0.9, cost: 3, shy: 1, range: 26 },
  breaker: { name: 'Breaker', health: 560, pace: 2, reach: 3.4, every: 2.4, bite: 0.34, blow: 30, r: 1.6, up: 1.7, wide: 1.8, cost: 8, shy: 3 },
  matriarch: { name: 'The Matriarch', health: 3200, pace: 2.3, reach: 6.5, every: 2.6, bite: 0.42, blow: 42, r: 2.7, up: 3.4, wide: 2.6, cost: 0, shy: 99, range: 40, boss: true },
  colossus: { name: 'The Colossus', health: 4400, pace: 1.9, reach: 7.5, every: 3, bite: 0.6, blow: 75, r: 3.4, up: 4.6, wide: 3, cost: 0, shy: 99, boss: true },
};
/** They grow up twice. size, tough, hard, cost: times what the first tier has. */
export const TIERS = [{ size: 1, tough: 1, hard: 1, cost: 1 }, { size: 1.18, tough: 1.8, hard: 1.4, cost: 1.8 }, { size: 1.4, tough: 3.2, hard: 2, cost: 3.2 }];
const GROWN: Partial<Record<AlienKind, [string, string]>> = { skitter: ['Stalker', 'Ripper'], spitter: ['Scalder', 'Blighter'], breaker: ['Crusher', 'Juggernaut'] };
const grown = Object.fromEntries((Object.keys(ALIENS) as AlienKind[]).map(k => [k, TIERS.map((u, i): Stats => {
  const o = ALIENS[k];
  return !i || o.boss ? o : { ...o, name: GROWN[k]![i - 1], health: round(o.health * u.tough), reach: o.reach * u.size, bite: o.bite * u.hard, blow: o.blow * u.hard, r: o.r * u.size, up: o.up * u.size, wide: o.wide * u.size, cost: o.cost * u.cost };
})])) as Record<AlienKind, Stats[]>;
/** What one of them can do, at its own tier. */
export const statsOf = (a: { what: AlienKind; tier: Tier }): Stats => grown[a.what][a.tier - 1];
export const WILD = {
  hears: 30, rover: 46, shot: 75, // how close somebody on foot, a vehicle, or a shot is noticed
  roams: 90, // they give up this far from their burrow
  brood: 14, most: 6, // seconds until another comes out of a nest while it is attacked, and how many at once
  births: 11, litter: 8, // seconds between two that the Matriarch sets down while she fights, and how many at once
  grows: 5, // attacks beaten off until everything in the nests is one tier up
  boss: { from: 5, every: 3, leaves: { matriarch: [130, 14], colossus: [90, 18] } as Record<string, [number, number]> }, // attacks until a Colossus comes along, and again after so many more. What a dead one leaves: organics, iridium
  heaps: 14, // of remains that lie about at once
  sooner: 90, // more seconds of warning, once Control knows how they move
  from: 190, // metres from the middle of the base where it gathers
  atOnce: 12, // of them on the map in an attack. The others follow
  tires: 300, // seconds until what is left of an attack gives up
  enough: 3, // buildings and vehicles they break before they go home. One more with every attack, up to enoughTop
  enoughTop: 8,
  flees: 0.15, // share that is left when the rest lose heart
  ram: 4, hit: 20, hurts: 2.5, // metres a second from which a vehicle runs over a small one, damage to it for each, and what that does to the vehicle
  spit: 15, splash: 2.2, // metres a second, and metres around the place where it lands
  guard: { range: 30, every: 0.45, hit: 9 }, // guards on foot, once there is an armory
};

/**
 * Where they live. burrow: attacks on the base come from these. little: a few sacs, quick to clear. hive: a whole base of theirs, with three pods around its heart, which cannot be hurt while a pod lives.
 * health. wakes: metres from which its creatures are there. back: seconds of play until it is lived in again. organics, iridium: what is left when it is destroyed.
 */
export type NestKind = 'burrow' | 'little' | 'hive' | 'pod';
export const NESTS: Record<NestKind, { name: string; health: number; wakes: number; back: number; organics: number; iridium: number; r: number; up: number }> = {
  burrow: { name: 'Burrow', health: 700, wakes: 150, back: 2.5 * 3600, organics: 30, iridium: 10, r: 2.4, up: 1.1 },
  little: { name: 'Nest', health: 260, wakes: 110, back: 50 * 60, organics: 18, iridium: 0, r: 1.2, up: 0.9 },
  hive: { name: 'Heart of the hive', health: 1500, wakes: 190, back: 4 * 3600, organics: 110, iridium: 12, r: 3.6, up: 4.5 },
  pod: { name: 'Hive nest', health: 320, wakes: 190, back: 4 * 3600, organics: 18, iridium: 0, r: 1.5, up: 1.1 },
};
/** Places chosen on open, level ground, away from ore, fields, mines and everything else there is to find. Saves store the ids, so add new ones at the end. big: a breaker lives there. of: the hive a pod belongs to. boss: who lives in a hive. */
export type Nest = Point & { id: number; kind: NestKind; name: string; tier: Tier; big?: true; of?: number; boss?: 'matriarch' | 'colossus' };
const burrow = (id: number, x: number, z: number, name: string, big?: true): Nest => ({ id, kind: 'burrow', x, z, name, tier: 1, ...(big && { big }) });
const hive = (id: number, x: number, z: number, name: string, boss: 'matriarch' | 'colossus'): Nest[] => [{ id, kind: 'hive', x, z, name, tier: 2, boss }, ...[0, 1, 2].map((i): Nest => ({ id: id + 1 + i, kind: 'pod', x: x + round(sin(i * 2.1 + id) * 25), z: z + round(cos(i * 2.1 + id) * 25), name: 'Hive nest', tier: 2, of: id }))];
export const nests: Nest[] = [
  burrow(1, -354, -324, 'Burrow behind the wreck'), burrow(2, 598, -168, 'Eastern burrow'), burrow(3, 148, -608, 'Northern burrow'),
  burrow(4, 472, 440, 'Southern burrow'), burrow(5, 926, -592, 'Great burrow', true), burrow(6, -806, 754, 'Deep burrow', true),
  ...([[99, 224], [-140, -271], [174, -171], [282, 95], [-372, 177], [213, -380], [-537, -160], [-130, -640], [442, -620], [690, -366]] as const).map(([x, z], i): Nest => ({ id: 7 + i, kind: 'little', x, z, name: 'Nest', tier: i < 6 ? 1 : 2 })),
  ...hive(17, -232, -804, 'Northern hive', 'matriarch'), ...hive(21, 845, 719, 'Southern hive', 'matriarch'), ...hive(25, -955, -569, 'Hive of the Colossus', 'colossus'),
];

/** One of them. home: the burrow it belongs to, or 0 in an attack. goal: what it goes for. */
export type Alien = Mark & {
  what: AlienKind; tier: Tier; home: number; heading: number; speed: number; gone: number; // gone: metres walked, for its legs
  goal: Goal | null; think: number; cool: number; hit: number; // hit: seconds since its last blow
  way: Point[]; wayLeft: number; angry: number; spot: Point | null; pause: number; stuck: number; fleeing?: true; was: number; births?: number;
  look: number; last: Point; tries: number; dodge: number; side: number; // whether it gets on, and how it goes round what is in its way
};
type Goal = { who: Person } | { me: true } | { thing: Thing };
/** Acid in the air. t of whole seconds. */
export type Spit = { from: Point & { up: number }; to: Point & { up: number }; t: number; whole: number; what: AlienKind; tier: Tier };
/** What goes on now and is not saved. quiet: seconds until the place may speak of them again. */
export type WildNow = { all: Alien[]; spits: Spit[]; nests: Map<number, Mark>; brood: number; enter: number; told: Set<string>; look: number };
export const newWild = (): WildNow => ({ all: [], spits: [], nests: new Map(), brood: 0, enter: 0, told: new Set(), look: 0 });

const wildOf = (g: Game): Wild => g.s.wild ??= { killed: 0, raids: 0, cleared: {} };
export const nestCleared = (g: Game, id: number): boolean => { const at = g.s.wild?.cleared[id]; return at !== undefined && g.s.played - at < NESTS[nestById(id)!.kind].back * (finished(g.s, 'burrows') ? 2 : 1); };
export const nestById = (id: number) => nests.find(n => n.id === id) ?? null;
export function nearestNest(g: Game, from: Point, kind: NestKind = 'burrow'): Nest | null {
  return nests.filter(n => n.kind === kind && !nestCleared(g, n.id)).sort((a, b) => distance(a, from) - distance(b, from))[0] ?? null;
}
/** How many different ones of a kind were ever destroyed. */
export const everCleared = (g: Game, kind: NestKind): number => Object.keys(g.s.wild?.cleared ?? {}).filter(id => nestById(+id)?.kind === kind).length;
/** Pods that still feed the heart of a hive. */
export const podsLeft = (g: Game, id: number): number => nests.filter(n => n.of === id && !nestCleared(g, n.id)).length;
const bossAway = (g: Game, n: Nest): boolean => { const at = g.s.wild?.bosses?.[n.id]; return at !== undefined && g.s.played - at < NESTS.hive.back; };
/** The boss that is close, for the map and the marker. */
export const bossNear = (g: Game): Alien | null => g.wild.all.find(a => ALIENS[a.what].boss) ?? null;
/** The attack that is on, or null. left: how many of them there still are, on the map and on their way. */
export const raid = (g: Game): { left: number; size: number; from: Point } | null => {
  const r = g.s.wild?.raid;
  return r && eventNow(g)?.kind === 'attack' ? { left: r.waiting.length + g.wild.all.filter(a => !a.home).length, size: r.size, from: { x: r.x, z: r.z } } : null;
};

/* ---------- Coming and going ---------- */

function bring(g: Game, what: AlienKind, tier: Tier, p: Point, home: number): Alien {
  const k = statsOf({ what, tier }), a: Alien = { id: ++g.arms.marked, kind: 'alien', ...(k.boss && { armour: 'plate' as const }), what, tier, x: p.x, z: p.z, up: k.up, r: k.r, health: k.health, whole: k.health, home, heading: random() * 2 * PI, speed: 0, gone: random() * 9, goal: null, think: random() * 0.5, cool: 1, hit: 99, way: [], wayLeft: 0, angry: 0, spot: null, pause: random() * 3, stuck: 0, tries: 0, dodge: 0, side: 1, look: 1.2, last: { x: p.x, z: p.z }, was: k.health };
  g.wild.all.push(a);
  g.marks.push(a);
  return a;
}
function drop(g: Game, gone: (a: Alien) => boolean): void {
  const out = new Set<Mark>(g.wild.all.filter(gone));
  if (!out.size) return;
  g.wild.all = g.wild.all.filter(a => !out.has(a));
  g.marks = g.marks.filter(m => !out.has(m));
}
const call = (g: Game, name: AlienCall, a: Point & { what?: AlienKind; tier?: Tier; id?: number }) => g.events.push({ type: 'alien', name, what: a.what ?? 'skitter', tier: a.tier ?? 1, x: a.x, z: a.z, id: a.id });
export type AlienCall = 'notice' | 'bite' | 'spit' | 'splash' | 'die' | 'burst' | 'roar';

/* ---------- Burrows ---------- */

/** Who lives there. */
function family(g: Game, n: Nest): [AlienKind, Tier][] {
  const up = (k: number): Tier => min(3, n.tier + k + ((g.s.wild?.raids ?? 0) >= WILD.grows ? 1 : 0)) as Tier, t = up(0);
  if (n.kind === 'little') return [['skitter', t], ['skitter', t], ...(n.tier > 1 ? [['spitter', 1] as [AlienKind, Tier]] : [])];
  if (n.kind === 'pod') return [['skitter', t], ['skitter', t]];
  if (n.kind === 'hive') return [['skitter', up(1)], ['skitter', up(1)], ['spitter', t], ['breaker', t], ...(bossAway(g, n) ? [] : [[n.boss!, 1] as [AlienKind, Tier]])];
  return [...Array.from({ length: n.big ? 4 : 3 }, (): [AlienKind, Tier] => ['skitter', t]), ['spitter', t], ...(n.big ? [['breaker', t] as [AlienKind, Tier]] : [])];
}
/** Remains, to be collected. */
function leave(g: Game, p: Point, organics: number, iridium: number): void {
  const all = wildOf(g).loot ??= [];
  all.push({ x: round(p.x * 10) / 10, z: round(p.z * 10) / 10, organics, iridium });
  if (all.length > WILD.heaps) all.shift();
}
export type Loot = NonNullable<Wild['loot']>[number];
export const lootNear = (g: Game, p: Point, reach: number): Loot | null => (g.s.wild?.loot ?? []).filter(o => distance(o, p) < reach).sort((a, b) => distance(a, p) - distance(b, p))[0] ?? null;
/** Take as much as there is room for. Returns why not, or ''. What does not fit stays there. */
export function takeLoot(g: Game, o: Loot): string {
  const s = wildOf(g), to = bag(g);
  if (bagFull(g)) return g.s.inRover ? 'The rover is full' : 'Your backpack is full';
  for (const k of ['iridium', 'organics'] as const) { const n = min(bagSize(g) - total(to), o[k]); o[k] -= n; to[k] += n; if (k === 'organics') s.harvest = (s.harvest ?? 0) + n; }
  if (o.organics + o.iridium < 1) s.loot = s.loot!.filter(q => q !== o);
  g.events.push({ type: 'sound', name: 'unload' }, { type: 'save' });
  return '';
}
/** The creatures of a nest are only there while somebody is near it. */
function runNests(g: Game, d: number): void {
  const w = g.wild, p = me(g), far = isBelow(p);
  for (const n of nests) {
    const m = w.nests.get(n.id), m2 = far ? Infinity : distance(n, p), k = NESTS[n.kind];
    if (!m) {
      if (m2 > k.wakes || nestCleared(g, n.id)) continue;
      const big = n.big ? 1.35 : 1, mark: Mark = { id: ++g.arms.marked, kind: 'nest', x: n.x, z: n.z, up: k.up * big, r: k.r * big, health: k.health, whole: k.health };
      w.nests.set(n.id, mark);
      g.marks.push(mark);
      const all = family(g, n), out = { burrow: 11, little: 6, pod: 7, hive: 13 }[n.kind];
      all.forEach(([what, tier], i) => { const a = i / all.length * 2 * PI + random() * 0.6, r = ALIENS[what].boss ? 17 : out; bring(g, what, tier, { x: n.x + sin(a) * r, z: n.z + cos(a) * r }, n.id); });
      if (!w.told.has('nest')) { w.told.add('nest'); if (!wildOf(g).met) g.events.push({ type: 'radio', text: RADIO.burrow }); }
      if (n.boss && !bossAway(g, n) && !w.told.has(n.boss)) { w.told.add(n.boss); g.events.push({ type: 'radio', text: RADIO.boss[n.boss](!!g.s.upgrades.cannon) }); }
      continue;
    }
    if (!g.marks.includes(m)) { // shot to pieces
      w.nests.delete(n.id);
      const s = wildOf(g), rich = s.cleared[n.id] === undefined ? k.iridium : floor(k.iridium / 2), food = round(k.organics * (n.big ? 2 : 1) * (finished(g.s, 'harvest') ? 1.5 : 1));
      s.cleared[n.id] = round(g.s.played);
      call(g, 'burst', n);
      leave(g, n, food, rich);
      g.events.push(n.kind === 'hive' ? { type: 'radio', text: RADIO.hive(food, rich) } : n.kind === 'burrow' ? { type: 'radio', text: RADIO.cleared(food, rich) } : { type: 'toast', text: `${k.name} destroyed. ${food} organics to collect.`, time: 4 });
      g.events.push({ type: 'sound', name: 'online' }, { type: 'save' });
      for (const a of w.all) if (a.home === n.id || a.home === n.of) a.angry = 30;
      continue;
    }
    if (n.kind === 'hive') { // its heart is out of reach while a pod around it lives
      if (podsLeft(g, n.id)) m.armour = 'brood';
      else if (m.armour) { delete m.armour; g.events.push({ type: 'radio', text: RADIO.heart }); }
    }
    if (m2 > k.wakes + 80) { w.nests.delete(n.id); g.marks = g.marks.filter(o => o !== m); drop(g, a => a.home === n.id); continue; }
    if (m.health < m.whole && (w.brood -= d) <= 0) {
      w.brood = WILD.brood;
      if (w.all.filter(a => a.home === n.id).length < WILD.most) { const a = random() * 2 * PI, one = bring(g, 'skitter', family(g, n)[0][1], { x: n.x + sin(a) * 3.4, z: n.z + cos(a) * 3.4 }, n.id); one.angry = 20; one.heading = a; }
    }
  }
  // Those whose nest is gone wander off.
  drop(g, a => a.home > 0 && !w.nests.has(a.home) && distance(a, p) > WILD.roams);
}

/* ---------- Attacks on the base ---------- */

/** The middle of what there is to attack. */
function heart(g: Game): Point {
  const all = g.s.buildings.filter(b => b.built >= 1 && distance(b, { x: 0, z: 0 }) < 260);
  return { x: all.reduce((n, b) => n + b.x, 0) / (all.length + 2), z: all.reduce((n, b) => n + b.z, 0) / (all.length + 2) };
}
/** Only once the base has people and can make weapons, and as long as there is a burrow left for them to come from. */
export function raidMayCome(g: Game): boolean {
  return g.s.crew > 0 && !isBelow(g.s) && g.s.buildings.some(b => b.kind === 'armory' && b.built >= 1) && !!nearestNest(g, { x: 0, z: 0 });
}
/** How strong the next one is, in the cost of its creatures. Grows with every attack beaten off and with the size of the base. */
export const raidStrength = (g: Game): number => min(75, 5 + 2.5 * (g.s.wild?.raids ?? 0) + floor(g.s.buildings.length / 9));
/** Older ones come along as the attacks go on: from the third the second tier, from the seventh the third. */
function raidTier(raids: number): Tier {
  const x = random();
  return x < clamp((raids - 5) * 0.12, 0, 0.5) ? 3 : x < clamp((raids - 1) * 0.2, 0, 0.9) ? 2 : 1;
}
/** Only for somebody who could stop it. */
const bossComes = (g: Game): boolean => { const n = (g.s.wild?.raids ?? 0) - WILD.boss.from; return !!g.s.upgrades.cannon && n >= 0 && n % WILD.boss.every === 0; };
/** In a save one is its kind and, from the second, its tier: 'skitter2'. */
const nameIt = (what: AlienKind, tier: Tier): string => what + (tier > 1 ? tier : '');
const readIt = (s: string): { what: AlienKind; tier: Tier } => { const t = +s.at(-1)!; return t ? { what: s.slice(0, -1) as AlienKind, tier: t as Tier } : { what: s as AlienKind, tier: 1 }; };
export function raidComes(g: Game): void {
  const mid = heart(g), n = nearestNest(g, mid) ?? nests[0], to = near(mid, n), a = atan2(to.x - mid.x, to.z - mid.z) + (random() - 0.5) * 0.9, s = wildOf(g), boss = bossComes(g);
  let left = raidStrength(g);
  if (finished(g.s, 'hold')) g.s.big!.now!.start += WILD.sooner; // Control sees them coming
  const waiting: { what: AlienKind; tier: Tier }[] = [];
  for (const what of ['breaker', 'spitter', 'skitter'] as const) {
    if (ALIENS[what].shy > s.raids) continue;
    let share = what === 'skitter' ? left : left * 0.42 + random() * ALIENS[what].cost * 0.5;
    while (true) { const tier = raidTier(s.raids), one = ([3, 2, 1] as Tier[]).filter(u => u <= tier).map(t => ({ what, tier: t })).find(o => statsOf(o).cost <= min(share, left)); if (!one) break; waiting.push(one); share -= statsOf(one).cost; left -= statsOf(one).cost; }
  }
  waiting.sort((p, q) => (p.what === 'skitter' ? 0 : 1) - (q.what === 'skitter' ? 0 : 1) + (random() - 0.5) * 1.2);
  if (boss) waiting.push({ what: 'colossus', tier: 1 });
  s.raid = { x: round(mid.x + sin(a) * WILD.from), z: round(mid.z + cos(a) * WILD.from), waiting: waiting.map(o => nameIt(o.what, o.tier)), size: waiting.length, t: 0 };
  g.events.push({ type: 'radio', text: (boss ? RADIO.raidBoss : RADIO.raid)(wayFrom(mid, s.raid), finished(g.s, 'hold')) }, { type: 'sound', name: 'warning' });
}
export function raidHits(g: Game): void {
  g.wild.enter = 0;
  const r = g.s.wild?.raid;
  if (r) call(g, 'roar', r);
}
export function raidGoes(g: Game): void {
  const s = wildOf(g), r = s.raid;
  if (!r) return;
  delete s.raid;
  s.raids++;
  drop(g, a => !a.home);
  g.events.push({ type: 'radio', text: RADIO.raidOver(g.s.buildings.filter(broken).length + wallsOf(g.s).filter(broken).length) }, { type: 'save' });
}
export function raidWords(g: Game, e: EventNow): Warning {
  const r = g.s.wild?.raid, way = r ? wayFrom(heart(g), r) : '', left = raid(g)?.left ?? 0;
  return e.stage === 'warn' ? { title: 'Alien attack', text: `They come from the ${way}. Crew to their posts, and sound the alarm in the ship`, grave: true } : { title: 'Under attack', text: `${left} of ${r?.size ?? left} left`, grave: true };
}
const WAYS = ['south', 'southeast', 'east', 'northeast', 'north', 'northwest', 'west', 'southwest'];
/** Which way a place lies. North is towards smaller z. */
export const wayFrom = (from: Point, to: Point): string => { const o = near(from, to); return WAYS[(round(atan2(o.x - from.x, o.z - from.z) / (PI / 4)) + 8) % 8]; };

function runRaid(g: Game, d: number): void {
  const e = eventNow(g), s = g.s.wild, r = s?.raid;
  if (e?.kind !== 'attack') { if (r) raidGoes(g); else if (g.wild.all.some(a => !a.home)) drop(g, a => !a.home); return; }
  if (!r) return endEvent(g); // nothing to fight: from a save that was changed
  if (e.stage !== 'on') return;
  r.t += d;
  const out = g.wild.all.filter(a => !a.home);
  if (!r.waiting.length && !out.length) return endEvent(g);
  if ((r.broke ?? 0) >= min(WILD.enoughTop, WILD.enough + s.raids)) { r.waiting = []; for (const a of out) a.fleeing = true; }
  if ((r.t > WILD.tires || (!r.waiting.length && out.length <= r.size * WILD.flees && r.size > 6)) && !out.some(a => (a.what === 'breaker' || ALIENS[a.what].boss) && a.health > a.whole / 2 && r.t < WILD.tires * 1.5)) { r.waiting = []; for (const a of out) a.fleeing = true; }
  if (out.some(a => a.fleeing)) drop(g, a => !!a.fleeing && distance(a, heart(g)) > WILD.from * 0.9);
  if ((g.wild.enter -= d) > 0 || !r.waiting.length || out.length >= WILD.atOnce) return;
  g.wild.enter = 0.7;
  const a = random() * 2 * PI, next = readIt(r.waiting.shift()!), one = bring(g, next.what, next.tier, { x: r.x + sin(a) * 9, z: r.z + cos(a) * 9 }, 0);
  one.heading = atan2(-r.x, -r.z);
}
/** For saving: the ones that are on the map go back in the line. */
export function packRaid(g: Game): Wild | undefined {
  const s = g.s.wild, r = s?.raid;
  return r ? { ...s, raid: { ...r, waiting: [...g.wild.all.filter(a => !a.home && !a.fleeing).map(a => nameIt(a.what, a.tier)), ...r.waiting] } } : s;
}

/* ---------- Whom they go for ---------- */

const placeOf = (g: Game, o: Goal): Point => 'me' in o ? me(g) : 'who' in o ? o.who : isWall(o.thing) ? wallMiddle(o.thing) : o.thing;
/** From how close a blow reaches it. */
const sizeOf = (g: Game, o: Goal): number => 'me' in o ? g.s.inRover ? vehicleOf(g.s.rover!).r : 0.4 : 'who' in o ? 0.4 : isWall(o.thing) ? 0.5 : isBuilding(o.thing) ? radiusOf(o.thing) - 0.5 : vehicleOf(o.thing).r;
/** The commander can be reached: not in the ship, in a building that stands, or down in a mine. */
const open = (g: Game): boolean => { const b = inside(g); return !g.cutscene && !isBelow(me(g)) && !isAboard(g) && !(b && !broken(b)); };
/** So can one of the crew. Behind a door they are safe until the building is broken. */
export const exposed = (g: Game, p: Person): boolean => { const t = doingOf(g, p)?.task; return outdoors(g, p) || (!!t?.inside && broken(t.inside)); };
const good = (g: Game, o: Goal): boolean => 'me' in o ? open(g) : 'who' in o ? crewOf(g).includes(o.who) && exposed(g, o.who) : !broken(o.thing) && (isBuilding(o.thing) ? g.s.buildings.includes(o.thing) : isWall(o.thing) ? isSolid(o.thing) : rovers(g.s).includes(o.thing));

/** In an attack: whoever is close, or else the nearest thing that stands. Breakers want what shoots at them, and what is large. */
function pickRaid(g: Game, a: Alien): Goal | null {
  let best: Goal | null = null, least = Infinity;
  const weigh = (o: Goal, far: number) => { if (far < least) { least = far; best = o; } };
  const eager = a.what === 'breaker' ? 1.6 : 0.6;
  if (open(g)) weigh({ me: true }, distance(a, me(g)) * eager + 4);
  for (const p of crewOf(g)) if (exposed(g, p)) weigh({ who: p }, distance(a, p) * eager + 4);
  for (const b of g.s.buildings) if (b.built >= 1 && b.kind !== 'pad' && b.kind !== 'lamp' && !broken(b)) weigh({ thing: b }, (distance(a, b) - radiusOf(b)) * (b.kind === 'turret' ? 0.55 : 1) + 12);
  for (const r of rovers(g.s)) if (!broken(r) && !(g.s.inRover && r === g.s.rover)) weigh({ thing: r }, distance(a, r) + 16);
  return best;
}
/** At home: somebody who comes too close. */
function pickHome(g: Game, a: Alien): Goal | null {
  const n = nestById(a.home)!, sight = (g.s.inRover ? WILD.rover : WILD.hears) * (1 - 0.6 * dustAt(g.s)) * (a.angry > 0 ? 3 : 1);
  let best: Goal | null = null, least = Infinity;
  if (open(g) && distance(me(g), n) < WILD.roams) { const m = distance(a, me(g)); if (m < sight) { least = m; best = { me: true }; } }
  for (const p of crewOf(g)) { const m = distance(a, p); if (m < min(sight, least) && distance(p, n) < WILD.roams && exposed(g, p)) { least = m; best = { who: p }; } }
  return best;
}

/** The wall that stands between two places and is closest to the first. */
function wallBetween(g: Game, a: Point, b: Point): Wall | null {
  let first: Wall | null = null, t = 1;
  for (const w of wallsOf(g.s)) { if (!isSolid(w) || openness(g, w) > 0.6) continue; const hit = crossing(a, b, w.a, w.b); if (hit && hit.t < t) { t = hit.t; first = w; } }
  return first;
}

/** A blow lands, from claws or from acid. */
function hitGoal(g: Game, o: Goal, a: { what: AlienKind; tier: Tier }, share = 1): void {
  const k = statsOf(a);
  if ('me' in o) {
    if (g.s.inRover) wreck(g, g.s.rover!, k.blow * share * (finished(g.s, 'hill') ? 0.5 : 1));
    if (!sealed(g)) { hurt(g, k.bite * share, 'wound'); g.events.push({ type: 'hurt', share: k.bite * share }); }
  } else if ('who' in o) harmCrew(g, o.who, k.bite * share * 1.15, 'wound');
  else {
    const stood = !broken(o.thing), r = g.s.wild?.raid;
    wreck(g, o.thing, k.blow * share);
    if (r && stood && broken(o.thing) && !isWall(o.thing)) r.broke = (r.broke ?? 0) + 1;
  }
}

/* ---------- One step ---------- */

const solids = new WeakMap<Alien, { at: number; all: (Point & { r: number })[] }>();
function around(g: Game, a: Alien): (Point & { r: number })[] {
  let o = solids.get(a);
  if (o && g.s.played - o.at < 0.5) return o.all;
  const w = min(2, statsOf(a).wide), all: (Point & { r: number })[] = [...g.ship.circles];
  for (const b of g.s.buildings) if (b.kind !== 'pad' && b.kind !== 'lamp' && distance(a, b) < 30) all.push({ x: b.x, z: b.z, r: radiusOf(b) - 0.4 });
  for (const r of rovers(g.s)) if (distance(a, r) < 20) all.push({ x: r.x, z: r.z, r: vehicleOf(r).r });
  for (const c of cragsLeft(g.s.buildings, g.s.roads)) if (distance(a, c) < c.reach + 14) all.push(...c.walls);
  for (const l of lava) if (distance(a, l) < 20) all.push(l);
  const n = nestById(a.home);
  if (n) all.push({ x: n.x, z: n.z, r: { burrow: 3.2, little: 1.6, pod: 1.6, hive: 5.4 }[n.kind] });
  solids.set(a, o = { at: g.s.played + random() * 0.2, all: all.map(c => ({ x: c.x, z: c.z, r: c.r + w })) });
  return o.all;
}

const settle = (a: Alien) => { a.look = 1.2; a.last.x = a.x; a.last.z = a.z; };
function go(g: Game, a: Alien, to: Point, pace: number, d: number, stop = 0): void {
  const goal = near(a, to), far = hypot(goal.x - a.x, goal.z - a.z) || 0.01;
  let x = (goal.x - a.x) / far, z = (goal.z - a.z) / far;
  // No nearer after a while, as in the corner between two landing legs: to one side first, and at last straight through.
  a.dodge = max(0, a.dodge - d);
  if ((a.look -= d) <= 0) {
    if (distance(a, a.last) < pace * 0.3) { a.tries++; a.dodge = 0.9 + random() * 0.8; a.side = random() < 0.5 ? -1 : 1; } else a.tries = max(0, a.tries - 0.2);
    settle(a);
  }
  const through = a.tries > 3;
  if (through && !a.dodge) a.tries = 0;
  const block = through ? [] : around(g, a);
  if (a.dodge && !through) [x, z] = [z * a.side - x * 0.3, -x * a.side - z * 0.3];
  for (const c of block) {
    const q = near(a, c), dx = a.x - q.x, dz = a.z - q.z, m = hypot(dx, dz) || 0.01, gap = m - c.r;
    if (gap > 2.4 || x * dx + z * dz > 0 || distance(c, to) < c.r + 0.5) continue; // never mind what stands right where it wants to go
    const side = x * -dz + z * dx > 0 ? 1 : -1, k = 1 - max(0, gap) / 2.4;
    x += (-dz / m * side * 1.7 + dx / m * 0.5) * k; z += (dx / m * side * 1.7 + dz / m * 0.5) * k;
  }
  for (const o of g.wild.all) { // room for one another
    if (o === a) continue;
    const dx = a.x - o.x, dz = a.z - o.z, room = statsOf(a).wide + statsOf(o).wide + 0.5, m = hypot(dx, dz) || 0.01;
    if (m < room) { x += dx / m * (1 - m / room) * 1.5; z += dz / m * (1 - m / room) * 1.5; }
  }
  const want = atan2(x, z), off = angleBetween(a.heading, want), nimble = ALIENS[a.what].boss ? 1.3 : a.what === 'breaker' ? 2.2 : 7;
  a.heading += clamp(off, -nimble * d, nimble * d);
  const target = far < stop ? 0 : pace * clamp(cos(off), 0.15, 1), uphill = groundAt(a.x + sin(a.heading), a.z + cos(a.heading)) - groundAt(a.x, a.z);
  a.speed += (target * clamp(1 - uphill * 0.35, 0.4, 1.1) - a.speed) * min(1, d * 6);
  a.x += sin(a.heading) * a.speed * d; a.z += cos(a.heading) * a.speed * d;
  a.gone += a.speed * d;
  for (const c of block) { const q = near(a, c), m = hypot(a.x - q.x, a.z - q.z) || 0.01; if (m < c.r) { a.x = q.x + (a.x - q.x) / m * c.r; a.z = q.z + (a.z - q.z) / m * c.r; } }
  for (const w of wallsOf(g.s)) {
    if (!isSolid(w) || openness(g, w) > 0.6 || abs(w.a.x - a.x) > 30 || abs(w.a.z - a.z) > 30) continue;
    const at = onWall(w, a), r = min(2, statsOf(a).wide) + 0.3;
    if (at.far < r && at.far > 1e-4) { a.x = at.x + (a.x - at.x) / at.far * r; a.z = at.z + (a.z - at.z) / at.far * r; }
  }
}
const face = (a: Alien, to: Point, d: number) => { const at = near(a, to); a.heading = turn(a.heading, atan2(at.x - a.x, at.z - a.z), min(1, d * 7)); a.speed *= max(0, 1 - d * 8); settle(a); };

function runOne(g: Game, a: Alien, d: number): void {
  const k = statsOf(a);
  a.cool -= d; a.hit += d;
  if (a.health < a.was) { a.was = a.health; a.angry = 12; } // it was shot at
  a.angry = max(0, a.angry - d);
  if (a.fleeing) { const m = heart(g), at = near(m, a), far = distance(m, a) || 1; return go(g, a, { x: m.x + (at.x - m.x) / far * 400, z: m.z + (at.z - m.z) / far * 400 }, k.pace * 1.15, d); }
  if ((a.think -= d) <= 0 || (a.goal && !good(g, a.goal))) {
    a.think = 0.5 + random() * 0.4;
    const had = a.goal;
    a.goal = a.home ? pickHome(g, a) : pickRaid(g, a);
    if (a.goal && !had && a.home) {
      call(g, 'notice', a);
      const s = wildOf(g);
      if (!s.met) { s.met = true; g.events.push({ type: 'radio', text: RADIO.met }); }
      for (const o of g.wild.all) if (o.home === a.home && distance(o, a) < 24) o.angry = max(o.angry, 5);
    }
  }
  const o = a.goal;
  if (!o) { // wandering around the burrow, or waiting for something to do
    if ((a.pause -= d) > 0) { a.speed *= max(0, 1 - d * 5); settle(a); return; }
    const n = nestById(a.home) ?? { x: 0, z: 0 };
    if (!a.spot || distance(a, a.spot) < 1.5) { const t = random() * 2 * PI, r = 7 + random() * 15; a.spot = { x: n.x + sin(t) * r, z: n.z + cos(t) * r }; a.pause = random() * 5; }
    return go(g, a, a.spot, k.pace * 0.28, d);
  }
  const at = placeOf(g, o), far = distance(a, at) - sizeOf(g, o);
  if (a.what === 'matriarch' && (a.births = (a.births ?? 4) - d) <= 0) { // she sets down another of her brood
    a.births = WILD.births;
    if (g.wild.all.filter(q => q.home === a.home && q.what === 'skitter').length < WILD.litter) { const one = bring(g, 'skitter', 2, { x: a.x - sin(a.heading) * 5.5, z: a.z - cos(a.heading) * 5.5 }, a.home); one.angry = 20; one.heading = a.heading + PI; call(g, 'splash', { ...one, what: 'matriarch' }); }
  }
  if (k.range && far < k.range && !(k.boss && far < k.reach)) { // from a distance, when nothing stands between
    const from = { x: a.x, z: a.z, up: groundAt(a.x, a.z) + 2 }, aim = near(a, at), to = { x: aim.x, z: aim.z, up: groundAt(at.x, at.z) + ('thing' in o ? 1.5 : 1) }, w = wayTo(from, to);
    const sees = a.cool > 0.4 || clearWay(g, from, w, w.far) >= w.far - sizeOf(g, o) - 1.2;
    if (sees) {
      if (far < 9 && !k.boss && !('thing' in o)) go(g, a, { x: a.x * 2 - aim.x, z: a.z * 2 - aim.z }, k.pace * 0.7, d); else face(a, at, d);
      if (a.cool > 0) return;
      a.cool = k.every * (0.85 + random() * 0.4); a.hit = 0;
      // Somebody who keeps moving is hard to hit.
      const wide = k.boss ? 9 : 'thing' in o ? 1 : 0.7;
      for (let i = 0; i < (k.boss ? 5 : 1); i++) g.wild.spits.push({ from: { ...from, up: from.up + (k.boss ? 3.4 : 0) }, to: { x: to.x + (random() - 0.5) * wide, z: to.z + (random() - 0.5) * wide, up: to.up - 0.8 }, t: -i * 0.12, whole: max(0.35, w.far / WILD.spit), what: a.what, tier: a.tier });
      call(g, 'spit', a);
      return;
    }
  }
  // A wall in the way: round it or through a gap if that is not much further, or else through the wall itself.
  let next = at, blow: Goal = o, close = far;
  const wall = g.s.walls && !('thing' in o && isWall(o.thing)) ? wallBetween(g, a, near(a, at)) : null;
  if (wall) {
    if ((a.wayLeft -= d) <= 0) { a.wayLeft = 2 + random(); const way = routeTo(g.s, a, at); let long = 0, last: Point = a; for (const p of way ?? []) { long += distance(last, p); last = p; } a.way = way && long < distance(a, at) * 1.5 + 12 ? way : []; }
    while (a.way.length > 1 && distance(a, a.way[0]) < 1.6) a.way.shift();
    next = a.way[0] ?? at;
    const here = wallBetween(g, a, near(a, next)) ?? wall, on = onWall(here, a);
    if (on.far < k.reach + k.wide) { blow = { thing: here }; close = on.far - k.wide; next = on; }
  }
  if (close > k.reach) { a.stuck = a.speed < 0.3 ? a.stuck + d : 0; if (a.stuck > 4) { a.stuck = 0; a.goal = null; a.think = 0.3; } return go(g, a, next, k.pace, d); }
  face(a, next, d);
  if (a.cool > 0) return;
  a.cool = k.every * (0.9 + random() * 0.25); a.hit = 0;
  call(g, 'bite', a);
  hitGoal(g, blow, a);
}

function runSpits(g: Game, d: number): void {
  g.wild.spits = g.wild.spits.filter(o => {
    if ((o.t += d) < o.whole) return true;
    const wide = WILD.splash, a = { what: o.what === 'matriarch' ? 'spitter' as const : o.what, tier: o.what === 'matriarch' ? 2 as const : o.tier }, p = o.to;
    g.events.push({ type: 'alien', name: 'splash', what: 'spitter', tier: a.tier, x: p.x, z: p.z });
    if (open(g) && distance(me(g), p) < wide + (g.s.inRover ? 1.6 : 0)) hitGoal(g, { me: true }, a);
    for (const c of [...crewOf(g)]) if (exposed(g, c) && distance(c, p) < wide) hitGoal(g, { who: c }, a);
    const thing: Building | RoverState | undefined = g.s.buildings.find(b => b.built >= 1 && distance(b, p) < radiusOf(b) + 0.8) ?? rovers(g.s).find(r => !(g.s.inRover && r === g.s.rover) && distance(r, p) < 2.6);
    if (thing) hitGoal(g, { thing }, a); else { const w = wallsOf(g.s).find(w => isSolid(w) && onWall(w, p).far < 1); if (w) hitGoal(g, { thing: w }, a); }
    return false;
  });
}

/** Under the wheels. Only the small ones. */
function runOver(g: Game): void {
  if (!g.s.inRover || g.speed < WILD.ram) return;
  const r = g.s.rover!;
  for (const a of g.wild.all) if (a.what === 'skitter' && distance(a, r) < vehicleOf(r).r + 0.9) { wreck(g, r, WILD.hurts); shoot(g, a, g.speed * WILD.hit); }
}

/** Guards on foot shoot once the base has an armory to arm them. */
function runGuards(g: Game, d: number): void {
  if (!g.wild.all.length || !g.s.buildings.some(b => b.kind === 'armory' && b.built >= 1)) return;
  for (const p of crewOf(g)) {
    if (!guardsPost(g, p)) continue;
    const m = doingOf(g, p)!, G = WILD.guard;
    if ((m.shot = (m.shot ?? random()) - d) > 0) continue;
    const from = { x: p.x, z: p.z, up: groundAt(p.x, p.z) + 1.35 }, mark = g.wild.all.filter(a => !a.armour && distance(a, p) < G.range).sort((a, b) => distance(a, p) - distance(b, p)).find(a => { const at = near(p, a), w = wayTo(from, { ...at, up: groundAt(a.x, a.z) + a.up }); return clearWay(g, from, w, w.far) >= w.far - a.r; });
    m.aims = mark?.id;
    m.shot = mark ? G.every : 0.4;
    if (!mark) continue;
    g.events.push({ type: 'crewShot', who: p.who, to: { x: mark.x, z: mark.z, up: groundAt(mark.x, mark.z) + mark.up } });
    shoot(g, mark, G.hit);
  }
}

/** One small step of play. None of this goes on while the game is closed or a menu is open. */
export function runWild(g: Game, d: number): void {
  const w = g.wild;
  runNests(g, d);
  runRaid(g, d);
  if (!w.all.length && !w.spits.length) return;
  runOver(g);
  runGuards(g, d);
  // A shot is heard by everybody around.
  if (g.arms.hot < d * 1.5) for (const a of w.all) if (a.home && distance(a, me(g)) < WILD.shot) a.angry = max(a.angry, 8);
  for (const a of [...w.all]) {
    if (g.marks.includes(a)) { runOne(g, a, d); continue; }
    wildOf(g).killed++;
    const r = g.s.wild?.raid;
    if (r && !a.home) r.killed = (r.killed ?? 0) + 1;
    call(g, 'die', a);
    if (!ALIENS[a.what].boss) continue;
    const s = wildOf(g), [food, rich] = WILD.boss.leaves[a.what], first = !s.felled?.[a.what as 'matriarch'];
    (s.felled ??= {})[a.what as 'matriarch'] = (s.felled[a.what as 'matriarch'] ?? 0) + 1;
    if (a.home) (s.bosses ??= {})[a.home] = round(g.s.played);
    leave(g, a, food, first ? rich : floor(rich / 2));
    g.events.push({ type: 'radio', text: RADIO.felled[a.what as 'matriarch'] }, { type: 'sound', name: 'online' }, { type: 'save' });
  }
  w.all = w.all.filter(a => g.marks.includes(a));
  runSpits(g, d);
}

/** Something that wants to hurt them is this close to one of the crew. For running away. */
export const danger = (g: Game, p: Point, reach: number): boolean => g.wild.all.some(a => distance(a, p) < reach && (!a.home || a.goal));

/** Start one by hand, for tests. */
export const sendRaid = (g: Game, warn = 160): boolean => beginEvent(g, 'attack', { warn });
