// The big events that can come over the base, one at a time: storms, and attacks. This says when one comes, how long the warning lasts and when it is over.
// What an event does is in its own file: storms.ts, falling.ts. To add one, give it a line in KINDS.
// Everything counts in State.time, the clock on Veyra, so a night in bed or a closed game lets a storm blow over. Every number is a guess, made to be changed after playing.
import { DAY } from './data.ts';
import type { Game } from './game.ts';
import { inTreatment } from './body.ts';
import { dustComes, dustGoes, solarComes, solarGoes, solarHits, stormsMayCome, type Warning, dustWords, solarWords, dustHits } from './storms.ts';
import { DROP, dropComes, dropGoes, dropHits, dropReady, dropWords } from './salvage.ts';
import { fallWords, fallsGo, fallsHit, fallsMayCome, metalComes, meteorsCome } from './falling.ts';
import { raidComes, raidGoes, raidHits, raidMayCome, raidWords } from './aliens.ts';
import type { Big, BigKind } from './state.ts';

export const CALENDAR = {
  first: 0.35 * DAY, // from the moment something may come until the first one does
  calm: [0.9 * DAY, 1.8 * DAY] as [number, number], // from the end of one to the warning of the next
  back: 240, // no sooner than this after the game is opened again
};

/**
 * ready: may it come now? often: how likely it is next to the others. warn: seconds of warning. lasts: seconds, or null when something else calls endEvent.
 * wakes: gets the commander out of bed. waits: stands still while the game is closed.
 * shelter: everybody has to get inside, so the marker shows the way to the alarm.
 * calm: how long it stays calm afterwards, when that is not CALENDAR.calm.
 * comes, hits, goes: what happens at the warning, the beginning and the end. words: what the panel on the screen says.
 */
type Kind = {
  ready: (g: Game) => boolean; often: number; warn: number; lasts: () => number | null; wakes?: true; waits?: true; calm?: [number, number]; shelter?: true;
  comes?: (g: Game) => void; hits?: (g: Game) => void; goes?: (g: Game) => void; words: (g: Game, e: EventNow) => Warning;
};
const between = (from: number, to: number) => from + Math.random() * (to - from);
export const KINDS: Partial<Record<BigKind, Kind>> = {
  solar: { ready: stormsMayCome, often: 1, warn: 240, lasts: () => between(150, 210), wakes: true, shelter: true, comes: solarComes, hits: solarHits, goes: solarGoes, words: solarWords },
  dust: { ready: stormsMayCome, often: 1, warn: 180, lasts: () => between(0.8 * DAY, 1.3 * DAY), comes: dustComes, hits: dustHits, goes: dustGoes, words: dustWords },
  // Good news, and no danger, so something else may follow soon.
  drop: { ready: dropReady, often: 1.3, warn: DROP.warn, lasts: () => 20, calm: [0.3 * DAY, 0.7 * DAY], comes: dropComes, hits: dropHits, goes: dropGoes, words: dropWords },
  meteors: { ready: fallsMayCome, often: 0.8, warn: 180, lasts: () => between(80, 130), wakes: true, shelter: true, comes: meteorsCome, hits: fallsHit, goes: fallsGo, words: fallWords },
  metal: { ready: fallsMayCome, often: 0.7, warn: 180, lasts: () => between(150, 240), wakes: true, shelter: true, comes: metalComes, hits: fallsHit, goes: fallsGo, words: fallWords },
  attack: { ready: raidMayCome, often: 1.1, warn: 100, lasts: () => null, wakes: true, waits: true, comes: raidComes, hits: raidHits, goes: raidGoes, words: raidWords },
};

