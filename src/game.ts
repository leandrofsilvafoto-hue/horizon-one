// The running game: a saved State plus what only matters right now. Questions about it live here; rules live in simulation.ts.
import { BLD, CORPS, DAY, DIG, GAIN, ITEMS, PACE, TUNE, UPG, type BuildingKind, type Cost, type DepositKind, type Stock, type WeaponId } from './data.ts';
import { more } from './bonus.ts';
import { SKILLS, has, miningSteps } from './skills.ts';
import { clamp, distance, type Point } from './maths.ts';
import { isBelow } from './mines.ts';
import { depositSpots, type DepositSpot } from './planet.ts';
import { park, type Circle } from './flight.ts';
import { isInside, offShip, type ShipStation } from './aboard.ts';
import { roomAt } from './plans.ts';
import { isRested, type Sleep } from './sleep.ts';
import type { Dig } from './digging.ts';
import { airOf, cargoSize, kindOf, rangeOf, vehicleOf } from './vehicles.ts';
import type { Joint, Road } from './roads.ts';
import { type Tier, newWild, packRaid, type AlienCall, type AlienKind, type WildNow } from './aliens.ts';
import { newCannon, type CannonNow } from './cannon.ts';
import { newArms, type ArmsNow, type Mark } from './weapons.ts';
import type { Doing } from './people.ts';
import type { Stretch } from './walls.ts';
import { fitness, type Thing } from './wear.ts';
import { isPowered, type Grid } from './power.ts';
import type { Fall } from './falling.ts';
import { throughAir } from './storms.ts';
import { vigour, type Harm } from './body.ts';
import { setDug } from './digging.ts';
import type { LabId, PlaceId } from './places.ts';
import type { FoundId } from './gear.ts';
import type { CacheId } from './salvage.ts';
import { SHIP, finished, levelOf, newBody, type Building, type Big, type RoverState, type State, type Worn } from './state.ts';

/** A turret or searchlight at work. yaw: which way it points on Veyra. pitch: up or down. mark: what it follows. */
export type Gun = { yaw: number; pitch: number; mark: number | null; look: number; cool: number; shots: number; since: number };
export type Deposit = DepositSpot & { amount: number };

/** Things that just happened, for sound, sparks and messages. The simulation never touches the screen. */
export type GameEvent =
  | { type: 'toast'; text: string; time?: number }
  | { type: 'radio'; text: string }
  | { type: 'sound'; name: SoundName }
  | { type: 'mined'; deposit: Point & { kind: DepositKind } }
  | { type: 'open'; at: BuildingKind; building: number; station?: string }
  | { type: 'openCrew'; who: number }
  | { type: 'openShip' } | { type: 'aboard'; station: ShipStation } | { type: 'openRover' }
  | { type: 'readLog' }
  | { type: 'finding'; place: PlaceId } // something has been studied, and there is a page to read
  | { type: 'loot'; cache: CacheId; gear?: FoundId; worn?: boolean } // a crash, depot or care package stands open. gear: the special thing in it, when it is new. worn: it went on by itself
  | { type: 'openWall'; wall: number }
  | { type: 'zoom'; inRover: boolean }
  | { type: 'passage'; turn: number } // through the mouth of a mine: turn is how much the way ahead changed
  | { type: 'round'; dx: number; dz: number } // over the line where the map joins up: everything near the camera moves along by this much
  | { type: 'soundAt'; name: 'gate' | 'turret'; x: number; z: number }
  | { type: 'fire'; gun: number; barrel: number; to: Point & { up: number } }
  | { type: 'shot'; weapon: WeaponId; ends: { x: number; z: number; up: number; hit: boolean }[] } // up: height as the ground counts it. hit: something stopped it
  | { type: 'burst'; x: number; z: number; up: number } // a ball of plasma
  | { type: 'struck'; x: number; z: number; up: number; kind: Mark['kind']; down: boolean }
  | { type: 'impact'; x: number; z: number; size: number } // a meteorite
  | { type: 'cannon'; from: Point & { up: number }; end: Point & { up: number }; hit: boolean; level: 1 | 2 }
  | { type: 'alien'; name: AlienCall; what: AlienKind; tier: Tier; x: number; z: number; id?: number } // what the creatures do, for sound and splashes
  | { type: 'crewShot'; who: number; to: Point & { up: number } } // a guard fires
  | { type: 'fallen'; who: number; x: number; z: number }
  | { type: 'hurt'; share: number } // the commander was hit, by this share of their health
  | { type: 'save' };
