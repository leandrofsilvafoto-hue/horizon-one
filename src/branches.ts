// How the menus are divided: kinds of buildings by what they are for, what a building makes by part, and how the things you make grow out of one another.
import { BLD, SLOTS, UPG, type BuildingKind, type SlotId, type UpgradeId } from './data.ts';
import type { Game } from './game.ts';
import { GEAR, GEAR_IDS } from './gear.ts';
import { clock } from './time.ts';
import { isUpgrade, making, makesAt, whyNot, workOf } from './jobs.ts';
import { levelOf, type Building, type MakeId } from './state.ts';
import type { NodeState, TreeNode } from './tree.ts';

/** The build menu and the Base tab list buildings under these. A new kind goes into one of them. */
export type Family = { id: string; icon: string; name: string; kinds: BuildingKind[] };
export const FAMILIES: Family[] = [
  { id: 'power', icon: 'Power', name: 'Energy', kinds: ['solar', 'battery', 'reactor'] },
  { id: 'living', icon: 'Oxygen', name: 'Life support', kinds: ['oxygen', 'habitat', 'hydro', 'medical'] },
  { id: 'mining', icon: 'Mine', name: 'Mining', kinds: ['rig', 'well', 'collector', 'quarry'] },
  { id: 'making', icon: 'Open', name: 'Production', kinds: ['foundry', 'workshop', 'depot'] },
  { id: 'control', icon: 'Control', name: 'Command', kinds: ['command', 'spaceport', 'comms', 'pad'] },
  { id: 'defense', icon: 'Fence', name: 'Defense', kinds: ['armory', 'turret', 'searchlight', 'lamp'] },
];
/** The same, with only these kinds in them and nothing empty. */
export const familiesOf = (kinds: BuildingKind[]): Family[] => FAMILIES.map(f => ({ ...f, kinds: f.kinds.filter(k => kinds.includes(k)) })).filter(f => f.kinds.length);

/**
 * One part of what a building makes. things: what its list shows. Everything that needs one of them, now or through something else, belongs to that one and stands in its tree.
 * whole: one tree for the whole part, with no list beside it. levels: the columns of the tree are the levels of the building.
 */
export type Part = { id: string; icon: string; name: string; things: MakeId[]; whole?: true; levels?: true };
const PARTS: Partial<Record<BuildingKind, Part[]>> = {
  depot: [{ id: 'vehicles', icon: 'Rover', name: 'Vehicles', things: ['light', 'rover', 'digger'] }],
  workshop: [
    { id: 'gear', icon: 'pack', name: 'Your equipment', things: ['drill', 'pack', 'tank', 'shield', 'scanner'], whole: true },
    { id: 'kit', icon: 'component', name: 'Suit components', things: ['leadWeave', 'ceramic', 'rebreather', 'loadFrame', 'steadyGrip', 'kneeServo'] },
    { id: 'goods', icon: 'Load', name: 'Components', things: ['circuit', 'powerCell'] },
    { id: 'vehicles', icon: 'Rover', name: 'Vehicles', things: ['light'] },
  ],
  armory: [{ id: 'weapons', icon: 'primary', name: 'Weapons', things: ['pistol', 'shotgun', 'rifle', 'plasma'], whole: true, levels: true }, { id: 'armor', icon: 'suit', name: 'Armor', things: ['guardHead', 'guardChest', 'guardArms', 'guardLegs'], whole: true, levels: true }, { id: 'goods', icon: 'Load', name: 'Ammunition', things: ['ammo'] }],
  foundry: [{ id: 'metal', icon: 'Mine', name: 'Metal', things: ['ironBar', 'titanBar', 'cable'] }, { id: 'glass', icon: 'Load', name: 'Glass', things: ['glass', 'sandGlass'] }],
};
/** What things in a tree need, when it is not the thing that their rule names. */
const parentOf = (id: MakeId): MakeId | undefined => id === 'spare' ? 'rover' : isUpgrade(id) ? UPG[id].needs : undefined;
const ALL = Object.keys(UPG) as UpgradeId[];
/** A thing and everything that grows out of it, wherever it is made. */
export function family(id: MakeId): MakeId[] { return [id, ...([...ALL, 'spare'] as MakeId[]).filter(k => parentOf(k) === id).sort((a, b) => +(a === 'spare') - +(b === 'spare') || (making(a).level ?? 1) - (making(b).level ?? 1)).flatMap(family)]; }
/** The parts of a building. Whatever no part names gets one of its own, so nothing new can go missing. */
export function partsOf(kind: BuildingKind): Part[] {
  const named = PARTS[kind] ?? [], known = new Set(named.flatMap(p => p.things.flatMap(family))), rest = makesAt(kind).filter(id => !known.has(id));
  return rest.length ? [...named, { id: 'more', icon: 'Open', name: named.length ? 'More' : 'Make', things: rest.filter(id => !rest.includes(parentOf(id)!)) }] : named;
}
export const partWith = (kind: BuildingKind, id: MakeId): Part | undefined => partsOf(kind).find(p => p.things.some(t => family(t).includes(id)));

