// Turrets, searchlights and base lights: what they see, whom they follow, when they fire, and when they are lit. Drawing is in guard.ts.
import { BLD, CREW, GAIN, TUNE, isPost } from './data.ts';
import { sunHeight, type Game, type Gun } from './game.ts';
import { angleBetween, clamp, distance, near } from './maths.ts';
import { groundAt } from './planet.ts';
import { gridOf, isPowered } from './power.ts';
import { levelOf, type Building } from './state.ts';
import { canHit, strike, type Mark } from './weapons.ts';

const { atan2, abs, min, max, sin, cos, hypot } = Math;
/** Metres above the ground: the pivot of the gun, and of the beam. */
export const GUN = { up: 4.35, light: 6.9 };
const OUT = 2; // metres from the middle of a post to where nothing of it is in the way
/** Dark enough for lamps. They come on a little before the sun is down. */
export const isDark = (s: { time: number }): boolean => sunHeight(s) < 0.12;
/** Close enough to the magnetic field of something with power. */
export function inField(g: Game, b: Building): boolean {
  if (hypot(b.x, b.z) - 6 < TUNE.lampReach) return true;
  return g.s.buildings.some(o => !isPost(o.kind) && distance(o, b) - BLD[o.kind].radius < TUNE.lampReach && isPowered(g, o) && live(g, o));
}
const live = (g: Game, o: Building) => { const l = gridOf(g, o.id); return l.made > 0 || l.stored > 0; };

/** Does this post draw its extra power now? Not known for anything else. */
export const postWorks = (g: Game, b: Building): boolean => b.kind === 'searchlight' ? b.built >= 1 && isDark(g.s) : b.kind === 'turret' && g.guns.get(b.id)?.mark != null;
export const gunRange = (g: Game, b: Building): number => (b.kind === 'turret' ? GAIN.range[levelOf(b) - 1] : TUNE.beam) * (g.manned.has(b.id) ? CREW.manned.range : 1);
export const gunRate = (g: Game, b: Building): number => GAIN.shots[levelOf(b) - 1] * (g.manned.has(b.id) ? CREW.manned.shots : 1);
/** The nearest thing it can see. Practice drones belong to the commander. The shot leaves outside its own walls. */
function pick(g: Game, b: Building, up: number): Mark | null {
  const range = gunRange(g, b), base = groundAt(b.x, b.z) + up;
  const all = g.marks.filter(m => m.kind !== 'drone' && !(m.armour && b.kind === 'turret') && distance(b, m) < range).sort((p, q) => distance(b, p) - distance(b, q));
  return all.find(m => { const at = near(b, m), far = distance(b, m) || 1, out = min(OUT, far * 0.8); return canHit(g, { x: b.x + (at.x - b.x) / far * out, z: b.z + (at.z - b.z) / far * out, up: base }, m, range); }) ?? null;
}
/** It looks around a few times a second, and in between keeps its eye on the same one. */
function look(g: Game, b: Building, o: Gun, up: number, d: number): Mark | null {
  const same = g.marks.find(m => m.id === o.mark);
  if ((o.look -= d) > 0 && same) return same;
  if (o.look > 0) return null;
  o.look = 0.2;
  return pick(g, b, up);
}
const fresh = (b: Building): Gun => ({ look: 0, yaw: b.angle, pitch: 0, mark: null, cool: 0, shots: 0, since: 99 });
export const gunOf = (g: Game, b: Building): Gun => { let o = g.guns.get(b.id); if (!o) g.guns.set(b.id, o = fresh(b)); return o; };

