// The commander's skills: levels from experience, points from levels, and the trees the points are spent on. No drawing here, and nothing about where experience comes from: see deeds.ts.
// To add a skill, add it to SKILLS. Shares that gear gives too go in `gives`, see bonus.ts. Anything else asks has(s, id) where it matters.
// Saves name skills, so never rename one.
import type { Shares } from './bonus.ts';
import type { Learned, State } from './state.ts';

export type Branch = 'mining' | 'endurance' | 'survival' | 'combat' | 'engineering';
export const BRANCHES: Record<Branch, { name: string; about: string }> = {
  mining: { name: 'Mining', about: 'Dig faster, and learn to work the rarest ores.' },
  endurance: { name: 'Endurance', about: 'Run further, breathe slower, carry more.' },
  survival: { name: 'Survival', about: 'Stand up to radiation and wounds.' },
  combat: { name: 'Combat', about: 'Hit harder, and reload faster.' },
  engineering: { name: 'Engineering', about: 'Build, make and repair in less time.' },
};
/** needs: the skill before it. cost: points. level: the commander level it takes. */
export type Skill = { branch: Branch; name: string; note: string; text: string; cost: number; level?: number; needs?: SkillId; gives?: Shares };
export type SkillId =
  | 'steady' | 'hotRock' | 'hardMetal' | 'master' | 'rich' | 'prospector'
  | 'legs' | 'wind' | 'sprint' | 'lungs' | 'back'
  | 'skin' | 'cells' | 'mend' | 'tough' | 'grip'
  | 'aim' | 'hands' | 'spare' | 'force'
  | 'foreman' | 'tuning' | 'handy' | 'driver';
export const SKILLS: Record<SkillId, Skill> = {
  steady: { branch: 'mining', name: 'Steady hands', note: 'Dig 10% faster', text: 'You dig a tenth faster, by hand and with the rover.', cost: 1 },
  hotRock: { branch: 'mining', name: 'Hot rock', note: 'Work uranium', text: 'You know how to work uranium, and dig another tenth faster. You still need the core drill and the radiation suit.', cost: 1, level: 5, needs: 'steady' },
  hardMetal: { branch: 'mining', name: 'Hard metal', note: 'Work iridium', text: 'You know how to work iridium, the hardest there is, and dig another tenth faster. You still need the core drill.', cost: 2, level: 8, needs: 'hotRock' },
  master: { branch: 'mining', name: 'Master miner', note: 'Dig 10% faster', text: 'Another tenth faster, in everything you dig.', cost: 2, level: 12, needs: 'hardMetal' },
  prospector: { branch: 'mining', name: 'Prospector', note: 'Scan 50% further', text: 'Your scan finds deposits half as far again.', cost: 1, needs: 'steady' },
  rich: { branch: 'mining', name: 'Rich seams', note: 'One unit in eight is double', text: 'You see where the ore is thickest. One unit in eight comes out double, as long as you can carry it.', cost: 2, level: 6, needs: 'prospector' },

  legs: { branch: 'endurance', name: 'Long legs', note: 'Run for longer', text: 'Running costs you a third less stamina, so you run half as long again.', cost: 1, gives: { stamina: 1 / 3 } },
  wind: { branch: 'endurance', name: 'Second wind', note: 'Catch your breath twice as fast', text: 'Your stamina comes back twice as fast.', cost: 1, level: 3, needs: 'legs' },
  sprint: { branch: 'endurance', name: 'Sprinter', note: 'Run 15% faster', text: 'You run 15% faster. Walking stays the same.', cost: 2, level: 7, needs: 'wind' },
  lungs: { branch: 'endurance', name: 'Slow breathing', note: 'Suit air lasts 20% longer', text: 'You use less air, so a full suit lasts a fifth longer.', cost: 1, level: 3, needs: 'legs', gives: { air: 0.2 } },
  back: { branch: 'endurance', name: 'Strong back', note: 'Carry 25% more', text: 'You carry a quarter more in your backpack.', cost: 2, level: 6, needs: 'lungs', gives: { load: 0.25 } },

  skin: { branch: 'survival', name: 'Thick skin', note: '20% less radiation', text: 'A fifth less radiation gets to you, from uranium and from solar storms.', cost: 1, gives: { radiation: 0.2 } },
  cells: { branch: 'survival', name: 'Hardened', note: 'Twice as long until you fall sick', text: 'You last twice as long at high radiation before you get radiation sickness.', cost: 2, level: 6, needs: 'skin' },
  mend: { branch: 'survival', name: 'Fast healer', note: 'Heal 60% faster', text: 'Your health comes back 60% faster, outside and indoors.', cost: 1, level: 3, needs: 'skin', gives: { healing: 0.6 } },
  tough: { branch: 'survival', name: 'Tough', note: 'Wounds hurt 20% less', text: 'Bites and acid take a fifth less of your health.', cost: 2, level: 6, needs: 'mend', gives: { armor: 0.2 } },
  grip: { branch: 'survival', name: 'Tight grip', note: 'Keep your backpack in a blackout', text: 'When you black out, you still have everything you carried.', cost: 2, level: 10, needs: 'cells' },

  aim: { branch: 'combat', name: 'Steady aim', note: 'Spread 30% less', text: 'Your shots stay closer together, so more of them hit from far away.', cost: 1, gives: { aim: 0.3 } },
  hands: { branch: 'combat', name: 'Quick hands', note: 'Reload 25% faster', text: 'You reload every weapon a quarter faster.', cost: 1, level: 3, needs: 'aim', gives: { reload: 0.25 } },
  spare: { branch: 'combat', name: 'Spare rounds', note: 'One reload in three is free', text: 'One reload in three does not use up a box of ammunition or a power cell.', cost: 2, level: 7, needs: 'hands' },
  force: { branch: 'combat', name: 'Weak points', note: '20% more damage', text: 'You know where to hit, and every weapon does a fifth more damage.', cost: 2, level: 6, needs: 'aim', gives: { harm: 0.2 } },

  foreman: { branch: 'engineering', name: 'Foreman', note: 'Build 15% faster', text: 'Buildings and walls go up 15% faster.', cost: 1 },
  tuning: { branch: 'engineering', name: 'Fine tuning', note: 'Machines make things 15% faster', text: 'The machines in your buildings finish everything you have them make 15% faster.', cost: 2, level: 6, needs: 'foreman' },
  handy: { branch: 'engineering', name: 'Handy', note: 'Repairs take half as long', text: 'Repairs to buildings, walls and vehicles take half as long.', cost: 1, level: 3, needs: 'foreman' },
  driver: { branch: 'engineering', name: 'Careful driver', note: 'Drive 20% further', text: 'Every vehicle goes a fifth further on one charge.', cost: 1, level: 4, needs: 'handy' },
};
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];
export const has = (s: State, id: SkillId): boolean => !!s.skills?.has.includes(id);

