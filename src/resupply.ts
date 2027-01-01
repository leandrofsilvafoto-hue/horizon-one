// New crew from the Long Patience, to take the place of those who died. They are asked for by radio, and the crew ship needs its time.
import { landingSite, type Game } from './game.ts';
import { crewOf, meetCrew, nameOf } from './people.ts';
import { isPowered } from './power.ts';
import { finished } from './state.ts';
import { RADIO } from './story.ts';
import { span } from './time.ts';

/** Seconds of real time, also while the game is closed. A guess, made to be changed after playing. */
export const RESUPPLY = { time: 2.5 * 3600, lands: 11 };
/** Once a ship stands ready for it, half of that. */
export const resupplyTime = (g: Game): number => RESUPPLY.time * (finished(g.s, 'chair') ? 0.5 : 1);

/** How many places are empty that nobody has been asked to fill. */
export const missing = (g: Game): number => Math.max(0, (g.s.fallen?.length ?? 0) - (g.s.replaced ?? 0) - (g.s.resupply?.many ?? 0));
/** Why none can be asked for right now, or ''. */
export function noResupply(g: Game): string {
  if (g.s.resupply) return 'New crew are on their way';
  if (!missing(g)) return 'Your crew is complete';
  return g.s.buildings.some(b => b.kind === 'comms' && b.built >= 1 && isPowered(g, b)) ? '' : 'Needs a communications hub with power';
}
/** Ask for as many as are missing. Returns why not, or ''. */
export function askForCrew(g: Game): string {
  const no = noResupply(g);
  if (no) return no;
  const many = missing(g), site = landingSite(g);
  g.s.resupply = { left: resupplyTime(g), many };
  // Ship two goes up to fetch them, if it stands on the port.
  if (site && site.shipDown !== false && !(g.portFlight && !g.portFlight.up)) { site.shipDown = false; g.portFlight ??= { up: true, t: 0 }; } else if (site) site.shipDown = false;
  g.events.push({ type: 'radio', text: RADIO.asked(many, span(resupplyTime(g))) }, { type: 'save' });
  return '';
}
/** One step, of any length. */
export function runResupply(g: Game, d: number): void {
  const r = g.s.resupply, site = landingSite(g);
  if (!r) return;
  const was = r.left;
  r.left -= d;
  if (site && !g.away && was > RESUPPLY.lands && r.left <= RESUPPLY.lands) g.portFlight = { up: false, t: 0 };
  if (r.left > 0) return;
  delete g.s.resupply;
  if (site) site.shipDown = true;
  if (g.away) g.portFlight = null;
  g.s.replaced = (g.s.replaced ?? 0) + r.many;
  g.s.crew += r.many;
  const had = new Set(crewOf(g));
  meetCrew(g);
  g.events.push({ type: 'radio', text: RADIO.relief(list(crewOf(g).filter(p => !had.has(p)).map(nameOf))) }, { type: 'save' });
}
const list = (all: string[]) => all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] ?? '';
