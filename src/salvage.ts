// Finding and opening what HELIX left on Veyra, and the care packages that come down now and then. No drawing here; the shapes are in caches.ts.
// Each holds one special thing, which is yours at once, and supplies, which have to be carried. Every number is a guess, made to be changed after playing.
import type { EventNow } from './calendar.ts';
import { ITEMS, RES, ZERO, type Cost, type Stock } from './data.ts';
import { crags } from './crags.ts';
import { me, radiusOf, type Game } from './game.ts';
import { FOUND_IDS, gotGear, owns, type FoundId } from './gear.ts';
import { HALF, distance, near, wrap, type Point } from './maths.ts';
import { isBelow, mines } from './mines.ts';
import { PLACES } from './places.ts';
import { depositSpots, groundAt } from './planet.ts';
import { SITES, siteAt, siteOf, type Drop, type Loot, type Site, type SiteId } from './sites.ts';
import { finished, stock } from './state.ts';
import type { Warning } from './storms.ts';
import { RADIO } from './story.ts';
import { seams } from './underground.ts';
import { fields } from './vents.ts';

export const DROP = {
  warn: 150, // seconds from the message until it is down
  first: [190, 300], later: [320, 680], closer: [150, 320], // metres from the ship: the first one, the others, and once the lost landers have been found
  wide: 110, sure: 55, // metres around the middle of the circle on the map, before and after that
  falls: 16, // seconds it can be seen on its way down
  pry: 6, // seconds to open anything
};
export type CacheId = SiteId | 'drop';
/** Anything that can be opened, lying where it lies now. */
export type Cache = Point & { id: CacheId; name: string; note: string; r: number; solid: Site['solid']; log: string[] };
const lootOf = (g: Game): Loot => g.s.loot ??= { seen: [], left: {}, count: 0 };
/** The last care package, once it is down. */
export const dropDown = (g: Game): Drop | null => g.s.loot?.drop?.down ? g.s.loot.drop : null;

const PACKAGE = { id: 'drop' as const, name: 'Care package', note: 'From the Long Patience, with your name on it', r: 3, solid: [[0, 0, 1.3]] as Site['solid'], log: ['The crew of the Long Patience packed this by hand. Somebody has drawn a small flag of Veyra on the inside of the lid.'] };
export const cacheOf = (g: Game, id: CacheId): Cache | null => { if (id !== 'drop') return siteOf(id); const d = dropDown(g); return d && { ...PACKAGE, x: d.x, z: d.z }; };
const all = (g: Game): Cache[] => { const d = cacheOf(g, 'drop'); return d ? [...SITES, d] : SITES; };
/** The one somebody is at, or within some metres of. */
export const cacheNear = (g: Game, at: Point, metres = 0): Cache | null => siteAt(at, metres) ?? (d => d && distance(d, at) < d.r + metres ? d : null)(cacheOf(g, 'drop'));
/** What you bump into there, where it stands on the map. */
export const cacheSolid = (c: Cache): (Point & { r: number })[] => c.solid.map(([x, z, r]) => ({ x: c.x + x, z: c.z + z, r }));
export const solidNear = (g: Game, p: Point, metres: number): (Point & { r: number })[] => all(g).filter(c => distance(c, p) < c.r + metres).flatMap(cacheSolid);

export const isOpened = (g: Game, id: CacheId): boolean => id === 'drop' ? !!dropDown(g)?.open : g.s.loot?.left[id] !== undefined;
export const isSpotted = (g: Game, id: CacheId): boolean => id === 'drop' ? !!dropDown(g)?.seen : !!g.s.loot?.seen.includes(id) || isOpened(g, id);
/** The supplies still inside, once it is open. */
export const suppliesIn = (g: Game, id: CacheId): Cost => (id === 'drop' ? g.s.loot?.drop?.left : g.s.loot?.left[id]) ?? {};
export const isEmpty = (g: Game, id: CacheId): boolean => !Object.values(suppliesIn(g, id)).some(n => n! > 0);
/** What lies inside, as a pile that things can be moved out of. */
export function pileIn(g: Game, id: CacheId): { things: Readonly<Stock>; take: (k: typeof ITEMS[number], n: number) => void } | null {
  if (!isOpened(g, id)) return null;
  const left = suppliesIn(g, id);
  return { things: stock(left), take: (k, n) => { left[k] = Math.max(0, (left[k] ?? 0) - n); } };
}

