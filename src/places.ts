// Places out on Veyra where there is something to find: where they are, what is written about them, and how the commander studies them. No drawing here; the shapes are in relics.ts.
// Saves name these places, so never rename one. They were chosen on level ground, clear of ore, mines, fields and rock pillars.
import { RES, type BuildingKind, type Cost, type ItemKind } from './data.ts';
import { me, radiusOf, type Game } from './game.ts';
import { atHand, useUp } from './hands.ts';
import { distance, type Point } from './maths.ts';
import { isPowered } from './power.ts';
import type { Building } from './state.ts';

export type PlaceId = 'mat' | 'garden' | 'grove' | 'stone1' | 'stone2' | 'stone3' | 'gate' | 'camp' | 'lostRover' | 'drill';
/**
 * mission: it only means something once this mission is open. verb: what the large button says. r: metres from the middle that belong to it.
 * seconds: how long studying takes. solid: what you bump into: metres east, metres south, radius. takes: what has to be put in first. log: what you read at the end.
 */
export type Place = Point & { id: PlaceId; mission: string; name: string; verb: 'Study' | 'Listen' | 'Wake'; note: string; r: number; seconds: number; solid: [number, number, number][]; takes?: Cost; log: string[] };

/** Standing stones around the gate: a ring of nine, with a way in on the side of the landing site. */
export const RING = Array.from({ length: 9 }, (_, i) => { const a = (i + 1) / 10 * Math.PI * 2 + Math.PI / 2; return { x: Math.sin(a) * 11, z: Math.cos(a) * 11, a }; });

