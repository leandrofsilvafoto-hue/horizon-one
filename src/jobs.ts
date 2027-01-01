// Smelting, crafting, growing and cooking: every building works through its own list, one job at a time.
import type { Level } from './levels.ts';
import { BLD, GAIN, ITEMS, RECIPES, TUNE, UPG, type BuildingKind, type Cost, type ItemKind, type RecipeId, type UpgradeId } from './data.ts';
import { canAfford, makePace, pay, rovers, type Game } from './game.ts';
import { kindOf } from './vehicles.ts';
import { buildingById, canWork, whyOff } from './power.ts';
import { rigProblem } from './underground.ts';
import { levelOf, trayOf, type Building, type Job, type MakeId } from './state.ts';

/** One thing that can be made, whether it is a batch of goods or a piece of equipment. */
export type Making = { at: BuildingKind; name: string; text: string; takes: Cost; gives: Cost; time: number; once: boolean; needs?: UpgradeId; level?: Level };
export const isUpgrade = (id: MakeId): id is UpgradeId => Object.hasOwn(UPG, id);
/** level: of the building it is made in. Batches get bigger; things made one at a time get faster. */
export function making(id: MakeId, level: Level = 1): Making {
  const more = GAIN.output[level - 1];
  if (isUpgrade(id)) { const u = UPG[id]; return { at: u.at, name: u.name, text: u.text, takes: u.cost, gives: {}, time: u.time / more, once: true, needs: u.needs, level: u.level }; }
  const r = RECIPES[id], batch = Object.values(r.gives).some(n => n > 1);
  return {
    ...r, once: !!r.once, needs: id === 'spare' ? 'rover' : undefined, time: batch || id === 'signal' ? r.time : r.time / more,
    gives: batch ? Object.fromEntries(Object.entries(r.gives).map(([k, n]) => [k, Math.floor(n * more)])) : r.gives,
  };
}
/** Everything a kind of building can make, in the order of data.ts. */
export const makesAt = (kind: BuildingKind): MakeId[] => [...Object.keys(RECIPES) as RecipeId[], ...Object.keys(UPG) as UpgradeId[]].filter(id => making(id).at === kind);
/** Which recipe gives an item, or null if it is mined. */
export const recipeFor = (item: ItemKind): RecipeId | null => (Object.keys(RECIPES) as RecipeId[]).find(id => RECIPES[id].gives[item]) ?? null;

const has = (g: Game, id: MakeId) => isUpgrade(id) ? !!g.s.upgrades[id] : id === 'signal' && g.s.called;
/** How many vehicles need a bay. The light rover stands anywhere. */
export const housed = (g: Game) => rovers(g.s).filter(r => kindOf(r) !== 'light').length + (queued(g, 'digger') ? 1 : 0) + (queued(g, 'spare') ? 1 : 0);
/** Vehicles the depots have room for. */
export const bays = (g: Game) => g.s.buildings.reduce((n, b) => n + (b.kind === 'depot' && b.built >= 1 ? GAIN.bays[levelOf(b) - 1] : 0), 0);
const queued = (g: Game, id: MakeId) => g.s.buildings.some(b => b.jobs.some(j => j.make === id));

/** Why this cannot be started here, in words for the player, or '' when it can. */
export function whyNot(g: Game, b: Building, id: MakeId): string {
  const m = making(id, levelOf(b));
  if (b.kind !== m.at) return 'Not made here';
  if (b.built < 1) return 'Still being built';
  if (has(g, id)) return isUpgrade(id) ? 'You have this' : 'Already done';
  if (m.once && queued(g, id)) return 'Already on the list';
  if (m.needs && !g.s.upgrades[m.needs]) return `Needs the ${UPG[m.needs].name.toLowerCase()}`;
  if (m.level && levelOf(b) < m.level) return `Needs a level ${m.level} ${BLD[m.at].name.toLowerCase().replace('vehicle ', '')}`;
  if ((id === 'spare' || id === 'digger') && housed(g) >= bays(g)) return 'Every bay is taken. Improve a depot';
  if (b.jobs.length >= TUNE.queue) return 'The list is full';
  if (!canAfford(b.tray, m.takes)) return 'Bring the materials first';
  return '';
}

/** Take the materials from beside the machines and put it on the building's list. again: keep repeating. Returns whyNot. */
export function startJob(g: Game, buildingId: number, id: MakeId, again = false): string {
  const b = buildingById(g.s, buildingId), problem = b ? whyNot(g, b, id) : 'Not made here';
  if (problem || !b) return problem;
  const m = making(id, levelOf(b));
  pay(trayOf(b), m.takes);
  b.jobs.push({ make: id, left: m.time, paid: true, again: again && !m.once });
  g.events.push({ type: 'sound', name: 'craft' }, { type: 'save' });
  return '';
}

/** Take a job off the list. Whatever it had used comes back. */
export function cancelJob(g: Game, buildingId: number, index: number): void {
  const b = buildingById(g.s, buildingId), [job] = b?.jobs.splice(index, 1) ?? [];
  if (!job) return;
  if (job.paid) { const { takes } = making(job.make); const tray = trayOf(b!); for (const k of ITEMS) tray[k] += takes[k] ?? 0; }
  g.events.push({ type: 'save' });
}
export function repeatJob(g: Game, buildingId: number, index: number, again: boolean): void {
  const job = buildingById(g.s, buildingId)?.jobs[index];
  if (job && !making(job.make).once) job.again = again;
}

/** The job being worked on: the first with its materials. Repeating ones wait until there are enough. */
export const activeJob = (b: Building): Job | null => b.built >= 1 ? b.jobs.find(j => j.paid) ?? null : null;
/** What a building is up to, for a menu. share: 0 to 1. problem: why nothing moves, or ''. */
export function workOf(g: Game, b: Building): { job: Job | null; making: Making | null; left: number; share: number; problem: string } {
  const job = activeJob(b), m = job && making(job.make, levelOf(b));
  return { job, making: m, left: (job?.left ?? 0) / makePace(g, b), share: job && m ? Math.max(0, 1 - job.left / m.time) : 0, problem: whyOff(g, b) || rigProblem(g, b) || (!job && b.jobs.length ? 'Waiting for materials' : '') };
}

/** Pay for repeating jobs as soon as the materials are there. */
export function readyJobs(b: Building): void {
  if (!b.jobs.length || activeJob(b)) return;
  const job = b.jobs.find(j => canAfford(b.tray, making(j.make).takes));
  if (job) { pay(trayOf(b), making(job.make).takes); job.paid = true; }
}

/** Work for one step, which can be long enough for several jobs. done is called for each finished job, once its goods lie beside the machines. */
export function runJobs(g: Game, d: number, done: (b: Building, id: MakeId) => void): void {
  for (const b of g.s.buildings) {
    if (!b.jobs.length || !canWork(g, b)) continue;
    for (let time = d * makePace(g, b); time > 0;) {
      const job = activeJob(b);
      if (!job) break;
      const spent = Math.min(time, job.left);
      time -= spent;
      if ((job.left -= spent) > 1e-9) break;
      const m = making(job.make, levelOf(b)), tray = trayOf(b);
      b.jobs.splice(b.jobs.indexOf(job), 1);
      for (const k of ITEMS) { const n = m.gives[k] ?? 0; tray[k] += n; g.s.made[k] += n; }
      if (job.again) b.jobs.push({ make: job.make, left: m.time, paid: false, again: true });
      done(b, job.make);
      readyJobs(b);
    }
  }
}
