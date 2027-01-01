// The spaceport: the crew ship can be sent up to orbit and called back down.
import { landingSite, type Game } from './game.ts';
import { fromPlan, planOf } from './plans.ts';
import type { Building } from './state.ts';

/** A crew has come down, whether or not they are still alive. */
export const hasLanded = (g: Game): boolean => g.s.crew > 0 || !!g.s.fallen;
/** Where the ship stands on a pad or spaceport: the place, how high the deck is, and how big a ship it takes. */
export const berth = (site: Building) => ({ ...fromPlan(site, planOf(site)?.deck ?? { x: 0, z: 0 }), floor: planOf(site)?.floor ?? 0.5, size: site.kind === 'pad' ? 0.8 : 0.88 });
/** Seconds from high above the port to the ground, or back up. */
export const FLIGHT = 11;
/** The ship on the landing site: down, away, or on its way. t: seconds from touchdown, negative while in the air. Null when there is none to see. */
export function portShip(g: Game): { t: number } | null {
  const site = landingSite(g);
  if (!site || !hasLanded(g)) return null;
  if (g.portFlight) return { t: g.portFlight.up ? -g.portFlight.t : g.portFlight.t - FLIGHT };
  return site.shipDown === false ? null : { t: 0 };
}
/** Send the ship up if it is down, or call it down if it is away. Returns why not, or ''. */
export function callShip(g: Game): string {
  const site = landingSite(g);
  if (site?.kind !== 'spaceport') return 'The port is not finished yet';
  if (!hasLanded(g)) return 'The port is ready. Call your crew from the communications hub';
  if (g.s.resupply) return 'Ship two is on its way to fetch your new crew';
  if (g.portFlight) return g.portFlight.up ? 'The ship is still climbing' : 'The ship is on its way down';
  const up = site.shipDown !== false;
  site.shipDown = !up; // saved at once, so a game left halfway carries on with the ship arrived
  g.portFlight = { up, t: 0 };
  g.events.push({ type: 'radio', text: up ? 'Port control, ship two is lifting off. Stay behind the lights.' : 'Ship two is coming down. Keep the deck clear.' }, { type: 'save' });
  return '';
}
export function movePort(g: Game, d: number): void {
  const f = g.portFlight;
  if (!f || (f.t += d) < FLIGHT) return;
  g.portFlight = null;
  if (!f.up) g.events.push({ type: 'sound', name: 'touchdown' });
}
