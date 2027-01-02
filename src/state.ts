// What a saved game contains, and how older saves are brought up to date.
import type { Scar } from './falling.ts';
import { isMachine, spotsFor } from './underground.ts';
import { MINES_MOVED, mouthSpots } from './mines.ts';
import { CELLS, depositSpots } from './planet.ts';
import type { Road } from './roads.ts';
import { isTown, replan } from './town.ts';
import { BLD, CORPS, DAY, ITEMS, MINERALS, PACE, RECIPES, TUNE, UPG, WEAPONS, type BuildingKind, type CorpId, type Cost, type DepositKind, type ItemKind, type RecipeId, type Stock, type UpgradeId, type WeaponId } from './data.ts';

import { gearFits, type GearState } from './gear.ts';
import { lootFits, type Loot } from './sites.ts';

export const SAVE_VERSION = 11;

export type MakeId = RecipeId | UpgradeId;
/** One thing a building is making or will make. left: seconds. paid: its materials are taken. again: start over when done. */
export type Job = { make: MakeId; left: number; paid: boolean; again: boolean };
/** What wear does, see wear.ts. harm: damage, 0 to 1, where 1 is broken. dust: how much sand lies on it, 0 to 1. mending: seconds left of a repair whose materials are paid. Missing: as new. */
export type Worn = { harm?: number; dust?: number; mending?: number };
/** built: 0 to 1. fed: materials given towards the next level, or, on a site where work has not begun, towards the building itself. tray: what lies beside its machines, to be used or taken away. improving: seconds until it is reached. charge: kWh stored, for battery banks. off: switched off by the player. chests: what is put away inside, by station. shipDown: a ship stands on this spaceport. */
export type Building = { id: number; kind: BuildingKind; x: number; z: number; angle: number; built: number; charge: number; jobs: Job[]; tray?: Stock; chests?: Record<string, Stock>; shipDown?: boolean; level?: 2 | 3; fed?: Stock; improving?: number; seam?: number; ore?: number; off?: true } & Worn;
/** A building that was never improved is level 1. */
export const levelOf = (b: { level?: number }): 1 | 2 | 3 => (b.level ?? 1) as 1 | 2 | 3;
/** Only marked out: it waits for materials to be carried in. */
export const isSite = (b: Building): boolean => b.built < 1 && !!b.fed;
/** How many of one item a site still waits for. */
export const siteNeeds = (b: Building, k: ItemKind): number => Math.max(0, (BLD[b.kind].cost[k] ?? 0) - (b.fed?.[k] ?? 0));
export const trayOf = (b: Building): Stock => b.tray ??= stock();
/** A cable between two buildings, by id. The ship is SHIP. */
export type Cable = { a: number; b: number };
export const SHIP = 0;
/** The fences and walls around the base, as a place to send the crew. */
export const OUTER = -1;
/** One straight piece of fence, wall or gate. level: 1, missing, is a fence, 2 a stone wall, 3 an armoured wall. fed: materials brought for it, or towards its next level. improving: seconds until that is reached. */
export type Wall = { id: number; a: { x: number; z: number }; b: { x: number; z: number }; built: number; level?: 2 | 3; gate?: true; fed?: Stock; improving?: number } & Worn;
export const STEP_IDS = ['sample', 'road', 'solar', 'link', 'oxygen', 'foundry', 'bars', 'habitat', 'workshop', 'cutter', 'battery', 'light', 'scanner', 'seam', 'rig', 'well', 'hydro', 'organics', 'meals', 'command', 'improve', 'depot', 'rover', 'arm', 'titan', 'spaceport', 'comms', 'call', 'crew', 'orders', 'signal', 'home'] as const;
export type StepId = typeof STEP_IDS[number];
/** The commander. health and dose, which is radiation: 0 to 1. over: seconds of harmful radiation so far. treat: seconds left in bed, of whole, in the building bed. */
export type Body = { health: number; dose: number; over: number; sick?: boolean; treat?: number; whole?: number; bed?: number };
/** What the commander has learned, see skills.ts. by: experience, by where it came from. paid: how many of each deed it was given for. has: skills by name. gift: points that did not come from levels. been: squares of ground walked on. */
export type Learned = { by: Record<string, number>; paid: Record<string, number>; has: string[]; gift: number; been: number[] };
export const newBody = (): Body => ({ health: 1, dose: 0, over: 0 });
/** The commander's weapons. primary: the one on the back. loaded: shots left in each magazine, missing: full. best: seconds, the fastest target practice. */
/** What the commander knows beyond the story of Foundation. at: the step each mission is at, by mission, or 'done'. follow: the one on the screen, missing: Foundation. seen, studied: places by name. lab: seconds left of an examination. */
export type Missions = { at: Record<string, string>; follow?: string; seen?: string[]; studied?: string[]; lab?: Record<string, number> };
/** Has this mission been finished? For whatever its reward changes. */
export const finished = (s: State, mission: string): boolean => s.missions?.at[mission] === 'done';
export type Arms = { primary?: WeaponId; loaded: Partial<Record<WeaponId, number>>; best?: number };
/** kind: missing for the heavy rover, see vehicles.ts. air: share left in its own tank, missing: full. */
export type RoverState = { x: number; z: number; heading: number; charge: number; cargo: Stock; kind?: 'light' | 'digger'; air?: number } & Worn;
/** What somebody was told to do. Places are building ids, SHIP, or OUTER for the walls. item in carry: only this, or anything the place can use. guard: hold a turret or searchlight, or walk along the walls. mend: goes round the base, repairs with what the ship holds, and brushes off sand. */
export type Order = { job: 'mine'; item: DepositKind; to: number } | { job: 'carry'; from: number; to: number; item?: ItemKind } | { job: 'work'; at: number } | { job: 'guard'; at: number } | { job: 'mend' };
/** One of the crew. who: which name, see PEOPLE. food, water and rest: 1 is plenty, 0 is none. load: what they carry. dose: radiation from a solar storm, where 1 makes them ill. ill: seconds left in bed. wound: because something fell on them, not radiation. health: missing for unhurt. */
export type Person = { who: number; x: number; z: number; food: number; water: number; rest: number; load: Cost; order: Order | null; dose?: number; ill?: number; wound?: true; health?: number };
/** Somebody who did not make it. sol: which day. */
export type Fallen = { who: number; sol: number; why: 'wound' };
/** The creatures of Veyra, see aliens.ts. met: seen up close. raids: attacks that are over. cleared: when each burrow was destroyed, in seconds of play. raid: the attack that is coming or on. waiting: who has yet to come. */
export type Wild = { met?: true; killed: number; raids: number; cleared: Record<number, number>; loot?: { x: number; z: number; organics: number; iridium: number }[]; harvest?: number; bosses?: Record<number, number>; felled?: Partial<Record<'matriarch' | 'colossus', number>>; raid?: { x: number; z: number; waiting: string[]; size: number; t: number; killed?: number; broke?: number } };
/** What comes over the whole base, one at a time, see calendar.ts. */
export type BigKind = 'solar' | 'dust' | 'attack' | 'meteors' | 'metal' | 'drop';
/** now: what is coming or on. Its times are on the clock of State.time: from: the warning, start and end: of the thing itself, end null while nobody knows. strength: 0 to 1. next: when the next may come. alarm: it sounds over the base. seen: how many there have been. */
export type Big = { now?: { kind: BigKind; from: number; start: number; end: number | null; strength: number; on?: true }; next?: number; last?: BigKind; alarm?: true; seen?: Partial<Record<BigKind, number>> };
export const NAME_LENGTH = 24;
export type State = {
  version: number;
  name?: string; // what the player calls this game. Missing: it goes by its number
  corp: CorpId;
  time: number; // seconds on Veyra, sets day and night
  played: number; // seconds the player has spent
  savedAt: number; // clock time of the last save, 0 before the first landing
  x: number; z: number; heading: number; oxygen: number; inRover: boolean;
  stores: Stock; pack: Stock; // the ship's hold, and the backpack
  mined: Stock; made: Stock; // totals since landing
  power: number; // kWh stored in the ship itself; battery banks keep their own
  reserve: number; // share of the batteries kept back for air and lights, 0 to 1
  nextId: number; // for the next building or road
  cables: Cable[];
  buildings: Building[];
  roads: Road[];
  walls?: Wall[]; // missing until the first one is marked out
  upgrades: Partial<Record<UpgradeId, true>>;
  rover: RoverState | null; // the one driven last
  others?: RoverState[]; // parked elsewhere
  deposits: Record<string, number>; // only the ones that are not full
  seams?: Record<string, number>; // units dug from the underground deposits, and from 5000 on the rock pillars
  holes?: Record<string, number>; // metres dug out of the ground, by corner, see digging.ts
  found?: number[]; // deposits and mines on the map. Older saves have none
  step: StepId;
  called: boolean; // the communications hub has reached the crew
  mealTimer: number; // no longer used: everybody eats when they are hungry
  hungry: boolean; // somebody has nothing to eat
  crew: number;
  people?: Person[]; // the crew by name. Missing until they have landed, and in older saves
  foundZero: boolean;
  body?: Body; // missing in saves from before: in good health
  skills?: Learned; // missing in saves from before: made when it is opened
  toured?: false; // the tour of the screen has yet to come. Missing: seen, or not needed
  aboard?: true; // the commander is inside the ship
  rested?: number; // the time on Veyra until which a good night's sleep helps
  missions?: Missions; // missing until the first one besides Foundation opens
  arms?: Arms; // missing: no weapon yet
  gear?: GearState; // missing: nothing but the suit
  loot?: Loot; // what has been found at crashes and depots, and the last care package. Missing: nothing yet
  scars?: Scar[]; // craters that meteorites left, the newest last
  big?: Big; // missing: nothing has come yet
  wild?: Wild; // missing: no creature met yet
  fallen?: Fallen[]; // the crew who died
  replaced?: number; // how many of them somebody has come to replace
  resupply?: { left: number; many: number }; // new crew on their way from the Long Patience. left: seconds
  world?: 2; // the map this was saved on. Missing: the small one, before the planet became round
};

