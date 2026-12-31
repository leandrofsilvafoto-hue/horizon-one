// The story, one step at a time. Radio lines are one to three sentences.
import { BLD, ITEMS, RECIPES, RES, UPG, ZERO, type BuildingKind, type Cost, type DepositKind, type ItemKind, type RecipeId, type UpgradeId } from './data.ts';
import type { Point } from './maths.ts';
import { LANDER, findBuilding, isOnline, landingSite, me, nearestDeposit, type Game } from './game.ts';
import { center, upgradeOf, type Upgrade } from './levels.ts';
import { activeJob, recipeFor } from './jobs.ts';
import { mineAt } from './mines.ts';
import { gridOf, isPowered } from './power.ts';
import { nearestSeam, seamsKnown } from './underground.ts';
import { SHIP, levelOf, type MakeId, type State, type StepId } from './state.ts';

export type Step = {
  id: StepId;
  title: string;
  text: string;
  radio?: string;
  done: (g: Game) => boolean;
  /** Where the marker points, or null for no marker. */
  where: (g: Game) => Point | null;
  progress: (g: Game) => string;
  /** Seconds left when the step is only waiting for work to finish, or null. */
  wait?: (g: Game) => number | null;
};

export const costProgress = (g: Game, cost: Cost) =>
  Object.entries(cost).map(([k, n]) => `${RES[k as ItemKind].name} ${Math.min(n, g.s.stores[k as ItemKind])}/${n}`).join(', ');

let missingKind: DepositKind | null = null;
/** The nearest known deposit. When there is none, that is what you are looking for. */
const deposit = (g: Game, kind: DepositKind): Point | null => { const d = nearestDeposit(g, kind); if (!d) missingKind = kind; return d; };
/** The mineral the current step needs and nobody has found yet, or null. */
export function lookingFor(g: Game): DepositKind | null { missingKind = null; return currentStep(g.s).where(g) ? null : missingKind; }