/* ---------- Finding ---------- */

/** They stand out more than a rock does, and a package blinks. */
const SIGHT = { foot: 55, rover: 85 };
/** Notice what you come near. Returns the new ones. */
export function noticeCaches(g: Game, metres = g.s.inRover ? SIGHT.rover : SIGHT.foot): Cache[] {
  if (isBelow(me(g))) return [];
  const fresh = all(g).filter(c => !isSpotted(g, c.id) && distance(c, me(g)) < metres);
  for (const c of fresh) if (c.id === 'drop') lootOf(g).drop!.seen = true; else lootOf(g).seen.push(c.id);
  return fresh;
}
/** The nearest one that a mission is looking for and nobody has seen. Its step has the name of the site. */
export const cacheSought = (g: Game, metres: number): Cache | null => all(g).filter(c => !isSpotted(g, c.id) && distance(c, me(g)) < metres && (c.id === 'drop' || Object.values(g.s.missions?.at ?? {}).includes(c.id))).sort((a, b) => distance(a, me(g)) - distance(b, me(g)))[0] ?? null;

/* ---------- Opening ---------- */

const REACH = 1.6;
/** What the large button would open here, on foot. An open one only while there is something left in it. */
export const cacheHere = (g: Game): Cache | null => { const c = isBelow(g.s) ? null : cacheNear(g, g.s, REACH); return c && !g.prying && !(isOpened(g, c.id) && isEmpty(g, c.id)) ? c : null; };
/** Start on the lock, or look inside again. */
export function openCache(g: Game, c: Cache): void {
  if (isOpened(g, c.id)) { g.events.push({ type: 'loot', cache: c.id }); return; }
  g.prying = { id: c.id, left: DROP.pry };
  g.events.push({ type: 'sound', name: 'scan' });
}
/** One step of working on the lock. It ends early when the commander walks off. */
export function runPrying(g: Game, d: number): void {
  if (!g.prying) return;
  const c = cacheOf(g, g.prying.id);
  if (!c || g.s.inRover || g.arms.out || distance(c, g.s) > c.r + REACH + 1) { g.prying = null; g.events.push({ type: 'toast', text: 'You stopped. Stay close to it' }); return; }
  if ((g.prying.left -= d) > 0) return;
  g.prying = null;
  const l = lootOf(g), site = c.id === 'drop' ? null : siteOf(c.id), gear = site ? site.gear : l.drop!.gear, fresh = gear && !owns(g.s, gear) ? gear : null;
  if (site) { l.left[site.id] = { ...site.gives }; if (!l.seen.includes(site.id)) l.seen.push(site.id); } else { l.drop!.open = l.drop!.seen = true; l.count++; }
  const worn = !!fresh && gotGear(g.s, fresh);
  g.events.push({ type: 'sound', name: 'online' }, { type: 'loot', cache: c.id, gear: fresh ?? undefined, worn }, { type: 'save' });
}

/* ---------- Care packages ---------- */

/** What only a care package can bring, and has not yet. */
export const stillToCome = (g: Game): FoundId[] => FOUND_IDS.filter(id => !owns(g.s, id) && !SITES.some(o => o.gear === id));
/** They begin with the first rover. The next one waits until this one is opened. */
export const dropReady = (g: Game): boolean => !!(g.s.upgrades.light || g.s.upgrades.rover) && (!g.s.loot?.drop || !!g.s.loot.drop.open);