export type SoundName = 'mineHand' | 'mineRover' | 'unload' | 'online' | 'place' | 'refuse' | 'rotate' | 'craft' | 'enter' | 'exit' | 'rampDown' | 'rampUp' | 'touchdown' | 'scan' | 'alarm' | 'draw' | 'stow' | 'reload' | 'shells' | 'cell' | 'empty' | 'crash' | 'warning' | 'caution' | 'pip' | 'lever' | 'allClear';

/** A short moment the player watches rather than plays. */
export type Cutscene = { kind: 'landing' | 'crew' | 'blackout'; t: number; length: number; lost?: boolean; why?: Harm };
export type Placing = { kind: BuildingKind; turn: number; x: number; z: number; angle: number; problem: string };
/** building: its id. station: which piece of equipment there, see plans.ts. */
export type Target = { kind: BuildingKind; building: number; station?: string } | { kind: 'zero' | 'ship' | 'rover' | 'loot'; building?: undefined; station?: undefined } | { kind: 'aboard'; building?: undefined; station: ShipStation } | { kind: 'crew'; who: number; building?: undefined; station?: undefined } | { kind: 'wall'; wall: number; building?: undefined; station?: undefined } | { kind: 'place'; place: PlaceId; building?: undefined; station?: undefined } | { kind: 'lab'; lab: LabId; building?: undefined; station?: undefined } | { kind: 'cache'; cache: CacheId; building?: undefined; station?: undefined };
/** Running a cable. from and to are building ids; to is whatever stands close enough to connect. */
export type Cabling = { from: number | null; to: number | null; pieces: number; joined: boolean; problem: string };

/** Laying roads. from: where the next piece starts, once chosen. near: where it would start. piece: how it would lie. laid: ids since the start, for undo. */
export type Paving = { from: Joint | null; near: Joint | null; piece: Road | null; problem: string; laid: number[] };

/** Drawing walls. from: where the next stretch starts. pieces: how it would be cut up. laid: the ids of each stretch since the start, for undo. */
export type Walling = { from: Point | null; pieces: Stretch[]; problem: string; laid: { from: Point; ids: number[] }[] };

export type Input = { x: number; z: number; mine: boolean; run?: boolean }; // x and z: which way to go, in world directions, length 0 to 1

export type Game = {
  s: State;
  ship: { heading: number; circles: Circle[] }; // which way it is parked, and what you bump into
  deposits: Deposit[];
  input: Input;
  events: GameEvent[];
  cutscene: Cutscene | null;
  placing: Placing | null;
  cabling: Cabling | null;
  paving: Paving | null;
  walling: Walling | null;
  gates: Map<number, number>; // how far each gate is open, by id
  guns: Map<number, Gun>; // turrets and searchlights, by building
  manned: Set<number>; // the ones with somebody at them
  lit: Set<number>; // base lights that are on
  litTimer: number;
  found: Set<number>; // deposits the map knows, by id
  sightTimer: number;
  rigTimers: Map<number, number>; // seconds each rig has been at its next unit
  pulse: { t: number; x: number; z: number; reach: number } | null; // the last scan. t: seconds ago
  target: Deposit | null; // in reach to mine
  dig: Dig | null; // at the wheel of the excavator: what the bucket reaches
  dugUnits: number; // buckets since the game was opened
  use: Target | null; // in reach to open or listen to
  canBoard: boolean;
  ramp: number; // of the ship: 0 folded away with the door shut, 1 down
  sleep: Sleep | null; // the commander is in bed
  sweep: Thing | null; // what the commander is brushing the sand off
  study: { id: PlaceId; left: number } | null; // the place the commander is looking at closely, and seconds to go
  prying: { id: CacheId; left: number } | null; // the lock the commander is working on, and seconds to go
  refilling: boolean; // the suit is hooked up to air
  portFlight: { up: boolean; t: number } | null; // the crew ship on its way up or down
  canPark: boolean; // at the wheel, inside a garage
  mining: boolean;
  arms: ArmsNow; // the commander's weapons, see weapons.ts
  cannon: CannonNow; // on the roof of the heavy rover
  marks: Mark[]; // everything there is to shoot at
  wild: WildNow; // the creatures that are about, see aliens.ts
  exposed: number; // radiation taken in each second
  breath: number; // stamina, 0 to 1
  winded: boolean; // ran out of it, and cannot run until some is back
  running: boolean;
  deedTimer: number; rising: number; // see deeds.ts. rising: seconds until a new level is announced
  harm: Harm | null; // what is taking health away right now
  choking: boolean; hot: boolean; // to say it once
  speed: number; // rover, metres per second
  mineTimer: number;
  pace: Point; // on foot: metres a second along x and z
  steering: number; // rover, radians a second
  walked: number; // radians of stride, for the sound of the steps
  stride: number; // 0 to 1
  wheel: number;
  grids: Map<number, Grid>; // by building id; joined buildings share one
  wiring: string; // what grids was worked out from
  crew: Map<number, Doing>; // what each of the crew is up to, by person
  help: Map<number, number>; // how much faster work goes in a building because of the crew at it, by id
  told: Set<string>; // what Control has already said the crew are missing
  brought: number; // units the crew have put away since the game was opened
  falls: Fall[]; // meteorites on their way down
  away: boolean; // working out what went on while the game was closed
  regrowTimer: number; saveTimer: number;
};