/** What you start with, at the root of each branch of the equipment. */
const FIRST: Partial<Record<UpgradeId, { id: string; slot?: SlotId; name: string; text: string }>> = {
  ...Object.fromEntries((Object.keys(SLOTS) as SlotId[]).filter(s => SLOTS[s].upgrade).map(s => [SLOTS[s].upgrade!, { id: `own-${s}`, slot: s, name: SLOTS[s].name, text: SLOTS[s].text }])),
  scanner: { id: 'own-scanner', name: 'Scanner', text: 'Shows deposits on the ground around you. You have it from the start.' },
};
export const firstOf = (id: string) => Object.values(FIRST).find(f => f.id === id);
/** Symbols for things that are not goods. */
export const ICONS: Partial<Record<MakeId, string>> = { ...Object.fromEntries(GEAR_IDS.map(id => [id, GEAR[id].slot ?? 'component'])), drill: 'tool', core: 'tool', arm: 'Mine', pack: 'pack', tank: 'air', shield: 'suit', scanner: 'Scan', rack: 'Cargo', cell: 'Power', rover: 'Rover', light: 'Rover', spare: 'Rover', digger: 'Dig', cannon: 'cannon', siege: 'cannon', pistol: 'pistol', shotgun: 'shotgun', rifle: 'rifle', plasma: 'plasma' };
const place = (kind: BuildingKind) => BLD[kind].name.toLowerCase().replace('vehicle ', '');

/** How one thing stands in this building, in a word or two. */
export function standing(g: Game, b: Building, id: MakeId): { state: NodeState; note: string; share?: number } {
  const m = making(id, levelOf(b)), home = m.at === b.kind, work = workOf(g, b), no = whyNot(g, b, id);
  if (isUpgrade(id) && g.s.upgrades[id] || no === 'Already done') return { state: 'have', note: 'Made' };
  if (work.job?.make === id && !work.problem) return { state: 'now', note: `${clock(Math.ceil(work.left))} left`, share: work.share };
  if (b.jobs.some(j => j.make === id)) return { state: 'open', note: 'On the list' };
  if (m.needs && !g.s.upgrades[m.needs]) return { state: 'shut', note: `After the ${UPG[m.needs].name.toLowerCase()}` };
  if (!home) return { state: 'shut', note: `Made at the ${place(m.at)}` };
  if (m.level && levelOf(b) < m.level) return { state: 'shut', note: `Level ${m.level} ${place(b.kind)}` };
  return no === '' ? { state: 'ready', note: 'Ready to make' } : no === 'Bring the materials first' ? { state: 'open', note: 'Needs materials' } : { state: 'shut', note: no.split('. ')[0] };
}

/** The tree of a part, or of one thing in it. */
export function branchesOf(g: Game, b: Building, part: Part, of?: MakeId): TreeNode[] {
  const roots = part.whole || !of ? part.things : part.things.filter(t => family(t).includes(of));
  return roots.flatMap(root => {
    const first = part.id === 'gear' && isUpgrade(root) ? FIRST[root] : undefined;
    const nodes = family(root).map((id): TreeNode => ({ id, name: making(id).name, icon: ICONS[id], ...standing(g, b, id), needs: id === root ? first?.id : parentOf(id), col: part.levels ? (making(id).level ?? 1) - 1 : undefined }));
    return first ? [{ id: first.id, name: first.name, note: 'From the start', state: 'have' as const, icon: ICONS[root] }, ...nodes] : nodes;
  });
}