export const PLACES: Place[] = [
  { id: 'mat', mission: 'life', name: 'Dark mat', x: 127, z: -295, r: 5, verb: 'Study', note: 'It covers the rock like skin', seconds: 10, solid: [],
    log: ['It is not a stain. It is a living mat, a finger thick, over warm rock.', 'Where your shadow falls on it, it slowly draws together.', 'You cut a small piece. By the time the jar is closed, the gap has begun to grow shut.'] },
  { id: 'garden', mission: 'life', name: 'Stone garden', x: -221, z: 233, r: 9, verb: 'Study', note: 'Stalks of stone, all leaning one way', seconds: 14, solid: [[0, 0, 1.1], [-4.2, 2.4, 0.9], [4.4, -1.8, 0.9], [2.6, 4.8, 0.7], [-3, -4.6, 0.8]],
    log: ['Hollow stalks, turned to stone. Something tall grew here once, with its roots in water.', 'They all lean the same way, towards the sun as it stood a very long time ago.', 'One of them was bitten through. The edges of the bite are not stone. They are new.'] },
  { id: 'grove', mission: 'life', name: 'The grove', x: 16, z: 577, r: 9, verb: 'Study', note: 'It is alive, and it is glowing', seconds: 16, solid: [[0, 0, 1.3], [-5, 1.6, 1], [4.6, 3, 1], [1.8, -5.4, 0.9]],
    log: ['The same stalks as in the stone garden. These are alive.', 'They light up one after another as you walk past, and go dark behind you. It looks like a greeting. It could also be an alarm.', 'The soil around them is trodden flat, in a wide path that leads away from here. Nothing your crew wears leaves prints like that.'] },
  { id: 'stone1', mission: 'builders', name: 'First stone', x: -478, z: -362, r: 4, verb: 'Study', note: 'Too straight to be a rock', seconds: 12, solid: [[0, 0, 1.5]],
    log: ['One black stone, four times your height. There is not a scratch on it, and no dust stays on it.', 'Fine lines run down one side. Under your glove they are warm.', 'One line is longer than the others. It points out over the plain, and you would bet your air on what stands at the other end.'] },
  { id: 'stone2', mission: 'builders', name: 'Second stone', x: 702, z: 57, r: 4, verb: 'Study', note: 'The same stone, and the same lines', seconds: 12, solid: [[0, 0, 1.5]],
    log: ['The same stone, to the millimetre, halfway round the planet.', 'The lines are not writing. They are a map. You find the landing site on it, and the frozen springs, and a ring.', 'Next to your landing site there is a mark. Somebody has scratched it in with a knife: 00.'] },
  { id: 'stone3', mission: 'builders', name: 'Third stone', x: 103, z: -776, r: 4, verb: 'Study', note: 'This one has fallen', seconds: 12, solid: [[-2.4, 0, 1.4], [0, 0, 1.4], [2.4, 0, 1.4]],
    log: ['This one lies on its side. It did not fall. Something pushed it over, from below.', 'Its foot is hollow, and as cold as the springs. A channel runs down into the dark, straight towards the ice.', 'The stones were never a monument. They were holding something shut, or keeping it asleep.'] },
  { id: 'gate', mission: 'builders', name: 'The ring', x: -1189, z: -328, r: 14, verb: 'Wake', note: 'Nine stones, and a cold black eye in the middle', seconds: 20, solid: [...RING.map((o): [number, number, number] => [o.x, o.z, 1]), [0, 0, 1.7]], takes: { powerCell: 4 },
    log: ['The cells go dark at once. Then the lines fill with light, stone after stone, and the eye in the middle opens.', 'It shows a sky, but not this one. It closes in on a white world with ice from pole to pole. Nine rings are burning on it. Veyra has one.', 'Your radio clicks. Control asks what you are looking at. You have not told them that you are looking at anything.'] },
  { id: 'camp', mission: 'zero', name: 'Adeyemi’s camp', x: -413, z: -27, r: 7, verb: 'Listen', note: 'A tent, a mast and eleven years of dust', seconds: 10, solid: [[0, 0, 2.1], [4.4, 1.6, 0.7], [-3.6, 2.8, 0.8]],
    log: ['The recorder still has a little charge:', '*“Day 212. I have stopped asking when my crew is coming. I ask what the survey was for. Nobody drills for water where there is ice on the surface.”', '*“Control wants a core from the big spring in the south. They want it before they send anybody. I am taking the rover.”'] },
  { id: 'lostRover', mission: 'zero', name: 'Lost rover', x: -645, z: 73, r: 6, verb: 'Study', note: 'Stamped 00, and lying on its side', seconds: 12, solid: [[0, 0, 2.2], [2.4, 0.6, 1.6]],
    log: ['It did not roll over by accident. Three deep cuts run side by side through the door, from the outside.', 'The seat is empty. The air tank is gone, and so is the drill. She walked on, and she took the heavy things with her.', 'On the dashboard, in marker: IT COMES WHEN YOU DRILL.'] },
  { id: 'drill', mission: 'zero', name: 'Adeyemi’s drill', x: -147, z: 642, r: 7, verb: 'Listen', note: 'The cable still hangs down the hole', seconds: 14, solid: [[0, 0, 1.6], [4.8, 2.2, 1]],
    log: ['The hole goes down through forty metres of ice, and then into nothing. Your lamp does not reach the floor.', '*“Commander Adeyemi, last entry. There is a hollow under the ice, and it is warm. There are walls down there. Somebody built them, and it was not to keep us out.”', '*“Control knew. They asked me for the exact depth before I told them I had found anything. I am going down. Do not let them drill here again.”', 'Her helmet hangs on the drill, neatly, by its strap. There is no sign of her.'] },
];
const byId = new Map(PLACES.map(p => [p.id, p]));
export const placeOf = (id: PlaceId): Place => byId.get(id)!;
/** What you bump into there, where it stands on the map. */
export const solidAt = (p: Place): (Point & { r: number })[] => p.solid.map(([x, z, r]) => ({ x: p.x + x, z: p.z + z, r }));
/** The place somebody is at, or within some metres of. */
export const placeNear = (at: Point, metres = 0): Place | null => PLACES.find(p => distance(p, at) < p.r + metres) ?? null;

/** Something from a place that is examined at the base, and takes time. */
export type Lab = { at: BuildingKind; seconds: number; name: string };
export const LABS = { mats: { at: 'hydro', seconds: 30 * 60, name: 'The samples' } } satisfies Record<string, Lab>;
export type LabId = keyof typeof LABS;

/* ---------- What is known ---------- */