/** What an older save knows: everything around the base, and whatever was dug at. */
const knownBefore = (s: State): number[] => depositSpots.filter(d => d.id in s.deposits || distance(d, { x: 0, z: 0 }) < 60 || s.buildings.some(b => distance(b, d) < 40)).map(d => d.id);

export function makeGame(s: State): Game {
  s.body ??= newBody();
  const ship = park(s.buildings);
  // The ship may have turned since, so somebody inside starts beside the door again.
  if (s.aboard) Object.assign(s, offShip(ship.heading, { x: 0.4, z: 1.9 }), { heading: ship.heading });
  setDug(s);
  return {
    s, ship, found: new Set(s.found ?? knownBefore(s)), sightTimer: 0, rigTimers: new Map(), pulse: null,
    deposits: depositSpots.filter(d => !d.bare).filter(d => d.id < 328 || !s.buildings.some(b => distance(b, d) < BLD[b.kind].radius + 1.5)).map(d => ({ ...d, full: d.full * PACE.fuller })).map(d => ({ ...d, amount: Math.min(d.full, s.deposits[d.id] ?? d.full) })),
    input: { x: 0, z: 0, mine: false }, events: [], cutscene: null, placing: null, cabling: null, paving: null, walling: null, gates: new Map(), guns: new Map(), manned: new Set(), lit: new Set(), litTimer: 0,
    target: null, dig: null, dugUnits: 0, use: null, canBoard: false, ramp: 0, sleep: null, sweep: null, study: null, prying: null, refilling: false, canPark: false, portFlight: null, mining: false, arms: newArms(), cannon: newCannon(), marks: [], wild: newWild(), exposed: 0, breath: 1, winded: false, running: false, deedTimer: 0, rising: 0, harm: null, choking: false, hot: false, speed: 0, mineTimer: 0, pace: { x: 0, z: 0 }, steering: 0, walked: 0, stride: 0, wheel: 0,
    grids: new Map(), wiring: '', crew: new Map(), help: new Map(), told: new Set(), brought: 0, away: false, falls: [], regrowTimer: 0, saveTimer: 0,
  };
}

/** Copy the live deposits back into the state, ready to be written. */
export function stateToSave(g: Game): State {
  g.s.deposits = {};
  for (const d of g.deposits) if (d.amount < d.full) g.s.deposits[d.id] = +d.amount.toFixed(2);
  g.s.found = [...g.found];
  if (isAboard(g)) g.s.aboard = true; else delete g.s.aboard;
  g.s.savedAt = Date.now();
  const wild = packRaid(g);
  return structuredClone(wild ? { ...g.s, wild } : g.s);
}

