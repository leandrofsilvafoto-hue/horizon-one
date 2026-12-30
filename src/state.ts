// What a saved game contains, and how older saves are brought up to date.
import { BLD, CORPS, DAY, MINERALS, UPG, type BuildingKind, type CorpId, type Minerals, type UpgradeId } from './data.ts';

export const SAVE_VERSION = 2;

export type Building = { kind: BuildingKind; x: number; z: number; angle: number; built: number }; // built: 0 to 1
export type RoverState = { x: number; z: number; heading: number; charge: number; cargo: Minerals };
export type State = {
  version: number;
  corp: CorpId;
  time: number; // seconds on Veyra, sets day and night
  played: number; // seconds the player has spent
  savedAt: number; // clock time of the last save, 0 before the first landing
  x: number; z: number; heading: number; oxygen: number; inRover: boolean;
  stores: Minerals; pack: Minerals; mined: Minerals;
  power: number;
  buildings: Building[];
  upgrades: Partial<Record<UpgradeId, true>>;
  rover: RoverState | null;
  deposits: Record<string, number>; // only the ones that are not full
  step: number; // index into STEPS
  crew: number;
  foundZero: boolean;
};

export const noMinerals = (): Minerals => ({ iron: 0, silica: 0, ice: 0, titan: 0 });

export const newState = (corp: CorpId): State => ({
  version: SAVE_VERSION, corp, time: 0.12 * DAY, played: 0, savedAt: 0,
  x: 5, z: 9, heading: 0, oxygen: 1, inRover: false,
  stores: noMinerals(), pack: noMinerals(), mined: noMinerals(),
  power: 30, buildings: [], upgrades: {}, rover: null, deposits: {}, step: 0, crew: 0, foundZero: false,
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
};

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
    return s;
  } catch { throw bad(); }
}

/** Save files can come from outside, so every value is checked before the game uses it. */
function check(s: State): void {
  const need = (ok: boolean) => { if (!ok) throw new Error('bad save'); };
  const number = (...v: unknown[]) => need(v.every(n => typeof n === 'number' && Number.isFinite(n)));
  const minerals = (m: Minerals) => { number(...MINERALS.map(k => m[k])); need(MINERALS.every(k => m[k] >= 0)); };
  need(Object.hasOwn(CORPS, s.corp));
  number(s.time, s.played, s.savedAt, s.x, s.z, s.heading, s.oxygen, s.power, s.step, s.crew);
  need(Number.isInteger(s.step) && s.step >= 0 && s.step <= 12);
  need(typeof s.inRover === 'boolean' && typeof s.foundZero === 'boolean');
  [s.stores, s.pack, s.mined].forEach(minerals);
  need(Array.isArray(s.buildings) && s.buildings.length <= 2000);
  for (const b of s.buildings) { need(Object.hasOwn(BLD, b.kind)); number(b.x, b.z, b.angle, b.built); }
  need(Object.keys(s.upgrades).every(k => Object.hasOwn(UPG, k)));
  if (s.rover) { number(s.rover.x, s.rover.z, s.rover.heading, s.rover.charge); minerals(s.rover.cargo); }
  need(!!s.rover === !!s.upgrades.rover && (!s.inRover || !!s.rover));
  number(...Object.values(s.deposits));
}