/** stage: only warned of, or on. left: seconds to the next stage, or null when nobody knows. share: how far through this stage it is, 0 to 1. */
export type EventNow = { kind: BigKind; stage: 'warn' | 'on'; left: number | null; share: number; strength: number };
export function eventNow(g: Pick<Game, 's'>): EventNow | null {
  const e = g.s.big?.now, t = g.s.time;
  if (!e) return null;
  if (!e.on) return { kind: e.kind, stage: 'warn', left: Math.max(0, e.start - t), share: Math.min(1, (t - e.from) / (e.start - e.from || 1)), strength: e.strength };
  return { kind: e.kind, stage: 'on', left: e.end === null ? null : Math.max(0, e.end - t), share: e.end === null ? 0 : Math.min(1, (t - e.start) / (e.end - e.start || 1)), strength: e.strength };
}
const bigOf = (g: Game): Big => g.s.big ??= {};
/** How many of one kind the base has lived through. */
export const eventsSeen = (g: Game, kind: BigKind): number => g.s.big?.seen?.[kind] ?? 0;

/** May something big begin now? Not on top of another, and not while the commander can do nothing about it. */
export const mayBegin = (g: Game): boolean => !g.s.big?.now && !g.cutscene && !g.away && !inTreatment(g);

/** Begin with the warning. Returns false when there is no room for it. */
export function beginEvent(g: Game, kind: BigKind, { warn = KINDS[kind]!.warn, lasts = KINDS[kind]!.lasts(), strength = between(0.7, 1) }: { warn?: number; lasts?: number | null; strength?: number } = {}): boolean {
  if (!mayBegin(g)) return false;
  const t = g.s.time;
  bigOf(g).now = { kind, from: t, start: t + warn, end: lasts === null ? null : t + warn + lasts, strength };
  KINDS[kind]!.comes?.(g);
  g.events.push({ type: 'save' });
  return true;
}
/** It is over: everybody may come out, and it stays calm for a while. */
export function endEvent(g: Game): void {
  const big = bigOf(g), e = big.now;
  if (!e) return;
  delete big.now;
  (big.seen ??= {})[e.kind] = eventsSeen(g, e.kind) + 1;
  big.next = g.s.time + between(...KINDS[e.kind]?.calm ?? CALENDAR.calm);
  KINDS[e.kind]?.goes?.(g);
  if (big.alarm) { delete big.alarm; if (!g.away) g.events.push({ type: 'sound', name: 'allClear' }); }
  g.events.push({ type: 'save' });
}

/** One step, of any length. wake: gets the commander out of bed. */
export function runCalendar(g: Game, d: number, wake: () => void): void {
  const big = bigOf(g), e = big.now, t = g.s.time;
  if (e) {
    const kind = KINDS[e.kind];
    if (!kind) { delete big.now; return; } // from a newer version of the game
    if (g.away && kind.waits) { e.from += d; e.start += d; if (e.end !== null) e.end += d; return; }
    if (!e.on && t >= e.start) { e.on = true; kind.hits?.(g); if (kind.wakes) wake(); g.events.push({ type: 'save' }); }
    if (e.end !== null && t >= e.end) endEvent(g);
    return;
  }
  if (!mayBegin(g)) return;
  const can = (Object.keys(KINDS) as BigKind[]).filter(k => KINDS[k]!.ready(g));
  if (!can.length) return;
  big.next ??= t + CALENDAR.first;
  if (t < big.next) return;
  // The same kind twice in a row is less likely.
  const weigh = (k: BigKind) => KINDS[k]!.often * (big.last === k ? 0.35 : 1);
  let pick = Math.random() * can.reduce((n, k) => n + weigh(k), 0), kind = can[0];
  for (const k of can) { kind = k; if ((pick -= weigh(k)) <= 0) break; }
  big.last = kind;
  if (beginEvent(g, kind) && KINDS[kind]!.wakes) wake();
}
/** The game was closed for a while. Nothing new comes right away. */
export function afterAway(g: Game): void {
  const big = g.s.big;
  if (big?.next !== undefined) big.next = Math.max(big.next, g.s.time + CALENDAR.back);
}

/* ---------- The base alarm ---------- */

export const alarmOn = (g: Game): boolean => !!g.s.big?.alarm;
/** Sound the alarm from the flight deck, or stop it. While it sounds the crew stay inside, see hides in people.ts. */
export function soundAlarm(g: Game, on: boolean): void {
  if (on === alarmOn(g)) return;
  if (on) bigOf(g).alarm = true; else delete g.s.big!.alarm;
  g.events.push({ type: 'sound', name: on ? 'lever' : 'allClear' }, { type: 'save' });
}