export const stock = (some: Partial<Stock> = {}): Stock => ({ ...Object.fromEntries(ITEMS.map(k => [k, 0])) as Stock, ...some });
export const newBuilding = (id: number, kind: BuildingKind, x: number, z: number, angle: number, built = 0): Building => ({ id, kind, x, z, angle, built, charge: 0, jobs: [] });

export const newState = (corp: CorpId): State => ({
  version: SAVE_VERSION, corp, time: 0.12 * DAY, played: 0, savedAt: 0,
  x: 5, z: 9, heading: 0, oxygen: 1, inRover: false,
  stores: stock({ cable: TUNE.startCable }), pack: stock(), mined: stock(), made: stock(),
  power: 20, reserve: 0.25, nextId: 1, cables: [], buildings: [], roads: [], upgrades: {}, rover: null, deposits: {}, found: [], step: 'sample', called: false, mealTimer: 0, hungry: false, crew: 0, foundZero: false, body: newBody(), toured: false, world: 2,
});

/** Each entry turns a save of that version into the next one. Add to this list, never edit an old entry. */
const MIGRATIONS: Record<number, (old: any) => any> = {
  // Version 1 is the format of the original prototype.
  1: old => ({
    version: 2, corp: old.fac, time: old.time, played: 0, savedAt: old.saved || 1,
    x: old.x, z: old.z, heading: old.ry, oxygen: old.o2, inRover: false,
    stores: old.store, pack: old.pack, mined: old.got,
    power: old.power,
    buildings: old.b.map((b: any) => ({ kind: b.k, x: b.x, z: b.z, angle: b.r, built: 1 })),
    upgrades: Object.fromEntries(Object.keys(old.up).filter(k => old.up[k]).map(k => [k, true])),
    rover: old.rover && { x: old.rover.x, z: old.rover.z, heading: old.rover.ry, charge: old.rover.charge, cargo: old.rover.cargo },
    deposits: Object.fromEntries(Object.entries(old.nodes).map(([id, v]: any) => [id, v[0]])),
    step: old.step, crew: old.crew, foundZero: !!old.zero,
  }),
  // Version 3 adds cables, jobs, goods and named steps. Old bases come wired up, so nothing that worked goes dark.
  2: old => {
    const goods = { copper: 0, lithium: 0, ironBar: 0, glass: 0, cable: 0, titanBar: 0, circuit: 0, powerCell: 0, water: 0, organics: 0, meals: 0 };
    const buildings = old.buildings.map((b: any, i: number) => ({ id: i + 1, kind: b.kind, x: b.x, z: b.z, angle: b.angle, built: b.built, charge: 0, jobs: [] }));
    let power = old.power - 60;
    for (const b of buildings) if (b.kind === 'battery' && b.built >= 1) { b.charge = Math.min(100, Math.max(0, power)); power -= 100; }
    const steps = ['sample', 'solar', 'oxygen', 'foundry', 'foundry', 'foundry', 'foundry', 'foundry', 'foundry', 'foundry', 'crew', 'signal', 'home'];
    return {
      ...old, version: 3,
      stores: { ...old.stores, ...goods, cable: 16, meals: old.crew ? 24 : 0 },
      pack: { ...old.pack, ...goods }, mined: { ...old.mined, ...goods }, made: { iron: 0, silica: 0, ice: 0, titan: 0, ...goods },
      rover: old.rover && { ...old.rover, cargo: { ...old.rover.cargo, ...goods } },
      power: Math.min(60, old.power), buildings, nextId: buildings.length + 1, cables: joinAll(buildings),
      step: steps[old.step], called: old.step >= 10, mealTimer: 210, hungry: false,
    };
  },
  // Version 4 adds roads.
  3: old => ({ ...old, version: 4, roads: [] }),
  // Version 5: every road leads to the ship. The first bases with roads got loose pieces between their buildings, and older ones have none, so those are laid out again.
  4: old => {
    const s = { ...old, version: 5 };
    if (!isTown(s)) replan(s, depositSpots.filter(d => (s.deposits[d.id] ?? d.full) >= 1).concat(mouthSpots as typeof depositSpots));
    return s;
  },
  // Version 6 adds uranium and iridium, so every pile of goods needs a place for them.
  5: old => {
    const s = { ...old, version: 6 }, more = (m: any) => m && Object.assign(m, { uranium: 0, iridium: 0 });
    [s.stores, s.pack, s.mined, s.made, s.rover?.cargo, ...(s.others ?? []).map((r: any) => r.cargo)].forEach(more);
    for (const b of s.buildings) { more(b.fed); Object.values(b.chests ?? {}).forEach(more); }
    return s;
  },
  // Version 7 was kept free for the storage rules, which came as version 9.
  6: old => ({ ...old, version: 7 }),
  // Version 8 counts power in kilowatt hours and has longer days. The sol, the hour and how full each battery is stay the same.
  7: old => {
    const full = [60, 120, 210];
    return {
      ...old, version: 8, time: old.time / 420 * 1440, power: Math.min(1, old.power / 60) * 40, reserve: 0.25,
      buildings: old.buildings.map((b: any) => b.kind === 'battery' ? { ...b, charge: Math.min(1, b.charge / [100, 200, 350][(b.level ?? 1) - 1]) * full[(b.level ?? 1) - 1] } : b),
    };
  },
  // Version 9: things lie where they were put. All there was is in the ship, and the meals are in the galley. Deposits hold more, and frozen springs have their own machine.
  8: old => {
    const s = { ...old, version: 9 }, galley = s.buildings.find((b: any) => b.kind === 'habitat' && b.built >= 1);
    if (galley && s.stores.meals) { galley.tray = stock({ meals: s.stores.meals }); s.stores.meals = 0; }
    for (const b of s.buildings) if (b.kind === 'collector' && spotsFor('well').some(o => o.id === b.seam)) b.kind = 'well';
    for (const id of Object.keys(s.deposits)) s.deposits[id] *= PACE.fuller;
    return s;
  },
  // Version 10 adds stone and sand.
  9: old => {
    const s = { ...old, version: 10 }, more = (m: any) => m && Object.assign(m, { stone: m.stone ?? 0, sand: m.sand ?? 0 });
    [s.stores, s.pack, s.mined, s.made, s.rover?.cargo, ...(s.others ?? []).map((r: any) => r.cargo)].forEach(more);
    for (const b of s.buildings) { more(b.fed); more(b.tray); Object.values(b.chests ?? {}).forEach(more); }
    return s;
  },
  // Version 11 adds ammunition.
  10: old => {
    const s = { ...old, version: 11 }, more = (m: any) => m && Object.assign(m, { ammo: m.ammo ?? 0 });
    [s.stores, s.pack, s.mined, s.made, s.rover?.cargo, ...(s.others ?? []).map((r: any) => r.cargo)].forEach(more);
    for (const b of s.buildings) { more(b.fed); more(b.tray); Object.values(b.chests ?? {}).forEach(more); }
    return s;
  },
};

