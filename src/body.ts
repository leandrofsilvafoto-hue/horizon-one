// The commander's body: health, radiation, radiation sickness and the bed in the medical center. No drawing here.
// Every number is a guess, made to be changed after playing. Times are in seconds.
import { GAIN, type UpgradeId } from './data.ts';
import { atShip, bag, hasOre, inside, me, sealed, sheltered, sunShare, type Game } from './game.ts';
import { has } from './skills.ts';
import { less, more } from './bonus.ts';
import { clamp, distance } from './maths.ts';
import { isBelow } from './mines.ts';
import { canWork } from './power.ts';
import { levelOf, newBody, type Body, type Building, type State } from './state.ts';
import { stormDose } from './storms.ts';
import { fieldAt, toLava } from './vents.ts';

export const BODY = {
  high: 0.7, // share of radiation from which it does harm
  sickAfter: 180, // seconds above that until radiation sickness. Twice as fast when the gauge is full
  sun: 0.0005, // radiation a second out in full sun. Settles far below the harmful part
  ore: 0.013, // right beside uranium in the ground
  oreReach: 14, // metres
  carried: 0.008, // with a full small backpack of uranium
  suit: 0.07, // share the radiation suit lets through
  cabin: 0.5, // share a closed cabin lets through
  fades: 300, fadesInside: 90, // seconds in which radiation falls to a third, outside and in a room, the ship or a cabin
  burn: 1 / 600, // health a second at high radiation
  choke: 1 / 18, // with no air left
  heat: 1 / 9, // at the edge of lava
  heatReach: 1.6, // metres from the edge
  heals: 1 / 2400, healsInside: 1 / 420,
  sickTop: 0.4, // no more health than this while sick
  sickDrain: 1 / 900, // health a second while sick and outside
  sickPace: 0.55, // how fast a sick commander walks and digs
  wakes: 0.5, wakesSick: 0.25, // health after a blackout
};
export type Harm = 'air' | 'radiation' | 'sick' | 'heat' | 'wound';
const SUIT: UpgradeId = 'shield';

export const bodyOf = (g: Game): Body => g.s.body ??= newBody();
/** Seconds of harmful radiation until the commander falls sick. */
export const sickAfter = (s: State): number => BODY.sickAfter * (has(s, 'cells') ? 2 : 1);
export const isSick = (g: Game): boolean => !!g.s.body?.sick;
/** 1 when well, less when sick. For walking and digging. */
export const vigour = (g: Game): number => isSick(g) ? BODY.sickPace : 1;
export const inTreatment = (g: Game): boolean => g.s.body?.treat !== undefined;

/** Radiation the commander takes in each second. Whatever adds radiation belongs in here. */
export function exposure(g: Game): number {
  const s = g.s, p = me(g), below = isBelow(p), cover = sheltered(g);
  let ore = 0;
  for (const d of g.deposits) if (d.kind === 'uranium' && hasOre(d)) { const m = distance(d, p); if (m < BODY.oreReach) ore = Math.max(ore, BODY.ore * (1 - m / BODY.oreReach) ** 0.7); }
  ore += BODY.carried * Math.min(3, bag(g).uranium / 20);
  if (sealed(g)) ore *= BODY.cabin;
  const sun = below || cover ? 0 : BODY.sun * sunShare(s);
  return (ore + sun + stormDose(g)) * (s.upgrades[SUIT] ? BODY.suit : 1) * less(s, 'radiation');
}

/** Take health away. The caller of tick notices when none is left. A closed cabin keeps the commander alive. */
export function hurt(g: Game, amount: number, why: Harm): void {
  const b = bodyOf(g);
  if (why === 'wound') amount *= less(g.s, 'armor');
  b.health = Math.max(sealed(g) ? Math.min(b.health, 0.05) : 0, b.health - amount);
  g.harm = why;
}