const notes = (g: Game) => g.s.missions ??= { at: {} };
/** Its mission is open or over, so the commander knows what to look for. */
export const means = (g: Game, p: Place): boolean => g.s.missions?.at[p.mission] !== undefined;
export const isSeen = (g: Game, id: PlaceId): boolean => !!g.s.missions?.seen?.includes(id) || isStudied(g, id);
export const isStudied = (g: Game, id: PlaceId): boolean => !!g.s.missions?.studied?.includes(id);
/** How far off a place is noticed: they stand out more than a rock does. */
const SIGHT = { foot: 55, rover: 85 };
/** Notice what you come near. Returns the new ones. */
export function notice(g: Game, metres = g.s.inRover ? SIGHT.rover : SIGHT.foot): Place[] {
  const fresh = PLACES.filter(p => means(g, p) && !isSeen(g, p.id) && distance(p, me(g)) < metres);
  for (const p of fresh) (notes(g).seen ??= []).push(p.id);
  return fresh;
}

/** The nearest place that an open mission is looking for right now and that nobody has seen. Its step has the name of the place. */
export const soughtFrom = (g: Game, metres: number): Place | null => PLACES.filter(p => g.s.missions?.at[p.mission] === p.id && !isSeen(g, p.id) && distance(p, me(g)) < metres).sort((a, b) => distance(a, me(g)) - distance(b, me(g)))[0] ?? null;

/* ---------- Studying ---------- */

/** Metres from the edge of a place, or from the solid thing in its middle, at which it can be studied. */
const REACH = 1.5;
/** What the large button would work on here, on foot. */
export const studyHere = (g: Game): Place | null => { const p = placeNear(g.s, REACH); return p && means(g, p) && !isStudied(g, p.id) && !g.study ? p : null; };
/** What a place still needs from you before it can be studied, in words, or ''. */
export function studyProblem(g: Game, p: Place): string {
  const short = (Object.entries(p.takes ?? {}) as [ItemKind, number][]).filter(([k, n]) => atHand(g, k) < n);
  return short.length ? `Needs ${short.map(([k, n]) => `${n} ${RES[k].name.toLowerCase()}`).join(' and ')}. You carry ${atHand(g, short[0][0])}` : '';
}
export function startStudy(g: Game, p: Place): string {
  const no = studyProblem(g, p);
  if (no) return no;
  g.study = { id: p.id, left: p.seconds };
  g.events.push({ type: 'sound', name: 'scan' });
  return '';
}
/** One step of looking closely. It ends early when the commander walks off. */
export function runStudy(g: Game, d: number): void {
  if (!g.study) return;
  const p = placeOf(g.study.id);
  if (g.s.inRover || g.arms.out || distance(p, g.s) > p.r + REACH + 1) { g.study = null; g.events.push({ type: 'toast', text: 'You stopped. Stay close to it' }); return; }
  if ((g.study.left -= d) > 0) return;
  g.study = null;
  if (studyProblem(g, p)) return;
  for (const [k, n] of Object.entries(p.takes ?? {}) as [ItemKind, number][]) useUp(g, k, n);
  (notes(g).studied ??= []).push(p.id);
  g.events.push({ type: 'sound', name: 'online' }, { type: 'finding', place: p.id }, { type: 'save' });
}

/* ---------- Samples at the base ---------- */

/** Seconds left of an examination, 0 when it is done, or null before it has begun. */
export const labLeft = (g: Game, id: LabId): number | null => g.s.missions?.lab?.[id] ?? null;
const canExamine = (g: Game, id: LabId) => (b: Building): boolean => b.kind === LABS[id].at && b.built >= 1 && isPowered(g, b);
/** A building with power beside the commander that could take these samples in. */
export const labHere = (g: Game, id: LabId): Building | null => g.s.inRover || labLeft(g, id) !== null ? null : g.s.buildings.find(b => canExamine(g, id)(b) && distance(b, g.s) < radiusOf(b) + 3) ?? null;
export function handIn(g: Game, id: LabId): void {
  (notes(g).lab ??= {})[id] = LABS[id].seconds;
  g.events.push({ type: 'toast', text: `${LABS[id].name} are being examined. This goes on while you do other things`, time: 5 }, { type: 'sound', name: 'place' }, { type: 'save' });
}
/** It goes on while the game is closed, as long as there is power. */
export function runLabs(g: Game, d: number): void {
  const lab = g.s.missions?.lab;
  if (lab) for (const id of Object.keys(lab) as LabId[]) if (lab[id]! > 0 && g.s.buildings.some(canExamine(g, id))) lab[id] = Math.max(0, lab[id]! - d);
}
/** Something is being examined. */
export const labsBusy = (g: Game): boolean => Object.values(g.s.missions?.lab ?? {}).some(n => n > 0);