/** The shortest set of cables that reaches every building from the ship. */
export function joinAll(buildings: { id: number; x: number; z: number }[]): Cable[] {
  const cables: Cable[] = [], near = new Map(buildings.map(b => [b, { id: 0, far: Math.hypot(b.x, b.z) }]));
  while (near.size) {
    const [next, from] = [...near].reduce((best, o) => o[1].far < best[1].far ? o : best);
    near.delete(next);
    cables.push({ a: from.id, b: next.id });
    for (const [b, n] of near) { const far = Math.hypot(b.x - next.x, b.z - next.z); if (far < n.far) { n.id = next.id; n.far = far; } }
  }
  return cables;
}

export class SaveError extends Error {}

/** Take any save, from any version, and return a checked current one. Throws SaveError with words for the player. */
export function readSave(raw: any): State {
  const bad = () => new SaveError('That is not a Horizon One save, or it is damaged.');
  if (!raw || typeof raw !== 'object') throw bad();
  let version = raw.version ?? raw.v;
  if (!Number.isInteger(version) || version < 1) throw bad();
  if (version > SAVE_VERSION) throw new SaveError('This save is from a newer version of the game. Update the game first.');
  try {
    let s = structuredClone(raw);
    for (; version < SAVE_VERSION; version++) s = MIGRATIONS[version](s);
    check(s);
    // Not a step in the list above, so that it works whatever number a save has.
    if (s.world !== 2) { if (s.x > 700) s.x += MINES_MOVED; s.world = 2; }
    return s;
  } catch { throw bad(); }
}