/** What the body goes through in one step of play. says: words for the player. */
export function runBody(g: Game, d: number, says: (what: 'high' | 'sick' | 'air' | 'heat') => void): void {
  const b = bodyOf(g), inn = sheltered(g), was = b.dose;
  const taken = g.exposed = exposure(g);
  b.dose = clamp(b.dose + (taken - b.dose / (inn ? BODY.fadesInside : BODY.fades)) * d, 0, 1);
  if (was < BODY.high && b.dose >= BODY.high && !b.sick) says('high');
  if (b.health > 0) g.harm = null;
  if (b.dose >= BODY.high) {
    hurt(g, BODY.burn * d, 'radiation');
    if (!b.sick && (b.over += d * (b.dose >= 0.999 ? 2 : 1)) >= sickAfter(g.s)) { b.sick = true; b.over = 0; says('sick'); }
  } else b.over = Math.max(0, b.over - d / 2);
  if (!g.s.inRover && !isBelow(g.s) && fieldAt(g.s) && toLava(g.s) < BODY.heatReach) { if (!g.hot) says('heat'); g.hot = true; hurt(g, BODY.heat * d, 'heat'); } else g.hot = false;
  if (g.s.oxygen <= 0) { if (!g.choking) says('air'); g.choking = true; hurt(g, BODY.choke * d, 'air'); } else g.choking = false;
  if (g.harm) return;
  // Resting inside heals. Sickness does not go away by itself.
  if (b.sick) {
    if (inn && b.health < BODY.sickTop) b.health = Math.min(BODY.sickTop, b.health + BODY.healsInside * d);
    else if (!inn || b.health > BODY.sickTop) hurt(g, BODY.sickDrain * d, 'sick');
  } else b.health = Math.min(1, b.health + (inn || g.refilling || atShip(g, 3.2) ? BODY.healsInside : BODY.heals) * more(g.s, 'healing') * d);
}

/** The commander rests for this long, asleep or with the game closed: health comes back and radiation fades. Sickness stays. */
export function recover(g: Game, seconds: number): void {
  const b = bodyOf(g);
  b.dose *= Math.exp(-seconds / BODY.fadesInside);
  if (b.dose < BODY.high) b.over = Math.max(0, b.over - seconds / 2);
  const top = b.sick ? BODY.sickTop : 1;
  if (b.health < top) b.health = Math.min(top, b.health + seconds * BODY.healsInside);
}

/* ---------- The medical center ---------- */

/** Seconds in bed: very long when sick, a few minutes to wash out radiation or mend. 0: nothing to treat. */
export function treatmentTime(g: Game, b: Building): number {
  const o = bodyOf(g), i = levelOf(b) - 1;
  if (o.sick) return GAIN.cure[i];
  return o.dose > 0.05 || o.health < 0.98 ? Math.ceil(GAIN.mend[i] * Math.max(0.15, o.dose, 1 - o.health)) : 0;
}
/** The bed the commander lies in, or null. */
export const sickbed = (g: Game): Building | null => inTreatment(g) ? g.s.buildings.find(b => b.id === g.s.body!.bed) ?? null : null;
/** Why treatment cannot start here, or ''. */
export function treatProblem(g: Game, b: Building): string {
  if (inTreatment(g)) return 'You are being treated';
  if (inside(g) !== b) return 'Go inside first';
  if (!canWork(g, b)) return 'Needs power';
  return treatmentTime(g, b) ? '' : 'You are in good health';
}
export function startTreatment(g: Game, b: Building): string {
  const problem = treatProblem(g, b);
  if (problem) return problem;
  const o = bodyOf(g);
  o.whole = o.treat = treatmentTime(g, b);
  o.bed = b.id;
  g.placing = g.cabling = g.paving = g.walling = null;
  g.refilling = false;
  g.events.push({ type: 'sound', name: 'online' }, { type: 'save' });
  return '';
}
/** Get up. Before the end that means starting over. */
export function leaveBed(g: Game): void {
  const o = bodyOf(g);
  delete o.treat; delete o.whole; delete o.bed;
  g.events.push({ type: 'save' });
}
/** One step in bed, also behind a menu and while the game is closed. Stands still without power. done: when it is over. */
export function runTreatment(g: Game, d: number, done: (wasSick: boolean) => void): void {
  const o = g.s.body, b = sickbed(g);
  if (o?.treat === undefined) return;
  if (!b) return leaveBed(g);
  if (!canWork(g, b) || (o.treat -= d) > 0) return;
  const sick = !!o.sick;
  Object.assign(o, newBody());
  delete o.sick;
  leaveBed(g);
  done(sick);
}
