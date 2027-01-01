// What the commander wears: armour on head, chest, arms and legs, and components that fit into its sockets. No drawing here.
// Armour and components are made (UPG in data.ts) or found out on Veyra (salvage.ts). There is one of each. What they do is added up in bonus.ts.
// Every number is a guess, made to be changed after playing.
import { SOURCES, type Shares, type Stat } from './bonus.ts';
import { UPG, type UpgradeId } from './data.ts';
import type { State } from './state.ts';

export const ARMOUR = ['head', 'chest', 'arms', 'legs'] as const;
export type ArmourSlot = typeof ARMOUR[number];
export const ARMOUR_NAMES: Record<ArmourSlot, string> = { head: 'Helmet', chest: 'Chest', arms: 'Arms', legs: 'Legs' };
export type SetId = 'guard' | 'bulwark' | 'meridian';
/** whole: what wearing all four pieces adds. */
export const SETS: Record<SetId, { name: string; whole?: Shares }> = {
  guard: { name: 'Guard' },
  bulwark: { name: 'Bulwark', whole: { armor: 0.05, healing: 0.2 } },
  meridian: { name: 'Meridian', whole: { air: 0.1, radiation: 0.1 } },
};

/** slot: where a piece of armour goes; a component goes into any socket. sockets: how many components it takes. made: an upgrade from a building, so its name and words are in data.ts. */
type Thing = { gives: Shares; slot?: ArmourSlot; set?: SetId; sockets?: number; name?: string; text?: string };
const MADE = {
  guardHead: { slot: 'head', set: 'guard', sockets: 1, gives: { armor: 0.05, radiation: 0.05 } },
  guardChest: { slot: 'chest', set: 'guard', sockets: 1, gives: { armor: 0.12 } },
  guardArms: { slot: 'arms', set: 'guard', sockets: 1, gives: { armor: 0.05, digging: 0.05 } },
  guardLegs: { slot: 'legs', set: 'guard', sockets: 1, gives: { armor: 0.08, load: 0.1 } },
  bulwarkHead: { slot: 'head', set: 'bulwark', sockets: 1, gives: { armor: 0.09, radiation: 0.08 } },
  bulwarkChest: { slot: 'chest', set: 'bulwark', sockets: 2, gives: { armor: 0.2 } },
  bulwarkArms: { slot: 'arms', set: 'bulwark', sockets: 1, gives: { armor: 0.08, digging: 0.08 } },
  bulwarkLegs: { slot: 'legs', set: 'bulwark', sockets: 1, gives: { armor: 0.13, load: 0.15 } },
  leadWeave: { gives: { radiation: 0.1 } },
  ceramic: { gives: { armor: 0.06 } },
  rebreather: { gives: { air: 0.12 } },
  loadFrame: { gives: { load: 0.2 } },
  steadyGrip: { gives: { aim: 0.2 } },
  kneeServo: { gives: { pace: 0.05, stamina: 0.1 } },
} satisfies Partial<Record<UpgradeId, Thing>>;
/** These cannot be made. Saves name them, so never rename one. */
const FOUND = {
  meridianHead: { slot: 'head', set: 'meridian', sockets: 1, name: 'Meridian helmet', text: 'A gold-coated visor that was made for a sun like this one.', gives: { armor: 0.07, radiation: 0.12 } },
  meridianChest: { slot: 'chest', set: 'meridian', sockets: 3, name: 'Meridian chest plate', text: 'Its own air loop runs under the plates. Nobody at HELIX will say who designed it.', gives: { armor: 0.14, air: 0.2, radiation: 0.1 } },
  meridianArms: { slot: 'arms', set: 'meridian', sockets: 2, name: 'Meridian arm plates', text: 'Small motors at the wrists take the shake out of a cutter.', gives: { armor: 0.06, digging: 0.12 } },
  meridianLegs: { slot: 'legs', set: 'meridian', sockets: 2, name: 'Meridian leg plates', text: 'Springs behind the knee give back a part of every step.', gives: { armor: 0.1, pace: 0.08, stamina: 0.2 } },
  cryoLoop: { name: 'Cryo rebreather', text: 'Freezes the carbon out of every breath, and hands the rest back.', gives: { air: 0.25 } },
  exoTendons: { name: 'Exo-tendons', text: 'Woven cords that pull with your legs.', gives: { pace: 0.1, stamina: 0.25 } },
  massDamper: { name: 'Mass damper', text: 'It hums, and your pack weighs half as much. The manual is two pages of warnings.', gives: { load: 0.4 } },
  ghostWeave: { name: 'Ghost weave', text: 'Cloth that radiation walks around.', gives: { radiation: 0.22 } },
  reactiveTiles: { name: 'Reactive tiles', text: 'They push back at whatever hits them.', gives: { armor: 0.12 } },
  pulseLens: { name: 'Pulse lens', text: 'Focuses the cutter to the width of a hair.', gives: { digging: 0.2 } },
  targetLink: { name: 'Target link', text: 'Your visor and your weapon agree on where you are looking.', gives: { aim: 0.35, reload: 0.1 } },
  autoLoader: { name: 'Auto-loader', text: 'A small arm at the wrist that is faster than yours.', gives: { reload: 0.25 } },
  overcharge: { name: 'Overcharge coil', text: 'More power in every shot than the maker allows.', gives: { harm: 0.2 } },
  medicThread: { name: 'Medic thread', text: 'Closes small wounds before you notice them.', gives: { healing: 0.8 } },
} satisfies Record<string, Thing>;
export type FoundId = keyof typeof FOUND;
export type GearId = keyof typeof MADE | FoundId;

