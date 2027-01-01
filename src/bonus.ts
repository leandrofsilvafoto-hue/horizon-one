// What makes the commander better than a plain suit does: skills, and the gear that is worn. One place adds them up, so neither has to know about the other.
// Each source says which shares it gives now. Shares of one kind are added, never multiplied, and stop at CAP. Equipment from the workshop (UPG) is not a share and counts on top.
import type { State } from './state.ts';
import { skillShares } from './skills.ts';

/** radiation, armor: share less of it that gets through. air, pace, load, digging, healing, harm: share more. aim, reload: share less stray and waiting. stamina: share less used up. */
export type Stat = 'radiation' | 'armor' | 'air' | 'pace' | 'load' | 'digging' | 'aim' | 'reload' | 'harm' | 'healing' | 'stamina';
export type Shares = Partial<Record<Stat, number>>;
/** The most that skills and gear give together. Every number is a guess, made to be changed after playing. */
export const CAP: Record<Stat, number> = { radiation: 0.75, armor: 0.7, air: 1, pace: 0.4, load: 1, digging: 1, aim: 0.7, reload: 0.5, harm: 0.75, healing: 2, stamina: 0.75 };

/** Everything that gives shares, by name. Add a line from your own file's function: it gets the state and returns what it gives right now. */
export const SOURCES: Record<string, (s: State) => Shares> = {
  skills: skillShares,
};

/** All the shares of one kind, from 0 to its cap. */
export function bonus(s: State, stat: Stat): number {
  let all = 0;
  for (const from in SOURCES) all += SOURCES[from](s)[stat] ?? 0;
  return Math.max(0, Math.min(CAP[stat], all));
}
/** Times as much, for what gets better by growing. */
export const more = (s: State, stat: Stat): number => 1 + bonus(s, stat);
/** Times as much, for what gets better by shrinking. */
export const less = (s: State, stat: Stat): number => 1 - bonus(s, stat);
