// Where experience comes from: everything worth some that the commander has done, counted from the game itself.
// Nothing has to report here. Each kind of deed is a number that only grows, and whatever it grew by is paid once.
// So a save from before there was experience is paid for all of it the first time it is opened.
// Something that leaves no number behind, such as opening a crate, calls gain() in skills.ts instead.
import { everCleared } from './aliens.ts';
import { SKILL, type DepositKind } from './data.ts';
import { me, total, type Game } from './game.ts';
import { isBelow } from './mines.ts';
import { ROUND, wrap } from './maths.ts';
import { finished, levelOf, type State } from './state.ts';
import { MISSIONS } from './missions.ts';
import { stepNumber } from './story.ts';
import { TRUNK, SKILLS, gain, learned, newLearned, pointsLeft, rankOf } from './skills.ts';

const sum = (s: State, ...all: DepositKind[]) => all.reduce((n, k) => n + s.mined[k], 0);
/** name: as the skill page shows it, and as saves keep it. xp: for each one. */
export type Deed = { id: string; name: string; xp: number; count: (g: Game) => number };
/** Every number is a guess, made to be changed after playing. Names may be shared. Never rename an id. */
export const DEEDS: Deed[] = [
  { id: 'dig1', name: 'Mining', xp: 1, count: g => sum(g.s, 'iron', 'silica', 'ice', 'copper') },
  { id: 'dig2', name: 'Mining', xp: 2, count: g => sum(g.s, 'lithium') },
  { id: 'dig3', name: 'Mining', xp: 3, count: g => sum(g.s, 'titan') },
  { id: 'dig4', name: 'Mining', xp: 5, count: g => sum(g.s, 'uranium', 'iridium') },
  { id: 'build', name: 'Building', xp: 30, count: g => g.s.buildings.filter(b => b.built >= 1 && b.kind !== 'lamp').length },
  { id: 'improve', name: 'Building', xp: 60, count: g => g.s.buildings.reduce((n, b) => n + levelOf(b) - 1, 0) },
  { id: 'gear', name: 'Equipment', xp: 30, count: g => Object.keys(g.s.upgrades).length },
  { id: 'step', name: 'Missions', xp: 40, count: g => stepNumber(g.s) },
  { id: 'mission', name: 'Missions', xp: 250, count: g => MISSIONS.filter(m => finished(g.s, m.id)).length },
  { id: 'ground', name: 'Exploring', xp: 8, count: g => learned(g.s).been.length },
  { id: 'find', name: 'Exploring', xp: 3, count: g => g.found.size },
  { id: 'study', name: 'Exploring', xp: 80, count: g => g.s.missions?.studied?.length ?? 0 },
  { id: 'salvage', name: 'Salvage', xp: 60, count: g => Object.keys(g.s.loot?.left ?? {}).length },
  { id: 'package', name: 'Salvage', xp: 80, count: g => g.s.loot?.count ?? 0 },
  { id: 'storm', name: 'Storms survived', xp: 50, count: g => (g.s.big?.seen?.solar ?? 0) + (g.s.big?.seen?.dust ?? 0) },
  { id: 'kill', name: 'Fighting', xp: 12, count: g => g.s.wild?.killed ?? 0 },
  { id: 'raid', name: 'Fighting', xp: 150, count: g => g.s.wild?.raids ?? 0 },
  { id: 'burrow', name: 'Fighting', xp: 200, count: g => everCleared(g, 'burrow') },
  { id: 'nest', name: 'Fighting', xp: 50, count: g => everCleared(g, 'little') + everCleared(g, 'pod') },
  { id: 'hive', name: 'Fighting', xp: 400, count: g => everCleared(g, 'hive') },
  { id: 'boss', name: 'Fighting', xp: 600, count: g => (g.s.wild?.felled?.matriarch ?? 0) + (g.s.wild?.felled?.colossus ?? 0) },
];

/** Metres across a square of ground that counts as explored once the commander has been in it. */
const PATCH = 150, ACROSS = ROUND / PATCH;
export const PATCHES = ACROSS * ACROSS;
function explore(g: Game): void {
  const p = me(g), { been } = learned(g.s);
  if (isBelow(p)) return;
  const at = Math.floor((wrap(p.x) + ROUND / 2) / PATCH) + Math.floor((wrap(p.z) + ROUND / 2) / PATCH) * ACROSS;
  if (!been.includes(at)) been.push(at);
}

/** What mining practice had taught before there were skills: 1 at first, 5 at most. */
const oldSkill = (s: State): number => SKILL.filter(n => total(s.mined) - s.mined.stone - s.mined.sand >= n).length;

/** Pay for everything new. Returns how many levels that was worth. */
export function payDeeds(g: Game): number {
  const before = rankOf(g.s).level, l = learned(g.s);
  explore(g);
  for (const o of DEEDS) {
    const n = o.count(g), was = l.paid[o.id] ?? 0;
    if (n <= was) continue;
    gain(g, (n - was) * o.xp, o.name);
    l.paid[o.id] = n; // the most there ever was, so nothing is paid twice
  }
  return rankOf(g.s).level - before;
}

/** A save from before there were skills: the mining skill it had reached stays, as a gift, and the rest is paid in experience. */
export function startSkills(g: Game): void {
  const s = g.s;
  if (s.skills) return;
  s.skills = newLearned();
  s.skills.has = TRUNK.slice(0, oldSkill(s) - 1);
  s.skills.gift = s.skills.has.reduce((n, id) => n + SKILLS[id as keyof typeof SKILLS].cost, 0);
  if (!s.savedAt) return;
  payDeeds(g);
  const points = pointsLeft(s);
  if (points) g.events.push({ type: 'toast', text: `Everything you have done so far counts. You are a level ${rankOf(s).level} commander, with ${points} skill point${points > 1 ? 's' : ''} to spend.`, time: 10 });
}

const QUIET = 7; // seconds a new level waits, so that it does not wipe away what earned it
/** Look twice a second whether anything was earned. */
export function runSkills(g: Game, d: number): void {
  if ((g.deedTimer -= d) <= 0) {
    g.deedTimer = 0.5;
    if (payDeeds(g) > 0 && !g.rising) g.rising = QUIET;
  }
  if (!g.rising || (g.rising -= d) > 0) return;
  g.rising = 0;
  const points = pointsLeft(g.s);
  g.events.push({ type: 'toast', text: `Level ${rankOf(g.s).level}. You have ${points} skill point${points === 1 ? '' : 's'} to spend.`, time: 6 }, { type: 'sound', name: 'online' }, { type: 'save' });
}
