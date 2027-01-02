// What comes down from the sky: showers of meteorites, and rain of molten metal. What they do to the commander, the crew and the base. When they come is in calendar.ts. No drawing here.
// Every number is a guess, made to be changed after playing. Times are in seconds.
import { eventNow, alarmOn, type EventNow } from './calendar.ts';
import { hurt } from './body.ts';
import { me, sealed, type Game } from './game.ts';
import { clamp, distance, smooth, type Point } from './maths.ts';
import { isBelow } from './mines.ts';
import { crewOf, nameOf, outdoors } from './people.ts';
import { roomAt } from './plans.ts';
import type { Person } from './state.ts';
import { RADIO, STEPS, stepNumber } from './story.ts';
import { covered, type Warning } from './storms.ts';
import { about, harmOf, isBuilding, isVehicle, strike, things } from './wear.ts';

export const FALLING = {
  every: 1.15, // seconds between two meteorites at the height of a strong shower
  reach: 95, // metres around the base, or around the commander when they are further out, in which they land
  close: 0.16, falls: 13, // share of them that come down this close to a commander in the open
  drops: 2.8, // seconds from the first light in the sky to the impact: time to run out of the ring on the ground
  size: [2.2, 5] as [number, number], // metres around the impact in which it does harm
  blow: 26, // points of damage in the middle of the largest. See strength in wear.ts
  wound: 0.62, // health it takes from a commander right under it
  cabin: 0.3, // share of that which a closed cabin lets through. The rover takes the rest
  scars: 40, // craters that stay to be seen
  rises: 15, // seconds the metal rain takes to reach full strength, and to stop
  burns: 1 / 32, // health a second in the open, in the thick of it
  burnsCabin: 0.12, // share of that in a closed cabin
  pits: 0.08, pitsSun: 0.15, pitsTop: 0.5, pitsTopSun: 0.7, // damage a whole rain does to everything outside, to solar arrays, and never beyond this
  crew: 1 / 26, // share of a wound that one of the crew takes each second in the rain
  mends: 1.5 * 3600, // seconds a wounded one of the crew stays in bed
};
/** A meteorite on its way down. left: seconds to go. */
export type Fall = Point & { size: number; left: number; quiet?: true }; // quiet: no ring on the ground, on the cover of the game
/** Where one came down, for the crater. */
export type Scar = [x: number, z: number, size: number];

/** They wait until there is a base with a garden to lose, well after the first storms. */
export function fallsMayCome(g: Game): boolean { return stepNumber(g.s) > STEPS.findIndex(o => o.id === 'hydro'); }

/** How hard it rains metal, 0 to 1. */
export function metalAt({ time: t, big }: Game['s']): number {
  const e = big?.now;
  if (e?.kind !== 'metal' || e.end === null || t < e.start || t > e.end) return 0;
  return e.strength * smooth(0, FALLING.rises, t - e.start) * smooth(0, FALLING.rises, e.end - t);
}
/** How thick the meteorites fall, 0 to 1. Ends a little early, so that the last one is down in time. */
export function showerAt({ time: t, big }: Game['s']): number {
  const e = big?.now;
  if (e?.kind !== 'meteors' || e.end === null || t < e.start || t > e.end - FALLING.drops - 1) return 0;
  return e.strength * smooth(-6, 14, t - e.start);
}

/* ---------- What it does ---------- */

/** One step. While the game is closed it blows over without harm. */
export function runFalling(g: Game, d: number): void {
  if (g.away) { g.falls = []; return; }
  const thick = showerAt(g.s), rain = metalAt(g.s);
  if (thick && Math.random() < d * thick / FALLING.every) g.falls.push(aim(g));
  for (const f of g.falls) if ((f.left -= d) <= 0) impact(g, f);
  if (g.falls.length) g.falls = g.falls.filter(f => f.left > 0);
  if (!rain) return;
  if (!covered(g)) hurt(g, FALLING.burns * rain * (sealed(g) ? FALLING.burnsCabin : 1) * d, 'wound');
  for (const p of crewOf(g)) if (p.ill === undefined && outdoors(g, p)) wound(g, p, FALLING.crew * rain * d);
  // The damage is counted once a second, which is often enough.
  if (Math.floor(g.s.time) === Math.floor(g.s.time - d)) return;
  const e = g.s.big!.now!, long = e.end! - e.start;
  for (const t of things(g)) {
    const sun = isBuilding(t) && t.kind === 'solar';
    if (harmOf(t) >= (sun ? FALLING.pitsTopSun : FALLING.pitsTop) || (isVehicle(t) && (isBelow(t) || roomAt(g.s.buildings, t)))) continue;
    strike(g, t, about(t).strength * (sun ? FALLING.pitsSun : FALLING.pits) * rain / long);
  }
}