/** Where to go next to get everything on a list: a deposit, the building that makes it, or the ship to unload. */
function source(g: Game, cost: Cost, depth = 0): Point | null {
  const s = g.s, short = ITEMS.find(k => s.stores[k] < (cost[k] ?? 0));
  if (!short) return null;
  const id = recipeFor(short);
  if (id && depth < 4) return s.buildings.some(b => b.jobs.some(j => j.make === id)) ? findBuilding(g, RECIPES[id].at) : source(g, RECIPES[id].takes, depth + 1) ?? findBuilding(g, RECIPES[id].at);
  if (s.stores[short] + s.pack[short] + (s.rover?.cargo[short] ?? 0) >= cost[short]!) return LANDER;
  return RES[short].raw ? deposit(g, short as DepositKind) : null;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const levelOfCenter = (g: Game) => { const c = center(g); return c ? levelOf(c) : 0; };
const missing = (u: Upgrade): Cost => Object.fromEntries((Object.entries(u.cost) as [ItemKind, number][]).map(([k, n]) => [k, n - (u.fed[k] ?? 0)]));
const joined = (g: Game, kind: BuildingKind) => g.s.buildings.some(b => b.kind === kind && gridOf(g, SHIP).ids.includes(b.id));

/** Put up a building. The step ends when it stands and, unless it only makes power, has some. */
const build = (id: StepId & BuildingKind, title: string, text: string, radio: string): Step => {
  const going = (g: Game) => g.s.buildings.find(b => b.kind === id && b.built < 1);
  const wait = (g: Game) => { const b = going(g); return b && !isOnline(g, id) ? (1 - b.built) * BLD[id].time : null; };
  return {
    id, title, text, radio, wait,
    done: g => id === 'solar' ? isOnline(g, id) : id === 'battery' ? isOnline(g, id) && joined(g, id) : g.s.buildings.some(b => b.kind === id && isPowered(g, b)),
    where: g => { const b = findBuilding(g, id); return b ?? source(g, BLD[id].cost); },
    progress: g => {
      const left = wait(g);
      if (left !== null) return `Being built, ${clock(left)} left`;
      return findBuilding(g, id) ? 'Run a cable to it from a line that has power' : costProgress(g, BLD[id].cost);
    },
  };
};

/** Make something and wait for it. count: how many must have been made since landing. */
const make = (id: StepId, what: MakeId, title: string, text: string, radio: string, done: (g: Game) => boolean, count?: [ItemKind, number]): Step => {
  const at: BuildingKind = what in RECIPES ? RECIPES[what as RecipeId].at : UPG[what as UpgradeId].at, takes = what in RECIPES ? RECIPES[what as RecipeId].takes : UPG[what as UpgradeId].cost;
  const job = (g: Game) => g.s.buildings.map(b => activeJob(b)).find(j => j?.make === what);
  return {
    id, title, text, radio, done,
    wait: g => job(g)?.left ?? null,
    where: g => job(g) ? findBuilding(g, at) : source(g, takes) ?? findBuilding(g, at),
    progress: g => count ? `${RES[count[0]].name} ${Math.min(count[1], g.s.made[count[0]])}/${count[1]}` : job(g) ? `Working, ${clock(job(g)!.left)} left` : costProgress(g, takes),
  };
};

const rigStep = build('rig', 'Build a mining rig', 'Place it on the deposit you found and connect it. A cable to a rig can be twice as long.', 'That’s a big one. No cutter will ever reach it, so stand a rig on top and let it do the digging. It needs steady power.');

export const STEPS: Step[] = [
  { id: 'sample', title: 'Take a sample', text: 'Walk to the dark rocks with red veins and hold Mine.', radio: 'Commander Salazar, this is Control. You are the first human on Veyra. Your crew is asleep aboard the Long Patience, and they stay up there until you can keep them alive. Start with iron.', done: g => g.s.mined.iron >= 4, where: g => deposit(g, 'iron'), progress: g => `Iron ${Math.min(4, g.s.mined.iron)}/4` },
  { id: 'road', title: 'Lay a road', text: 'Open Build, choose Road and draw one from the ship. Buildings stand along roads.', radio: 'Good hands. Now think like a builder, Commander. Everything you put up needs a road at its door, so mark one out from the ship.', done: g => g.s.roads.length > 0, where: () => LANDER, progress: () => '' },
  build('solar', 'Raise a solar array', 'Bring minerals back to the ship to unload them, then tap Build.', 'That will do. The ship’s battery won’t last. Get a panel up before dark. You need silica too: the pale crystals.'),
  { id: 'link', title: 'Run the first cable', text: 'Carry a cable from the solar array to the ship.', radio: 'She’s catching light, but none of it reaches you yet. There is a drum of cable in the hold. Tie the array to the ship.', done: g => joined(g, 'solar'), where: g => g.cabling?.from ? LANDER : findBuilding(g, 'solar'), progress: () => '' },
  build('oxygen', 'Make your own air', 'Ice sits just behind the ship. Build an oxygen plant and connect it.', 'Power is flowing. Now air. There is ice north of you, and the scans say it’s clean.'),
  build('foundry', 'Build a foundry', 'Raw ore only goes so far. Build a foundry and connect it.', 'That’s breathable. Control owes you a drink. Raw ore won’t hold a roof up, though. You need a furnace.'),
  make('bars', 'ironBar', 'Smelt iron bars', 'Open the foundry and melt iron. It keeps working while you mine.', 'Light it up. Iron takes a while to melt, so go and find copper while you wait. Look for the green stones, east of the ship.', g => g.s.made.ironBar >= 10, ['ironBar', 10]),
  build('habitat', 'Build living quarters', 'Four beds, one galley. Your suit is not a home.', 'Real iron, made on Veyra. Nobody has ever said that before. Next, somewhere to sleep.'),
  build('workshop', 'Set up a workshop', 'Better tools make every trip shorter.', 'Quarters are holding pressure. If you’re tired of that hand cutter, build a workshop.'),
  make('cutter', 'drill', 'Make a better cutter', 'Lithium is too hard for the hand cutter. Make the pulse cutter at the workshop.', 'You have been at the soft stuff so far. Everything worth having on Veyra is harder than that, and each kind wants its own tool.', g => !!g.s.upgrades.drill),
  build('battery', 'Store some power', 'Make a power cell at the workshop, then build a battery bank and connect it.', 'Everything you run stops when the sun goes down. There is lithium west of you, in the pink stone. Make a cell and bank some daylight.'),
  make('scanner', 'scanner', 'Improve your scanner', 'The rocks up here will not last. Make the deep scan upgrade at the workshop, and Scan will look underneath too.', 'You have picked the easy ground clean, Commander. Our orbital survey says most of Veyra’s wealth is deep down. Let’s find out where.', g => !!g.s.upgrades.scanner),
  { id: 'seam', title: 'Look under the ground', text: 'Tap Scan. If it hears something, follow the direction and scan again.', radio: 'Your scanner now feels for anything heavy below you. It gives you a direction first. Get close and it will pin it down.', done: g => seamsKnown(g).length > 0, where: () => null, progress: () => '' },
  { ...rigStep, where: g => findBuilding(g, 'rig') ?? source(g, BLD.rig.cost) ?? nearestSeam(g, g.s) },
  build('hydro', 'Build the hydroponics hall', 'The oxygen plant can melt ice into water.', 'Your crew will need to eat, and we are not sending groceries. Build somewhere to grow things.'),
  make('organics', 'organics', 'Grow the first harvest', 'Start the growing racks. This one takes time, so keep the power on.', 'Seeds are in the hold, vacuum packed. Give them water and light, and then leave them alone.', g => g.s.made.organics >= 6, ['organics', 6]),
  make('meals', 'meals', 'Cook for the crew', 'The galley in the living quarters turns organics into meals.', 'Something green on Veyra. Take a picture. Then put enough meals by for your crew’s first days.', g => g.s.made.meals >= 8, ['meals', 8]),
  build('command', 'Build a command center', 'Everything in one place, and a panel to improve the base from.', 'You are running a town now, not a campsite. Put up a command center, close to the other buildings.'),
  {
    id: 'improve', title: 'Improve the command center', text: 'Feed it resources at its panel. Then it can improve the buildings around it.', radio: 'That center can rebuild itself and whatever stands near it. It only needs feeding, and it is always hungry.',
    done: g => levelOfCenter(g) > 1,
    where: g => { const c = center(g), u = c && upgradeOf(g, c); return u && u.left === null ? source(g, missing(u)) ?? c : c; },
    progress: g => {
      const c = center(g), u = c && upgradeOf(g, c);
      if (!u) return '';
      return u.left !== null ? `Being improved, ${clock(u.left)} left` : (Object.entries(u.cost) as [ItemKind, number][]).map(([k, n]) => `${RES[k].name} ${Math.min(n, (u.fed[k] ?? 0) + g.s.stores[k])}/${n}`).join(', ');
    },
    wait: g => center(g)?.improving ?? null,
  },
  build('depot', 'Build a vehicle depot', 'A flat floor, a hoist and a roof.', 'The good deposits are too far to walk. The depot template is in your files.'),
  make('rover', 'rover', 'Assemble the rover', 'Open the depot and start the assembly.', 'There’s a flat-packed rover in the hold. It has your name on it. Literally, the crew painted it.', g => !!g.s.upgrades.rover),
  make('arm', 'arm', 'Fit the drill arm', 'Titanium is too hard for hand tools. Fit the arm at the depot.', 'She drives! For a spaceport we need titanium, and that takes a proper drill.', g => !!g.s.upgrades.arm),
  { id: 'titan', title: 'Mine titanium', text: 'Scan from the rover to find the black spires, and mine them from the cabin.', radio: 'Nearest titanium is well beyond the ridge line. Watch your charge, and be home by night if you can.', done: g => g.s.mined.titan >= 21, where: g => deposit(g, 'titan'), progress: g => `Titanium ${Math.min(21, g.s.mined.titan)}/21` },
  { ...build('spaceport', 'Build the spaceport', 'Your crew needs somewhere to land. Melt the titanium into plate first.', 'That’s enough. Lay the port, Commander. It has to take the weight of a ship.'), done: g => !!landingSite(g) },
  build('comms', 'Build the communications hub', 'The last thing between you and company.', 'The port looks good from up here. I can’t wake them from this end, though. That call has to come from the surface.'),
  make('call', 'signal', 'Call the crew', 'Start the transmitter at the hub, and keep the power up until it gets through.', 'The mast is up. It draws more than anything you’ve built, so fill your batteries before you start.', g => g.s.called),
  { id: 'crew', title: 'The crew is coming down', text: 'Stand by.', radio: 'We heard you. Long Patience is releasing the shuttle. Four souls. You did this.', done: g => g.s.crew > 0, where: g => landingSite(g), progress: () => '' },
  { id: 'signal', title: 'Find the signal', text: 'Something is transmitting to the northwest. Take the rover.', radio: 'Commander, one more thing. We’re picking up a beacon out there. It’s one of ours. That shouldn’t be possible. You’re the first ones here.', done: g => g.s.foundZero, where: () => ZERO, progress: () => '' },
  { id: 'home', title: 'Veyra is yours', text: 'Your crew gathers minerals as long as there are meals. Keep expanding the base.', done: () => false, where: () => null, progress: g => `${g.s.crew} crew on Veyra` },
];
export const stepNumber = (s: State) => STEPS.findIndex(o => o.id === s.step);
export const currentStep = (s: State) => STEPS[stepNumber(s)];
/** Where to go next, or null. Down in a mine that is the way out. */
export const goalOf = (g: Game): Point | null => { const m = mineAt(me(g)); return m ? { x: m.middle, z: 1 } : currentStep(g.s).where(g); };
/** Seconds left on the current step when there is nothing to do but wait, or null. */
export const stepWait = (g: Game) => currentStep(g.s).wait?.(g) ?? null;

export const RADIO = {
  dark: 'The base just went dark. No power means no air from the plant. Add solar arrays, and a battery bank to ride out the night.',
  hungry: 'Your crew missed a meal, and nobody hauls ore on an empty stomach. Grow organics, and cook them in the living quarters.',
  blackout: (lost: boolean) => `You blacked out, and the suit walked you home.${lost ? ' You dropped what you were carrying.' : ''} Watch your oxygen, Commander.`,
  back: (title: string) => `Welcome back, Commander. ${title}.`,
};

export const ZERO_LOG = [
  'The hull is stamped 00. The dust on it is eleven years deep.',
  'A log is still playing, very quietly, to nobody:',
  '*“This is Commander Adeyemi. Living quarters are up. Air is good. Control says my crew is on its way. They have said that for two hundred days.”',
  '*“If someone comes after me and they tell you that you’re the first, ask them what is under the ice.”',
  'Your radio clicks. Mission Control has nothing to say.',
];
