// Three levels for each building. You feed resources in at the command center, and it improves itself and the buildings around it, one at a time.
import { isMachine } from './underground.ts';
import { BLD, CREW, GAIN, ITEMS, LEVELS, RECIPES, TUNE, UPG, type BuildingKind, type Cost, type ItemKind, type RecipeId } from './data.ts';
import { pace, type Game } from './game.ts';
import { distance } from './maths.ts';
import { isPowered, whyOff } from './power.ts';
import { span } from './time.ts';
import { atHand, useUp } from './hands.ts';
import { roomToGrow } from './roads.ts';
import { levelOf, stock, type Building } from './state.ts';

export type Level = 1 | 2 | 3;
export const topLevel = (kind: BuildingKind): Level => LEVELS[kind] ? 3 : 1;
export const center = (g: Game): Building | null => g.s.buildings.find(b => b.kind === 'command') ?? null;
export const reachOf = (c: Building) => TUNE.commandReach[levelOf(c) - 1];
/** Rigs stand wherever the ore is, so they are improved from any distance. */
export const inReach = (c: Building, b: Building) => isMachine(b.kind) || distance(b, c) <= reachOf(c);

/** What one building needs for its next level. left: seconds, or null while it is not being worked on. problem: why not, in words, or ''. */
export type Upgrade = { level: Level; cost: Cost; fed: Readonly<Cost>; time: number; left: number | null; problem: string };
export function upgradeOf(g: Game, b: Building): Upgrade | null {
  const next = LEVELS[b.kind]?.[levelOf(b) - 1];
  if (!next) return null;
  return { level: levelOf(b) + 1 as Level, cost: next.cost, fed: b.fed ?? {}, time: next.time, left: b.improving ?? null, problem: blocked(g, b) || waiting(g, b) };
}
/** Reasons that nothing can be put in yet. */
function blocked(g: Game, b: Building): string {
  const c = center(g);
  if (!c) return 'Needs a command center';
  if (c.built < 1) return 'The command center is still being built';
  if (b.built < 1) return 'Still being built';
  if (b === c) return '';
  if (!inReach(c, b)) return 'Too far from the command center';
  if (levelOf(b) >= levelOf(c)) return 'Improve the command center first';
  return b.improving === undefined ? roomToGrow(g, b) : '';
}
/** Reasons that the work stands still. */
function waiting(g: Game, b: Building): string {
  const c = center(g)!, off = whyOff(g, c), other = g.s.buildings.find(o => o !== b && o.improving !== undefined);
  if (off) return `Command center: ${off.charAt(0).toLowerCase()}${off.slice(1)}`;
  return other && b.improving === undefined && isFed(b) ? `Waiting for the ${BLD[other.kind].name.toLowerCase()} to finish` : '';
}
const isFed = (b: Building) => { const next = LEVELS[b.kind]?.[levelOf(b) - 1]; return !!next && !!b.fed && ITEMS.every(k => b.fed![k] >= (next.cost[k] ?? 0)); };

/** Put some of one item in, from what the commander has at hand. Returns how many went in. Work starts by itself once everything is there. */
export function feed(g: Game, b: Building, item: ItemKind, count = Infinity): number {
  const next = LEVELS[b.kind]?.[levelOf(b) - 1];
  if (!next || b.improving !== undefined || blocked(g, b)) return 0;
  const n = Math.max(0, Math.min(count, atHand(g, item), (next.cost[item] ?? 0) - (b.fed?.[item] ?? 0)));
  if (!n) return 0;
  (b.fed ??= stock())[item] += n;
  useUp(g, item, n);
  g.events.push({ type: 'sound', name: 'unload' }, { type: 'save' });
  return n;
}
/** Put in everything at hand for it. */
export const feedAll = (g: Game, b: Building) => ITEMS.reduce((n, k) => n + feed(g, b, k), 0);

/** Work on improvements for one step. done is called for each building that reaches its next level. */
export function runUpgrades(g: Game, d: number, done: (b: Building) => void): void {
  const c = center(g);
  if (!c || !isPowered(g, c)) return;
  let now = g.s.buildings.find(b => b.improving !== undefined);
  if (!now && (now = g.s.buildings.find(b => isFed(b) && !blocked(g, b)))) { now.improving = LEVELS[now.kind]![levelOf(now) - 1].time; delete now.fed; }
  if (!now || (now.improving! -= d * pace(g, now)) > 0) return;
  delete now.improving;
  now.level = levelOf(now) + 1 as 2 | 3;
  done(now);
}

/** What a level gives, to show side by side: [what, now, next]. */
export function gainsOf(kind: BuildingKind, level: Level): [string, string, string][] {
  if (level >= topLevel(kind)) return [];
  const pair = (name: string, of: (i: number) => string | number): [string, string, string] => [name, String(of(level - 1)), String(of(level))];
  const batches = (Object.keys(RECIPES) as RecipeId[]).filter(id => RECIPES[id].at === kind).flatMap(id => Object.values(RECIPES[id].gives).filter(n => n > 1).map(n => pair(`${RECIPES[id].name} per batch`, i => Math.floor(n * GAIN.output[i]))));
  const speed = pair('Working speed', i => `${Math.round(GAIN.output[i] * 100)}%`), fits = Object.values(UPG).filter(u => u.at === kind && u.level === level + 1).map((u): [string, string, string] => ['Unlocks', '', u.name]);
  switch (kind) {
    case 'solar': return [pair('Power in full sun', i => `${BLD.solar.power * GAIN.solar[i]} kW`)];
    case 'reactor': return [pair('Power, day and night', i => `${BLD.reactor.power * GAIN.reactor[i]} kW`)];
    case 'battery': return [pair('Power stored', i => `${TUNE.batteryPower * GAIN.battery[i]} kWh`)];
    case 'oxygen': return [pair('Fills your suit in', i => `${GAIN.air[i]} s`), pair('Air for the crew', i => `${CREW.air[i]} people`), ...batches];
    case 'medical': return [pair('Cures radiation sickness in', i => span(GAIN.cure[i]))];
    case 'habitat': return [pair('Beds', i => 4 * (i + 1)), ...batches];
    case 'workshop': return [speed];
    case 'armory': return [speed, ...batches, ...fits];
    case 'depot': return [pair('Vehicle bays', i => GAIN.bays[i]), speed, ...fits];
    case 'turret': return [pair('Reaches', i => `${GAIN.range[i]} m`), pair('Shots a second', i => GAIN.shots[i]), pair('Power of a shot', i => GAIN.hit[i])];
    case 'comms': return [pair('Deposits refill at', i => `${GAIN.survey[i] * 100}%`)];
    case 'collector': case 'well': return [pair(kind === 'well' ? 'Water an hour' : 'Organics an hour', i => Math.round(3600 / GAIN.skim[i] / (kind === 'well' ? 0.6 : 1))), pair('Tank', i => GAIN.jar[i])];
    case 'rig': return [pair('Units an hour', i => Math.round(3600 / GAIN.dig[i])), pair('Ore bin', i => GAIN.bin[i]), pair('Reaches', i => ['Iron to lithium', 'Titanium', 'Uranium and iridium'][i])];
    case 'quarry': return [pair('Units an hour', i => Math.round(3600 / GAIN.cut[i])), pair('Stone yard', i => GAIN.yard[i])];
    case 'command': return [pair('Reach', i => `${TUNE.commandReach[i]} m`), pair('Highest level for other buildings', i => i + 1)];
    default: return batches;
  }
}