/** Is something this close to the hull of the ship? */
export const atShip = (g: Game, metres: number, p: Point = me(g)): boolean => g.ship.circles.some(c => distance(c, p) - c.r < metres);
export const LANDER: Point = { x: 0, z: 0 };
export const total = (m: Stock) => ITEMS.reduce((n, k) => n + m[k], 0);
export const me = (g: Game): Point => g.s.inRover ? g.s.rover! : g.s;
export const bag = (g: Game) => g.s.inRover ? g.s.rover!.cargo : g.s.pack;
export const packSize = (g: Game) => Math.round(TUNE.packSize[g.s.upgrades.pack ? 1 : 0] * more(g.s, 'load'));
/** Units the rover driven last can carry. */
export const roverSize = (g: Game) => g.s.rover ? cargoSize(g.s.upgrades, g.s.rover) : 0;
export const bagSize = (g: Game) => g.s.inRover ? roverSize(g) : packSize(g);
export const bagFull = (g: Game) => total(bag(g)) >= bagSize(g);
export const suitAir = (g: Game) => TUNE.suitAir * (g.s.upgrades.tank ? 2 : 1) * (finished(g.s, 'life') ? 1.25 : 1) * CORPS[g.s.corp].air * more(g.s, 'air');
export const roverRange = (g: Game) => rangeOf(g.s.upgrades, g.s.rover!) * (has(g.s, 'driver') ? 1.2 : 1);
/** At the wheel in a cabin that holds air. */
export const sealed = (g: Game): boolean => g.s.inRover && vehicleOf(g.s.rover!).sealed;
export const sunHeight = (s: { time: number }) => Math.sin(s.time / DAY * 2 * Math.PI);
/** How much of a solar array's full power there is light for, 0 to 1. Anything that dims the sun, such as dust, belongs in here. */
export const sunShare = (s: { time: number; big?: Big }) => clamp(sunHeight(s) * 2.2, 0, 1) * throughAir(s);

/** Is all of this in one pile? */
export const canAfford = (from: Readonly<Stock> | undefined, cost: Cost) => ITEMS.every(k => (from?.[k] ?? 0) >= (cost[k] ?? 0));
export const pay = (from: Stock, cost: Cost) => { for (const k of ITEMS) from[k] -= cost[k] ?? 0; };

/** How fast work goes in a building: 1, more with crew at it, less when it is badly damaged. Never 0, since things are divided by it: a broken one has no power, see power.ts. */
export const pace = (g: Game, b: { id: number } & Worn): number => (1 + (g.help.get(b.id) ?? 0)) * (fitness(b) || 0.5);
/** The same for putting up a building or a wall, and for what its machines make. */
export const buildPace = (g: Game, b: { id: number } & Worn): number => pace(g, b) * (has(g.s, 'foreman') ? 1.15 : 1);
export const makePace = (g: Game, b: { id: number } & Worn): number => pace(g, b) * (has(g.s, 'tuning') ? 1.15 : 1);
/** Seconds until a building stands. */
export const buildLeft = (g: Game, b: Building): number => (1 - b.built) * BLD[b.kind].time / buildPace(g, b);

const online = (b: Building) => b.built >= 1;
export const countOnline = (g: Game, kind: BuildingKind) => g.s.buildings.filter(b => b.kind === kind && online(b)).length;
export const isOnline = (g: Game, kind: BuildingKind) => g.s.buildings.some(b => b.kind === kind && online(b));
export const findBuilding = (g: Game, kind: BuildingKind) => g.s.buildings.find(b => b.kind === kind) ?? null;
/** The crew ship comes down at the spaceport, or on the landing pad of an older base. */
export const landingSite = (g: Game) => g.s.buildings.find(b => b.kind === 'spaceport' && online(b)) ?? g.s.buildings.find(b => b.kind === 'pad' && online(b)) ?? null;

/** Less than one whole unit left means there is nothing to take yet. */
export const hasOre = (d: Deposit) => d.amount >= 1;
/** The nearest one that has been found. */
export function nearestDeposit(g: Game, kind: DepositKind, from: Point = me(g)): Deposit | null {
  let best: Deposit | null = null, reach = Infinity;
  for (const d of g.deposits) if (d.kind === kind && hasOre(d) && g.found.has(d.id) && isBelow(d) === isBelow(from)) { const m = distance(d, from); if (m < reach) { reach = m; best = d; } }
  return best;
}