const between = (from: number, to: number) => from + Math.random() * (to - from);
/** Level open ground, with nothing else on it. */
function clearAt(g: Game, p: Point): boolean {
  if (Math.abs(p.x) > HALF || Math.abs(p.z) > HALF || distance(p, ZERO) < 40 || siteAt(p, 40) || PLACES.some(o => distance(o, p) < o.r + 30) || mines.some(m => distance(m, p) < 40)) return false;
  if (fields.some(f => distance(f, p) < f.radius + 15) || crags.some(c => distance(c, p) < c.reach + 10) || seams.some(o => distance(o, p) < 14) || depositSpots.some(o => distance(o, p) < 9)) return false;
  if (g.s.buildings.some(b => distance(b, p) < radiusOf(b) + 25) || g.s.roads.some(r => distance(r.c, p) < 45) || (g.s.walls ?? []).some(w => distance(w.a, p) < 30)) return false;
  const high = [0, 1, 2, 3, 4, 5].flatMap(i => [2, 5].map(r => groundAt(p.x + Math.sin(i) * r, p.z + Math.cos(i) * r)));
  return Math.max(...high) - Math.min(...high) < 1.6;
}
function landing(g: Game): Point {
  const [from, to] = finished(g.s, 'cargo') ? DROP.closer : lootOf(g).count ? DROP.later : DROP.first;
  let p = { x: from, z: 0 };
  for (let i = 0; i < 400; i++) { const a = Math.random() * 2 * Math.PI, far = between(from, to); p = { x: wrap(Math.sin(a) * far), z: wrap(Math.cos(a) * far) }; if (clearAt(g, p)) break; }
  return p;
}
function supplies(g: Game): Cost {
  const s = g.s, armed = Object.keys(s.upgrades).some(k => k === 'pistol' || k === 'rifle' || k === 'shotgun'), n = Math.min(5, 1 + Math.floor((s.loot?.count ?? 0) / 2));
  return { circuit: 3 + 2 * n, powerCell: 1 + n, meals: 4 + 2 * n, ...(armed ? { ammo: 2 + n } : { cable: 8 }), ...(n > 2 ? { iridium: 2 * (n - 2) } : {}) };
}
const say = (g: Game, text: string): void => { g.events.push({ type: 'radio', text }); };
export function dropComes(g: Game): void {
  const l = lootOf(g), p = landing(g), wide = finished(g.s, 'cargo') ? DROP.sure : DROP.wide, a = Math.random() * 2 * Math.PI, off = wide * between(0.25, 0.7), rest = stillToCome(g);
  l.drop = { ...p, near: { x: wrap(p.x + Math.sin(a) * off), z: wrap(p.z + Math.cos(a) * off) }, wide, gear: rest.length ? rest[Math.floor(Math.random() * rest.length)] : null, left: supplies(g) };
  say(g, l.count ? RADIO.dropComes : RADIO.dropFirst);
  if (!g.away) g.events.push({ type: 'sound', name: 'caution' });
}
/** It is down. Its mission starts over, and comes on the screen until it has been opened. */
export function dropHits(g: Game): void {
  const d = g.s.loot?.drop;
  if (!d) return;
  d.down = true;
  const m = g.s.missions ??= { at: {} };
  if (m.follow && m.follow !== 'drop') d.was = m.follow;
  m.at.drop = 'fetch'; m.follow = 'drop';
  if (!g.away && !isBelow(me(g))) g.events.push({ type: 'sound', name: 'touchdown' });
}
export const dropGoes = (g: Game): void => say(g, finished(g.s, 'cargo') ? RADIO.dropDownSure : RADIO.dropDown);
export const dropWords = (g: Game, e: EventNow): Warning => ({ title: 'Care package', text: e.stage === 'warn' ? `Coming down ${wayFrom(g)} of the ship` : 'It is down. Look at your map', grave: false });
const WAYS = ['south', 'southeast', 'east', 'northeast', 'north', 'northwest', 'west', 'southwest'];
function wayFrom(g: Game): string { const d = near({ x: 0, z: 0 }, g.s.loot!.drop!.near); return WAYS[(Math.round(Math.atan2(d.x, d.z) / (Math.PI / 4)) + 8) % 8]; }
/** In words: '5 circuits, 2 power cells'. */
export const supplyWords = (c: Cost): string => ITEMS.filter(k => c[k]).map(k => `${c[k]} ${RES[k].name.toLowerCase()}`).join(', ');