/** What mining practice used to teach, one after the other. */
export const TRUNK: SkillId[] = ['steady', 'hotRock', 'hardMetal', 'master'];
/** How many steps of mining are learned. Each makes digging a tenth faster. */
export const miningSteps = (s: State): number => TRUNK.filter(id => has(s, id)).length;

/** Shares from skills, for bonus.ts. */
export function skillShares(s: State): Shares {
  const all: Shares = {};
  for (const id of s.skills?.has ?? []) for (const [k, n] of Object.entries(SKILLS[id as SkillId]?.gives ?? {}) as [keyof Shares, number][]) all[k] = (all[k] ?? 0) + n;
  return all;
}

/* ---------- Experience, levels and points ---------- */

/** XP from one level to the next: 100 for the first, and 50 more each time. There is no highest level. */
export const stepXp = (level: number): number => 100 + 50 * (level - 1);
export const newLearned = (): Learned => ({ by: {}, paid: {}, has: [], gift: 0, been: [] });
export const learned = (s: State): Learned => s.skills ??= newLearned();
export const xpOf = (s: State): number => Object.values(s.skills?.by ?? {}).reduce((n, x) => n + x, 0);
/** The commander's level, what has been earned towards the next one, and how much that takes. */
export function rankOf(s: State): { level: number; into: number; of: number } {
  let level = 1, into = xpOf(s);
  while (into >= stepXp(level)) into -= stepXp(level++);
  return { level, into: Math.floor(into), of: stepXp(level) };
}
/** One point for every level after the first, and one more for every fifth. */
export const pointsAt = (level: number): number => level - 1 + Math.floor(level / 5);
const spent = (s: State): number => (s.skills?.has ?? []).reduce((n, id) => n + (SKILLS[id as SkillId]?.cost ?? 0), 0);
export const pointsLeft = (s: State): number => Math.max(0, pointsAt(rankOf(s).level) + (s.skills?.gift ?? 0) - spent(s));

/** Add experience. why: where from, as the skill page names it. */
export function gain(g: { s: State }, xp: number, why: string): void { const l = learned(g.s); if (xp > 0) l.by[why] = (l.by[why] ?? 0) + xp; }

/** Why this skill cannot be learned now, or ''. */
export function learnProblem(s: State, id: SkillId): string {
  const k = SKILLS[id], left = pointsLeft(s);
  if (has(s, id)) return 'Learned';
  if (k.needs && !has(s, k.needs)) return `Learn ${SKILLS[k.needs].name} first`;
  if (k.level && rankOf(s).level < k.level) return `Needs commander level ${k.level}`;
  return left < k.cost ? `Needs ${k.cost} skill point${k.cost > 1 ? 's' : ''}` : '';
}
/** Returns why not, or ''. */
export function learn(g: { s: State }, id: SkillId): string {
  const no = learnProblem(g.s, id);
  if (!no) learned(g.s).has.push(id);
  return no;
}
/** Get every point back, to choose again. */
export function forget(g: { s: State }): void { learned(g.s).has = []; }