export const GEAR: Record<GearId, Thing> = { ...MADE, ...FOUND };
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export const FOUND_IDS = Object.keys(FOUND) as FoundId[];
export const isGear = (id: string): id is GearId => Object.hasOwn(GEAR, id);
export const isFound = (id: GearId): id is FoundId => Object.hasOwn(FOUND, id);
export const gearName = (id: GearId): string => GEAR[id].name ?? UPG[id as UpgradeId].name;
export const gearText = (id: GearId): string => GEAR[id].text ?? UPG[id as UpgradeId].text;

/* ---------- What is owned and worn ---------- */

/** worn: the piece on each part of the body. fit: what is in its sockets. own: the found ones; the made ones are in State.upgrades. */
export type GearState = { worn: Partial<Record<ArmourSlot, GearId>>; fit: Partial<Record<ArmourSlot, GearId[]>>; own: FoundId[] };
const NONE: Readonly<GearState> = { worn: {}, fit: {}, own: [] };
const gearOf = (s: State): Readonly<GearState> => s.gear ?? NONE;
const mine = (s: State): GearState => s.gear ??= { worn: {}, fit: {}, own: [] };
export const owns = (s: State, id: GearId): boolean => isFound(id) ? gearOf(s).own.includes(id) : !!s.upgrades[id as UpgradeId];
export const wornOn = (s: State, slot: ArmourSlot): GearId | null => gearOf(s).worn[slot] ?? null;
export const fitOn = (s: State, slot: ArmourSlot): readonly GearId[] => gearOf(s).fit[slot] ?? [];
export const socketsOn = (s: State, slot: ArmourSlot): number => { const id = wornOn(s, slot); return id ? GEAR[id].sockets ?? 0 : 0; };
/** Where a component sits, or null. */
export const seatOf = (s: State, id: GearId): ArmourSlot | null => ARMOUR.find(a => fitOn(s, a).includes(id)) ?? null;
/** The set that all four pieces belong to, or null. */
export function wholeSet(s: State): SetId | null { const sets = ARMOUR.map(a => { const id = wornOn(s, a); return id && GEAR[id].set; }); return sets[0] && sets.every(x => x === sets[0]) ? sets[0] : null; }