/** Where the next one comes down. */
function aim(g: Game): Fall {
  const p = me(g), home = { x: 0, z: 0 }, near = !isBelow(p) && !covered(g) && Math.random() < FALLING.close, mid = near ? p : isBelow(p) || distance(p, home) < 130 || Math.random() < 0.4 ? home : p;
  const far = Math.sqrt(Math.random()) * (near ? FALLING.falls : FALLING.reach), a = Math.random() * 2 * Math.PI, [small, large] = FALLING.size;
  return { x: mid.x + Math.sin(a) * far, z: mid.z + Math.cos(a) * far, size: small + (large - small) * Math.random() ** 2, left: FALLING.drops };
}
/** How much of the blow arrives, from 1 in the middle to 0 at the edge. */
const share = (f: Fall, gap: number): number => clamp(1.25 - Math.max(0, gap) / f.size, 0, 1);

export function impact(g: Game, f: Fall): void {
  const large = f.size / FALLING.size[1], p = me(g);
  let roof = false;
  for (const t of things(g)) {
    const o = about(t), gap = distance(o.at, f) - o.reach;
    if (gap > f.size || (isVehicle(t) && (isBelow(t) || roomAt(g.s.buildings, t)))) continue;
    if (isBuilding(t) && gap < 0) roof = true;
    strike(g, t, FALLING.blow * large * share(f, gap));
  }
  if (!covered(g) && !isBelow(p)) { const s = share(f, distance(p, f)); if (s) hurt(g, FALLING.wound * Math.sqrt(large) * s * (sealed(g) ? FALLING.cabin : 1), 'wound'); }
  for (const c of crewOf(g)) if (c.ill === undefined && outdoors(g, c) && distance(c, f) < f.size) wound(g, c, 1);
  if (!roof) (g.s.scars = [...(g.s.scars ?? []), [f.x, f.z, f.size] as Scar].slice(-FALLING.scars));
  g.events.push({ type: 'impact', x: f.x, z: f.z, size: f.size });
}
/** One of the crew is hit. amount: 1 is enough for a bed. Uses the count that a solar storm uses, since nobody meets both at once. */
function wound(g: Game, p: Person, amount: number): void {
  if ((p.dose = (p.dose ?? 0) + amount) < 1) return;
  delete p.dose;
  p.ill = FALLING.mends; p.wound = true;
  g.events.push({ type: 'radio', text: RADIO.crewHit(nameOf(p)) }, { type: 'sound', name: 'alarm' }, { type: 'save' });
}

/* ---------- What is said about it ---------- */

const say = (g: Game, text: string) => g.events.push({ type: 'radio', text });
const comes = (g: Game, text: string) => { say(g, text + (crewOf(g).length ? RADIO.soundIt : RADIO.hideAlone)); g.events.push({ type: 'sound', name: 'warning' }); };
export function meteorsCome(g: Game): void { comes(g, RADIO.meteorsCome); }
export function metalComes(g: Game): void { comes(g, RADIO.metalComes); }
export function fallsHit(g: Game): void { if (!g.away) g.events.push({ type: 'sound', name: 'warning' }); }
export function fallsGo(g: Game): void {
  g.falls = [];
  const bad = things(g).filter(t => harmOf(t) >= 0.4).length;
  say(g, bad ? RADIO.fallsGoBad(bad) : RADIO.fallsGo);
}

export function fallWords(g: Game, e: EventNow): Warning {
  const out = crewOf(g).filter(p => outdoors(g, p)).length, people = out === 1 ? '1 of your crew is' : `${out} of your crew are`, safe = covered(g), name = e.kind === 'metal' ? 'Metal rain' : 'Meteorites';
  const text = e.stage === 'warn'
    ? crewOf(g).length && !alarmOn(g) ? 'Sound the alarm on the ship’s flight deck' : out ? `${people} still on the way in` : safe ? 'You are safe in here' : 'Get under a roof or into a mine'
    : !safe ? e.kind === 'metal' ? 'Get under a roof, now' : 'Stay out of the rings on the ground' : out ? `${people} out there${alarmOn(g) ? '' : '. Sound the alarm'}` : 'Stay inside until it is over';
  return { title: e.stage === 'warn' ? `${name} coming` : name, text, grave: true };
}
export const falling = (g: Game): boolean => { const e = eventNow(g); return e?.stage === 'on' && (e.kind === 'meteors' || e.kind === 'metal'); };