/** Save files can come from outside, so every value is checked before the game uses it. */
function check(s: State): void {
  const need = (ok: boolean) => { if (!ok) throw new Error('bad save'); };
  const number = (...v: unknown[]) => need(v.every(n => typeof n === 'number' && Number.isFinite(n)));
  const items = (m: Stock) => { number(...ITEMS.map(k => m[k])); need(ITEMS.every(k => m[k] >= 0)); };
  need(Object.hasOwn(CORPS, s.corp));
  need(s.name === undefined || (typeof s.name === 'string' && s.name.length <= NAME_LENGTH));
  number(s.time, s.played, s.savedAt, s.x, s.z, s.heading, s.oxygen, s.power, s.reserve, s.crew, s.nextId, s.mealTimer);
  need(STEP_IDS.includes(s.step));
  need(typeof s.inRover === 'boolean' && typeof s.foundZero === 'boolean' && typeof s.called === 'boolean' && typeof s.hungry === 'boolean');
  [s.stores, s.pack, s.mined, s.made].forEach(items);
  need(Array.isArray(s.buildings) && s.buildings.length <= 2000);
  for (const b of s.buildings) { 
    need(Object.hasOwn(BLD, b.kind)); number(b.x, b.z, b.angle, b.built, b.charge);
    need(Number.isInteger(b.id) && b.id > SHIP && b.id < s.nextId && Array.isArray(b.jobs) && b.jobs.length <= 50);
    for (const j of b.jobs) { need((Object.hasOwn(RECIPES, j.make) || Object.hasOwn(UPG, j.make)) && typeof j.paid === 'boolean' && typeof j.again === 'boolean'); number(j.left); }
    need([1, 2, 3].includes(b.level ?? 1) && (b.off === undefined || b.off === true));
    if (b.improving !== undefined) number(b.improving);
    if (b.ore !== undefined) number(b.ore);
    need(!isMachine(b.kind) || spotsFor(b.kind).some(o => o.id === b.seam));
    if (b.fed) items(b.fed);
    if (b.tray) items(b.tray);
    if (b.chests) Object.values(b.chests).forEach(items);
  }
  need(Array.isArray(s.roads) && s.roads.length <= 5000 && (s.others ?? []).length <= 50);
  for (const r of s.roads) { need(Number.isInteger(r.id) && r.id < s.nextId); number(r.a.x, r.a.z, r.b.x, r.b.z, r.c.x, r.c.z); }
  if (s.walls) {
    need(Array.isArray(s.walls) && s.walls.length <= 5000);
    for (const w of s.walls) {
      number(w.a.x, w.a.z, w.b.x, w.b.z, w.built);
      need(Number.isInteger(w.id) && w.id > SHIP && w.id < s.nextId && w.built >= 0 && w.built <= 1 && [1, 2, 3].includes(w.level ?? 1) && (w.gate === undefined || w.gate === true) && Math.hypot(w.a.x - w.b.x, w.a.z - w.b.z) < 60);
      if (w.fed) items(w.fed);
      if (w.improving !== undefined) number(w.improving);
    }
  }
  for (const r of s.others ?? []) { number(r.x, r.z, r.heading, r.charge); items(r.cargo); }
  for (const t of [...s.buildings, ...s.rover ? [s.rover] : [], ...s.others ?? [], ...s.walls ?? []]) {
    for (const n of [t.harm, t.dust]) need(n === undefined || (n >= 0 && n <= 1));
    need(t.mending === undefined || (Number.isFinite(t.mending) && t.mending > 0));
  }
  const ids = new Set([SHIP, ...s.buildings.map(b => b.id)]);
  need(ids.size === s.buildings.length + 1);
  need(Array.isArray(s.cables) && s.cables.length <= 5000 && s.cables.every(c => c.a !== c.b && ids.has(c.a) && ids.has(c.b)));
  need(Object.keys(s.upgrades).every(k => Object.hasOwn(UPG, k)));
  for (const r of [...s.rover ? [s.rover] : [], ...s.others ?? []]) { need(r.kind === undefined || r.kind === 'light' || r.kind === 'digger'); if (r.air !== undefined) number(r.air); }
  if (s.holes) { need(Object.keys(s.holes).length <= 60000 && Object.keys(s.holes).every(k => +k >= 0 && +k < CELLS * CELLS)); number(...Object.values(s.holes)); need(Object.values(s.holes).every(h => Math.abs(h) < 20)); }
  if (s.rover) { number(s.rover.x, s.rover.z, s.rover.heading, s.rover.charge); items(s.rover.cargo); }
  need(!!s.rover === !!(s.upgrades.rover || s.upgrades.light || s.upgrades.digger) && (!s.inRover || !!s.rover));
  number(...Object.values(s.deposits), ...Object.values(s.seams ?? {}));
  if (s.body) {
    const b = s.body;
    number(b.health, b.dose, b.over); need(b.health >= 0 && b.health <= 1 && b.dose >= 0 && b.dose <= 1 && (b.sick === undefined || typeof b.sick === 'boolean'));
    if (b.treat !== undefined) { number(b.treat, b.whole); need(s.buildings.some(o => o.id === b.bed && o.kind === 'medical') && !s.inRover); }
  }
  if (s.people) {
    need(Array.isArray(s.people) && s.people.length <= 200 && new Set(s.people.map(p => p.who)).size === s.people.length);
    for (const p of s.people) {
      number(p.x, p.z, p.food, p.water, p.rest, ...Object.values(p.load));
      need(p.health === undefined || (p.health >= 0 && p.health <= 1));
      need(Number.isInteger(p.who) && p.who >= 0 && Object.entries(p.load).every(([k, n]) => (ITEMS as string[]).includes(k) && n >= 0));
      const o = p.order;
      if (!o) { need(o === null); continue; }
      if (o.job === 'mine') { need((MINERALS as string[]).includes(o.item)); number(o.to); } else if (o.job === 'carry') { need(o.item === undefined || ITEMS.includes(o.item)); number(o.from, o.to); } else if (o.job !== 'mend') { need(o.job === 'work' || o.job === 'guard'); number(o.at); }
    }
  }
  if (s.scars) { need(Array.isArray(s.scars) && s.scars.length <= 200); s.scars.forEach(c => number(c[0], c[1], c[2])); }
  if (s.missions) {
    const m = s.missions, words = (l: unknown) => l === undefined || (Array.isArray(l) && l.length <= 200 && l.every(w => typeof w === 'string'));
    need(!!m.at && typeof m.at === 'object' && words(Object.values(m.at)) && (m.follow === undefined || typeof m.follow === 'string') && words(m.seen) && words(m.studied));
    number(...Object.values(m.lab ?? {}));
  }
  if (s.skills) {
    const l = s.skills;
    need(Array.isArray(l.has) && l.has.length <= 200 && l.has.every(k => typeof k === 'string') && new Set(l.has).size === l.has.length && Array.isArray(l.been) && l.been.length <= 5000);
    number(l.gift, ...l.been, ...Object.values(l.by), ...Object.values(l.paid)); need([l.gift, ...Object.values(l.by)].every(n => n >= 0));
  }
  if (s.arms) {
    const a = s.arms;
    need(a.primary === undefined || (Object.hasOwn(WEAPONS, a.primary) && WEAPONS[a.primary].slot === 'primary' && !!s.upgrades[a.primary]));
    need(Object.entries(a.loaded).every(([k, n]) => Object.hasOwn(WEAPONS, k) && n >= 0)); number(...Object.values(a.loaded), a.best ?? 0);
  }
  need(gearFits(s) && lootFits(s));
  if (s.wild) {
    const w = s.wild, r = w.raid;
    number(w.killed, w.raids, ...Object.values(w.cleared)); need(w.met === undefined || w.met === true);
    if (w.loot) { need(Array.isArray(w.loot) && w.loot.length <= 50); for (const o of w.loot) { number(o.x, o.z, o.organics, o.iridium); need(o.organics >= 0 && o.iridium >= 0); } }
    number(w.harvest ?? 0, ...Object.values(w.bosses ?? {}), ...Object.values(w.felled ?? {}));
    if (r) { number(r.x, r.z, r.size, r.t, r.killed ?? 0, r.broke ?? 0); need(Array.isArray(r.waiting) && r.waiting.length <= 200 && r.waiting.every(k => /^((skitter|spitter|breaker)[23]?|colossus)$/.test(k))); }
  }
  if (s.fallen) { need(Array.isArray(s.fallen) && s.fallen.length <= 500); for (const f of s.fallen) { number(f.who, f.sol); need(Number.isInteger(f.who) && f.who >= 0 && f.why === 'wound'); } }
  if (s.replaced !== undefined) number(s.replaced);
  if (s.resupply) { number(s.resupply.left, s.resupply.many); need(s.resupply.many >= 1 && s.resupply.many <= 20); }
  if (s.rested !== undefined) number(s.rested);
  need(s.aboard === undefined || s.aboard === true);
  if (s.found) { need(Array.isArray(s.found) && s.found.length <= 5000); number(...s.found); }
}