/** One small step of play. Nothing here happens while the game is closed. */
export function runPosts(g: Game, d: number): void {
  if (trial) runTrial(g, d);
  if ((g.litTimer -= d) <= 0) {
    g.litTimer = 0.5;
    g.lit = new Set(isDark(g.s) ? g.s.buildings.filter(b => b.kind === 'lamp' && b.built >= 1 && inField(g, b)).map(b => b.id) : []);
  }
  for (const b of g.s.buildings) {
    if ((b.kind !== 'turret' && b.kind !== 'searchlight') || b.built < 1) continue;
    const o = gunOf(g, b), gun = b.kind === 'turret', up = gun ? GUN.up : GUN.light, on = isPowered(g, b) && (gun || isDark(g.s)), m = on && g.marks.length ? look(g, b, o, up, d) : null;
    o.mark = m?.id ?? null;
    o.since += d;
    o.cool = max(0, o.cool - d);
    if (!on) { o.pitch += (0.35 - o.pitch) * min(1, d * 1.5); continue; } // without power its nose hangs down
    let yaw = b.angle + sin(g.s.time * (gun ? 0.16 : 0.13) + b.id * 2.4) * (gun ? 1.1 : 1.5), pitch = gun ? 0.04 : 0.19;
    if (m) { const at = near(b, m), flat = distance(b, m); yaw = atan2(at.x - b.x, at.z - b.z); pitch = -atan2(groundAt(m.x, m.z) + m.up - groundAt(b.x, b.z) - up, flat); }
    const most = (m ? 2.6 : 0.5) * d, off = angleBetween(o.yaw, yaw);
    o.yaw += clamp(off, -most, most);
    o.pitch += clamp(pitch - o.pitch, -most, most);
    if (!gun || !m || o.cool > 0 || abs(off) > 0.06 || abs(pitch - o.pitch) > 0.08) continue;
    o.cool = 1 / gunRate(g, b);
    o.since = 0;
    g.events.push({ type: 'fire', gun: b.id, barrel: o.shots++, to: { x: m.x, z: m.z, up: m.up } });
    g.events.push({ type: 'soundAt', name: 'turret', x: b.x, z: b.z });
    strike(g, m, GAIN.hit[levelOf(b) - 1]);
  }
}
/** What a post is up to, in a few words. */
export function postText(g: Game, b: Building): string {
  if (b.kind === 'lamp') return !inField(g, b) ? `No building with power within ${TUNE.lampReach} m` : isDark(g.s) ? 'On' : 'Comes on after dark';
  const o = g.guns.get(b.id), who = g.manned.has(b.id) ? ', with your crew at it' : '';
  if (b.kind === 'searchlight' && !isDark(g.s)) return 'Comes on after dark' + who;
  return (o?.mark != null ? b.kind === 'turret' ? 'Firing' : 'Following something' : b.kind === 'turret' ? 'Keeping watch' : 'Sweeping the ground') + who;
}

/* ---------- Trying them out ---------- */

/** A target that flies around a turret for a while, to see it work. Nothing of it is saved. */
let trial: { game: Game; mark: Mark; x: number; z: number; t: number } | null = null;
const TRIAL = { seconds: 14, health: 90 };
/** Returns why not, or ''. */
export function startTrial(g: Game, b: Building): string {
  if (trial?.game === g) return 'A target is in the air already';
  if (!isPowered(g, b)) return 'It has no power';
  const mark: Mark = { id: -b.id, kind: 'target', x: b.x + sin(b.angle) * 30, z: b.z + cos(b.angle) * 30, up: 9, r: 0.6, health: TRIAL.health, whole: TRIAL.health };
  trial = { game: g, mark, x: b.x, z: b.z, t: 0 };
  g.marks.push(mark);
  g.events.push({ type: 'toast', text: 'Target in the air.' }, { type: 'sound', name: 'online' });
  return '';
}
function runTrial(g: Game, d: number): void {
  const o = trial!, m = o.mark;
  o.t += d;
  if (o.game !== g || o.t > TRIAL.seconds || !g.marks.includes(m)) { trial = null; g.marks = g.marks.filter(k => k !== m); return; }
  const a = m.id + o.t * 0.42, far = 26 + sin(o.t * 0.9) * 6;
  m.x = o.x + sin(a) * far; m.z = o.z + cos(a) * far; m.up = 8.5 + sin(o.t * 1.7) * 1.5;
}
