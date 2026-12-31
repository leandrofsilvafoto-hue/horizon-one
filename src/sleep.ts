// Sleep: the crew's nights, and the commander's in the ship's bunk.
// Sleeping only moves the clock on Veyra. Building, smelting and digging take as long as they ever did, so a night in bed is no way around the waiting.
import { DAY, HOUR, TUNE } from './data.ts';
import type { Game } from './game.ts';
import { isPowered } from './power.ts';
import type { State } from './state.ts';

/** The commander asleep. t: seconds of play since lying down. from and to: State.time then, and at sunrise. */
export type Sleep = { t: number; from: number; to: number; dark: boolean };

/** The hour of the day on Veyra, 0 to 24. The sun is up from 6 to 18. */
export const hourOf = (s: { time: number }): number => (6 + s.time / HOUR) % 24;
const between = (h: number, from: number, to: number) => h >= from || h < to;

/** Do the crew sleep now? It is their night, and there are living quarters with power. */
export const crewAsleep = (g: Game): boolean => between(hourOf(g.s), ...TUNE.sleep.crew) && g.s.buildings.some(b => b.kind === 'habitat' && isPowered(g, b));

/** Why the commander can't go to bed now, in words for the player, or ''. */
export function sleepProblem(g: Game): string {
  if (g.s.body?.treat !== undefined) return 'You are being treated';
  return between(hourOf(g.s), TUNE.sleep.from, 5.5) ? '' : `You are not tired yet. Come back after ${TUNE.sleep.from}:00`;
}
/** Well rested, so digging goes faster. */
export const isRested = (s: State): boolean => (s.rested ?? 0) > s.time;

export const lieDown = (g: Game): Sleep => ({ t: 0, from: g.s.time, to: (Math.floor(g.s.time / DAY) + 1) * DAY + 0.25 * HOUR, dark: false });
/** How far the night has come after so many seconds in bed: slow at first, quick in the middle, slow at the end. */
export function clockAt(z: Sleep, t = z.t): number {
  const long = sleepLength(z), k = Math.min(1, Math.max(0, t / long));
  return z.from + (z.to - z.from) * k * k * (3 - 2 * k);
}
/** Seconds of play a night in bed takes: less when the night is nearly over. */
export const sleepLength = (z: Sleep): number => Math.max(6, TUNE.sleep.seconds * (z.to - z.from) / (12 * HOUR));