/** Why you cannot dig this mineral the way you are now, in words for the player, or ''. */
export function digProblem(g: Game, kind: DepositKind): string {
  const { hand, rover, skill, suit } = DIG[kind], tool = g.s.inRover ? rover : hand, up = g.s.upgrades;
  if (tool && !up[tool]) return !g.s.inRover && up[rover] ? 'Too hard by hand. Use the rover' : `Needs the ${(kind === 'titan' ? 'rover drill arm' : UPG[tool].name).toLowerCase()}`;
  if (suit && !up[suit]) return `Needs the ${UPG[suit].name.toLowerCase()}`;
  return skill && !has(g.s, skill) ? `Needs the skill ${SKILLS[skill].name}` : '';
}
export const canMine = (g: Game) => !bagFull(g) && (g.dig ? !g.dig.problem : !!g.target && !digProblem(g, g.target.kind));
/** The building the commander is inside of, or null. */
export const inside = (g: Game): Building | null => roomAt(g.s.buildings, me(g));
/** Is the commander inside the ship? */
export const isAboard = (g: Game): boolean => !g.s.inRover && isInside(g.ship.heading, g.s);
/** A room with power has air in it, and so has a closed cabin: the suit rests. The ship always has both. */
export const sheltered = (g: Game): boolean => { const b = inside(g); return sealed(g) || isAboard(g) || (!!b && isPowered(g, b)); };
/** The rover beside the commander that has air left in its own tank, or null. */
export const airRover = (g: Game): RoverState | null => g.s.inRover ? null : rovers(g.s).find(r => airOf(r) > 0.002 && distance(r, g.s) < 5.5) ?? null;
/** Seconds to fill an empty suit from what the commander stands beside, on foot: the ship, an oxygen plant with power, or the heavy rover. 0: nothing here has air. */
export function airHere(g: Game): number {
  if (g.s.inRover) return 0;
  const plants = g.s.buildings.filter(b => b.kind === 'oxygen' && isPowered(g, b) && distance(b, g.s) - radiusOf(b) < 3.2).map(b => GAIN.air[levelOf(b) - 1]);
  return Math.min(...plants, atShip(g, 3.2) ? TUNE.shipAir : Infinity, airRover(g) ? TUNE.roverAir : Infinity, 1e9) % 1e9;
}
/** Seconds of digging for one unit, with the tools in hand. */
export const unitTime = (g: Game) => g.dig ? TUNE.dig.time : (g.s.inRover ? TUNE.mineTime.rover : g.s.upgrades.drill ? TUNE.mineTime.cutter : TUNE.mineTime.hand) / CORPS[g.s.corp].mining / (1 + 0.1 * miningSteps(g.s)) / (isRested(g.s) ? TUNE.sleep.digs : 1) / (g.s.inRover ? 1 : vigour(g) * more(g.s, 'digging'));
/** Units still to dig here before the deposit is empty or the cargo is full. */
export const unitsToGo = (g: Game) => g.target ? Math.min(Math.floor(g.target.amount), bagSize(g) - total(bag(g))) : 0;
/** What the commander and the crew dig with by hand: the drill they land with, until there is a pulse cutter. */
export const handTool = (s: State): 'drill' | 'cutter' => s.upgrades.drill ? 'cutter' : 'drill';
/** How far from the middle of a deposit to stand so that the drill reaches it. Deposits shrink as they are dug. */
export const drillReach = (d: Deposit): number => 1.05 + 0.95 * d.size * (0.5 + 0.5 * d.amount / d.full);

/** Can the vehicle be fitted with the drill arm and so on? Only the heavy rover. */
export const drills = (g: Game): boolean => g.s.inRover && kindOf(g.s.rover!) === 'heavy' && !!g.s.upgrades.arm;
/** Every vehicle there is. The first is the one last driven. */
export const rovers = (s: State): RoverState[] => s.rover ? [s.rover, ...others(s)] : [];
export const others = (s: State): RoverState[] => s.others ?? [];
export const canCharge = (g: Game, r: RoverState | null = g.s.rover) => {
  return !!r && chargerFor(g, r) !== null;
};
/** Where a rover standing here charges: the ship, a depot by id, or null. */
export const chargerFor = (g: Game, r: Point): number | null => distance(r, LANDER) < 26 ? SHIP : g.s.buildings.find(b => b.kind === 'depot' && isPowered(g, b) && distance(b, r) < 15)?.id ?? null;
export const radiusOf = (b: Building) => BLD[b.kind].radius;
