// Solar storms and dust storms: what they do to the commander, the crew, the sun and the base. When they come is in calendar.ts. No drawing here.
// Every number is a guess, made to be changed after playing. Times are in seconds.
import { eventNow, alarmOn, type EventNow } from './calendar.ts';
import { inside, isAboard, me, sealed, type Game } from './game.ts';
import { clamp, lerp, smooth } from './maths.ts';
import { isBelow } from './mines.ts';
import { crewOf, nameOf, outdoors } from './people.ts';
import { fallWords } from './falling.ts';
import type { Big, Person } from './state.ts';
import { RADIO, STEPS, stepNumber } from './story.ts';
import { broken, settle } from './wear.ts';

export const STORM = {
  dose: 0.035, // radiation a second for somebody in the open at the height of a strong solar storm: harmful after half a minute
  cabin: 0.5, // share that a closed cabin lets through. The radiation suit counts on top of that
  rises: 12, falls: 20, // seconds a solar storm takes to reach full strength, and to fade
  crewDose: 1 / 55, crewFades: 300, // share of what makes one of the crew ill that they take each second outside, and how long it takes to fade
  ill: 2 * 3600, // seconds in bed, also while the game is closed
  cured: 3, // times as fast with a medical center that has power
  gathers: 100, settles: 150, // seconds the dust takes to close in, and to clear
  light: 1.12, // share of the sun a dust storm of full strength takes away. Over 1: all of it, for most of the storm
  sand: 0.85, // how much sand a whole storm of full strength leaves on everything
  wind: 0.8, // how fast the commander walks in the thick of it
};
export type Warning = { title: string; text: string; grave: boolean };

/* ---------- How strong it is ---------- */

type When = { time: number; big?: Big };
/** How thick the dust is at this time, 0 to 1. Works for a time to come as well, so a forecast can know. */
export function dustAt({ time: t, big }: When): number {
  const e = big?.now;
  if (e?.kind !== 'dust' || e.end === null || t > e.end) return 0;
  return e.strength * (t < e.start ? 0.12 * smooth(e.from, e.start, t) : lerp(0.12, 1, smooth(0, STORM.gathers, t - e.start)) * smooth(0, STORM.settles, e.end - t));
}
/** How hard the sun burns down, 0 to 1. */
export function flareAt({ time: t, big }: When): number {
  const e = big?.now;
  if (e?.kind !== 'solar' || e.end === null || t < e.start || t > e.end) return 0;
  return e.strength * smooth(0, STORM.rises, t - e.start) * smooth(0, STORM.falls, e.end - t);
}
/** Share of the sunlight that gets through the dust in the air. */
export const throughAir = (s: When): number => clamp(1 - STORM.light * dustAt(s), 0, 1);

/* ---------- What it does ---------- */

/** Storms begin once there are batteries to live on, and so a base worth protecting. */
export function stormsMayCome(g: Game): boolean { return stepNumber(g.s) > STEPS.findIndex(o => o.id === 'battery'); }

/** Under a roof that holds, in the ship or down in a mine, nothing gets through. */
export const covered = (g: Game): boolean => { const b = inside(g); return isBelow(me(g)) || isAboard(g) || (!!b && b.built >= 1 && !broken(b)); };
/** Radiation a solar storm adds each second, before the suit takes its share off. */
export const stormDose = (g: Game): number => covered(g) ? 0 : STORM.dose * flareAt(g.s) * (sealed(g) ? STORM.cabin : 1);
/** Share of the walking speed the wind leaves. */
export const windPace = (g: Game): number => covered(g) ? 1 : lerp(1, STORM.wind, dustAt(g.s));

/** One step of whatever blows or burns. The crew hide by themselves while the game is closed. */
export function runStorms(g: Game, d: number): void {
  const e = g.s.big?.now, flare = flareAt(g.s);
  if (e?.kind === 'dust' && e.on) settle(g, STORM.sand * e.strength * d / (e.end! - e.start), 0.95);
  const care = crewOf(g).some(p => p.ill) && g.s.buildings.some(b => b.kind === 'medical' && !broken(b) && b.built >= 1 && g.grids.get(b.id)?.served.get(b.id)) ? STORM.cured : 1;
  for (const p of crewOf(g)) {
    if (p.ill !== undefined && (p.ill -= d * care) <= 0) { delete p.ill; delete p.wound; g.events.push({ type: 'toast', text: `${nameOf(p)} is well again`, time: 4 }); }
    if (flare && !g.away && p.ill === undefined && outdoors(g, p)) { if ((p.dose = (p.dose ?? 0) + STORM.crewDose * flare * d) >= 1) fallIll(g, p); }
    else if (p.dose && (p.dose -= d / STORM.crewFades) <= 0) delete p.dose;
  }
}
function fallIll(g: Game, p: Person): void {
  delete p.dose;
  p.ill = STORM.ill;
  g.events.push({ type: 'radio', text: RADIO.crewIll(nameOf(p)) }, { type: 'sound', name: 'alarm' }, { type: 'save' });
}

/* ---------- What is said about it ---------- */

const say = (g: Game, text: string) => g.events.push({ type: 'radio', text });
export function solarComes(g: Game): void { say(g, crewOf(g).length ? RADIO.solarComes : RADIO.solarComesAlone); g.events.push({ type: 'sound', name: 'warning' }); }
export function solarHits(g: Game): void { if (!g.away) g.events.push({ type: 'sound', name: 'warning' }); }
export function solarGoes(g: Game): void { const ill = crewOf(g).filter(p => p.ill).length; say(g, ill ? RADIO.solarGoesIll(ill) : RADIO.solarGoes); }
export function dustComes(g: Game): void { say(g, RADIO.dustComes); g.events.push({ type: 'sound', name: 'caution' }); }
export function dustHits(g: Game): void { say(g, RADIO.dustHits); }
export function dustGoes(g: Game): void { say(g, RADIO.dustGoes); }

const outside = (g: Game): number => crewOf(g).filter(p => outdoors(g, p)).length;
export function solarWords(g: Game, e: EventNow): Warning {
  const out = outside(g), people = out === 1 ? '1 of your crew is' : `${out} of your crew are`, safe = covered(g);
  const text = e.stage === 'warn'
    ? crewOf(g).length && !alarmOn(g) ? 'Sound the alarm on the ship’s flight deck' : out ? `${people} still on the way in` : safe ? 'You are safe in here' : 'Get under a roof or into a mine'
    : !safe ? 'Get under a roof, now' : out ? `${people} out in the storm${alarmOn(g) ? '' : '. Sound the alarm'}` : 'Stay inside until it is over';
  return { title: e.stage === 'warn' ? 'Solar storm coming' : 'Solar storm', text, grave: true };
}
export function dustWords(g: Game, e: EventNow): Warning {
  return e.stage === 'warn' ? { title: 'Dust storm coming', text: 'Your solar arrays will go dark. Save power', grave: true }
    : { title: 'Dust storm', text: `${Math.round(throughAir(g.s) * 100)}% of the sunlight gets through`, grave: false };
}

/** For the flight deck: what is coming, in one line. */
export function outlook(g: Game): string {
  const e = eventNow(g);
  return !e ? 'Clear' : e.kind === 'solar' ? e.stage === 'warn' ? 'Solar storm coming' : 'Solar storm' : e.kind === 'dust' ? e.stage === 'warn' ? 'Dust storm coming' : 'Dust storm' : e.kind === 'attack' ? 'Movement outside' : e.kind === 'drop' ? 'Care package coming down' : fallWords(g, e).title;
}
