// Finding deposits. The map and the story only know what you have come close to, or picked up with a scan. No drawing here.
import { MINERALS, RES, TUNE, type DepositKind } from './data.ts';
import { hasOre, me, type Deposit, type Game } from './game.ts';
import { distance, near, type Point } from './maths.ts';
import { mines, isBelow, type Mine } from './mines.ts';
import { lookingFor } from './story.ts';
import { notice, soughtFrom } from './places.ts';
import { cacheSought, noticeCaches } from './salvage.ts';
import { finished } from './state.ts';
import { has } from './skills.ts';
import { seams } from './underground.ts';
import { fields, type Field } from './vents.ts';

/** Mines share the list with the deposits, as negative numbers. */
const mineKey = (id: number) => -1 - id;
export const mineFound = (g: Game, id: number): boolean => g.found.has(mineKey(id));
export const findMine = (g: Game, id: number): void => { g.found.add(mineKey(id)); };

/** Remember every deposit within some metres. Returns the new ones. */
function reveal(g: Game, p: Point, metres: number): Deposit[] {
  const fresh = g.deposits.filter(d => !g.found.has(d.id) && distance(d, p) < metres);
  for (const d of fresh) g.found.add(d.id);
  return fresh;
}
/** Remember every mine whose mouth lies within some metres. Returns the new ones. */
function mouths(g: Game, p: Point, metres: number): Mine[] {
  const fresh = mines.filter(m => !mineFound(g, m.id) && distance(m, p) < metres);
  for (const m of fresh) findMine(g, m.id);
  return fresh;
}
/** Remember the vents of every field within some metres of its edge. Returns the new fields. */
function smell(g: Game, p: Point, metres: number): Field[] {
  const fresh = fields.filter(f => !g.found.has(f.vents[0].id) && distance(f, p) < metres + f.radius);
  for (const v of fresh.flatMap(f => f.vents)) g.found.add(v.id);
  return fresh;
}
/** Notice what you walk or drive past. */
export function lookOut(g: Game, d: number): void {
  if ((g.sightTimer -= d) > 0) return;
  g.sightTimer = 0.25;
  reveal(g, me(g), g.s.inRover ? TUNE.sight.rover : TUNE.sight.foot);
  if (smell(g, me(g), g.s.inRover ? TUNE.smellVents.rover : TUNE.smellVents.foot).length) g.events.push({ type: 'toast', text: fields.some(f => f.kind === 'thermal' && distance(f, me(g)) < 100) ? 'Vapour ahead. The ground is warm there.' : 'Cold mist ahead. There is a frozen spring.', time: 5 }, { type: 'save' });
  for (const o of [...notice(g), ...noticeCaches(g)]) g.events.push({ type: 'toast', text: `Something ahead: ${o.name}`, time: 5 }, { type: 'save' });
  // Their lamps can be seen from further off than a rock.
  for (const m of mouths(g, me(g), g.s.inRover ? 90 : 55)) g.events.push({ type: 'toast', text: `Mine entrance ahead: ${m.name}`, time: 5 }, { type: 'save' });
}

const WAYS = ['south', 'southeast', 'east', 'northeast', 'north', 'northwest', 'west', 'southwest'];
export const wayTo = (from: Point, at: Point) => { const to = near(from, at); return WAYS[((Math.round(Math.atan2(to.x - from.x, to.z - from.z) / (Math.PI / 4)) % 8) + 8) % 8]; };
/** The nearest deposit nobody has found, of one kind or of any. */
export function trace(g: Game, kind: DepositKind | null): Deposit | null {
  const p = me(g);
  // Mines keep their own secrets.
  return g.deposits.filter(d => !g.found.has(d.id) && hasOre(d) && (!kind || d.kind === kind) && isBelow(d) === isBelow(p)).sort((a, b) => distance(a, p) - distance(b, p))[0] ?? null;
}

/** What the ground scanner picks up. */
function lookBelow(g: Game, p: Point): { found: string; trace: string } {
  const reach = g.s.inRover ? TUNE.deepScan.rover : TUNE.deepScan.foot, hidden = seams.filter(o => !g.found.has(o.id) && distance(o, p) < 1000).sort((a, b) => distance(a, p) - distance(b, p)), fresh = hidden.filter(o => distance(o, p) < reach), next = hidden[fresh.length];
  for (const o of fresh) g.found.add(o.id);
  return {
    found: fresh.length ? `Deep down: a large deposit of ${fresh.map(o => RES[o.kind].name.toLowerCase()).join(' and ')}.` : '',
    trace: !fresh.length && next ? `Something large under the ground to the ${wayTo(p, next)}, about ${Math.max(50, Math.round(distance(next, p) / 25) * 25)} m.` : '',
  };
}

/** Send out a pulse. It shows what is near on the map, and which way the closest thing further out lies. Returns the new deposits. */
export function scan(g: Game): Deposit[] {
  if (g.pulse && g.pulse.t < TUNE.scan.rest) return [];
  const p = me(g), reach = (g.s.inRover ? TUNE.scan.rover : TUNE.scan.foot) * (finished(g.s, 'builders') ? 2 : 1) * (has(g.s, 'prospector') ? 1.5 : 1), strange = [...notice(g, reach), ...noticeCaches(g, reach)], sought = soughtFrom(g, 400) ?? cacheSought(g, 400), fresh = reveal(g, p, reach), opened = mouths(g, p, reach), steam = smell(g, p, reach), want = lookingFor(g);
  g.pulse = { t: 0, x: p.x, z: p.z, reach };
  const kinds = MINERALS.filter(k => fresh.some(d => d.kind === k)).map(k => RES[k].name.toLowerCase());
  const next = !fresh.length || (want && !fresh.some(d => d.kind === want)) ? trace(g, want) ?? trace(g, null) : null;
  const far = next && Math.max(50, Math.round(distance(next, p) / 50) * 50);
  const deep = g.s.upgrades.scanner && !isBelow(p) ? lookBelow(g, p) : { found: '', trace: '' };
  const words = [strange.length ? `Found: ${strange.map(o => o.name).join(' and ')}.` : sought ? `Something that is not rock to the ${wayTo(p, sought)}, about ${Math.max(25, Math.round(distance(sought, p) / 25) * 25)} m.` : '', steam.length ? `Found a ${steam.map(f => f.kind === 'ice' ? 'frozen spring' : 'thermal field').join(' and a ')}.` : '', deep.found, opened.length ? `Found a mine: ${opened.map(m => m.name).join(' and ')}.` : '', fresh.length ? `Found ${kinds.length > 1 ? kinds.slice(0, -1).join(', ') + ' and ' : ''}${kinds.at(-1)}.` : steam.length || opened.length || deep.found || strange.length ? '' : `Nothing new within ${reach} m.`, next ? `Faint trace of ${RES[next.kind].name.toLowerCase()} to the ${wayTo(p, next)}, about ${far} m.` : '', deep.trace];
  g.events.push({ type: 'sound', name: 'scan' }, { type: 'toast', text: words.filter(Boolean).join(' '), time: 6 }, { type: 'save' });
  return fresh;
}