/** Put a piece on, or take off what is there with null. Components stay in as far as there are sockets for them. Returns false when that cannot be. */
export function wear(s: State, slot: ArmourSlot, id: GearId | null): boolean {
  if (id && (GEAR[id].slot !== slot || !owns(s, id))) return false;
  const g = mine(s);
  if (id) g.worn[slot] = id; else delete g.worn[slot];
  const fits = fitOn(s, slot).slice(0, socketsOn(s, slot));
  if (fits.length) g.fit[slot] = fits; else delete g.fit[slot];
  return true;
}
/** Put a component into a socket here. It comes out of wherever it was. Full sockets give up their last one. */
export function fitIn(s: State, slot: ArmourSlot, id: GearId): boolean {
  if (GEAR[id].slot || !owns(s, id) || !socketsOn(s, slot)) return false;
  takeOff(s, id);
  mine(s).fit[slot] = [...fitOn(s, slot).slice(0, socketsOn(s, slot) - 1), id];
  return true;
}
export function takeOff(s: State, id: GearId): void {
  const slot = seatOf(s, id);
  if (!slot) return;
  const rest = fitOn(s, slot).filter(o => o !== id);
  if (rest.length) mine(s).fit[slot] = rest; else delete mine(s).fit[slot];
}
/** A new thing: it goes on by itself where nothing is in the way. Returns whether it did. */
export function gotGear(s: State, id: GearId): boolean {
  if (isFound(id) && !owns(s, id)) mine(s).own.push(id);
  const slot = GEAR[id].slot;
  if (slot) return !wornOn(s, slot) && wear(s, slot, id);
  const free = ARMOUR.find(a => fitOn(s, a).length < socketsOn(s, a));
  return !!free && !seatOf(s, id) && fitIn(s, free, id);
}

/** The pieces of armour that are on, for drawing them. */
export const piecesOn = (s: State): GearId[] => ARMOUR.flatMap(a => wornOn(s, a) ?? []);
/** What everything worn gives together. */
export function gearShares(s: State): Shares {
  const all: Shares = {}, add = (some: Shares | undefined) => { for (const k in some) all[k as Stat] = (all[k as Stat] ?? 0) + some[k as Stat]!; };
  if (!s.gear) return all;
  for (const a of ARMOUR) { const id = wornOn(s, a); if (id) add(GEAR[id].gives); for (const f of fitOn(s, a)) add(GEAR[f].gives); }
  const set = wholeSet(s);
  if (set) add(SETS[set].whole);
  return all;
}
SOURCES.gear = gearShares;

const WORDS: Record<Stat, string> = { radiation: 'less radiation', armor: 'less harm from attacks', air: 'more air', pace: 'faster on foot', load: 'more in the pack', digging: 'faster digging by hand', aim: 'steadier aim', reload: 'faster reloading', harm: 'more damage', healing: 'faster healing', stamina: 'less stamina used' };
/** Shares in words: '20% more air, 10% less radiation'. */
export const shareWords = (gives: Shares): string => (Object.keys(gives) as Stat[]).map(k => `${Math.round(gives[k]! * 100)}% ${WORDS[k]}`).join(', ');

/** Saves can come from outside. */
export function gearFits(s: State): boolean {
  const g = s.gear;
  if (g === undefined) return true;
  if (!g || !g.worn || !g.fit || !Array.isArray(g.own) || !g.own.every(id => Object.hasOwn(FOUND, id)) || new Set(g.own).size !== g.own.length) return false;
  const slots = (o: object) => Object.keys(o).every(k => (ARMOUR as readonly string[]).includes(k));
  if (!slots(g.worn) || !slots(g.fit)) return false;
  const fits = Object.values(g.fit).flat();
  return ARMOUR.every(a => { const id = g.worn[a]; return id === undefined || (isGear(id) && GEAR[id].slot === a && owns(s, id)); })
    && Object.values(g.fit).every(Array.isArray) && fits.every(id => isGear(id) && !GEAR[id].slot && owns(s, id)) && new Set(fits).size === fits.length && ARMOUR.every(a => fitOn(s, a).length <= socketsOn(s, a));
}
