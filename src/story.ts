// The story, one step at a time. Radio lines are one to three sentences.
import { BLD, ITEMS, RECIPES, RES, UPG, ZERO, type BuildingKind, type Cost, type DepositKind, type ItemKind, type RecipeId, type Stock, type UpgradeId } from './data.ts';
import type { Harm } from './body.ts';
import type { Point } from './maths.ts';
import { LANDER, buildLeft, findBuilding, pace, isOnline, landingSite, nearestDeposit, rovers, type Game } from './game.ts';
import { center, upgradeOf } from './levels.ts';
import { activeJob, recipeFor } from './jobs.ts';
import { atBase, atHand, roomLeft, whereIs } from './hands.ts';
import { gridOf, isPowered } from './power.ts';
import { nearestSeam, seamsKnown } from './underground.ts';
import { clock, span } from './time.ts';
import { SHIP, isSite, levelOf, type Building, type MakeId, type State, type StepId } from './state.ts';

export { clock, span };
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

/** How far a list is covered by what has been brought. */
export const costProgress = (cost: Cost, have: Readonly<Cost>) =>
  Object.entries(cost).map(([k, n]) => `${RES[k as ItemKind].name} ${Math.min(n, have[k as ItemKind] ?? 0)}/${n}`).join(', ');
/** Everything there is: put away and carried. */
const owned = (g: Game): Stock => { const all = atBase(g); for (const k of ITEMS) all[k] += g.s.pack[k] + rovers(g.s).reduce((n, r) => n + r.cargo[k], 0); return all; };

let missingKind: DepositKind | null = null;
/** The nearest known deposit. When there is none, that is what you are looking for. */
const deposit = (g: Game, kind: DepositKind): Point | null => { const d = nearestDeposit(g, kind); if (!d) missingKind = kind; return d; };
/** The mineral the current step needs and nobody has found yet, or null. */
export function lookingFor(g: Game): DepositKind | null { missingKind = null; return currentStep(g.s).where(g) ? null : missingKind; }

const placeAt = (g: Game, id: number): Point | null => id === SHIP ? LANDER : g.s.buildings.find(b => b.id === id) ?? null;
/**
 * Where to go next to bring everything on a list to one place: a deposit, the building that makes it, wherever it lies, or the place itself once you carry it.
 * have: what is there already. to: the place, or null when it is only about owning enough. Null: nothing is missing.
 */
function source(g: Game, cost: Cost, have: Readonly<Cost>, to: (Point & { id?: number }) | null, depth = 0): Point | null {
  const need = (k: ItemKind) => (cost[k] ?? 0) - (have[k] ?? 0), short = ITEMS.filter(k => need(k) > 0);
  if (!short.length) return null;
  // With your hands full, or all that is missing in them, deliver.
  const carried = short.filter(k => atHand(g, k) > 0);
  if (to && carried.length && (!roomLeft(g) || short.every(k => atHand(g, k) >= need(k)))) return to;
  if (!to && !roomLeft(g)) return LANDER;
  const k = short.find(k => atHand(g, k) < need(k))!, lies = to ? whereIs(g, k).filter(o => o.id !== to.id)[0] : null, id = recipeFor(k);
  if (lies) return placeAt(g, lies.id);
  if (!id) return deposit(g, k as DepositKind);
  const maker = findBuilding(g, RECIPES[id].at);
  if (!maker || depth > 3 || g.s.buildings.some(b => b.jobs.some(j => j.make === id))) return maker;
  return source(g, RECIPES[id].takes, maker.tray ?? {}, maker, depth + 1) ?? maker;
}

const levelOfCenter = (g: Game) => { const c = center(g); return c ? levelOf(c) : 0; };
const joined = (g: Game, kind: BuildingKind) => g.s.buildings.some(b => b.kind === kind && gridOf(g, SHIP).ids.includes(b.id));

/** Put up a building. The step ends when it stands and, unless it only makes power, has some. */
const build = (id: StepId & BuildingKind, title: string, text: string, radio: string): Step => {
  const going = (g: Game) => g.s.buildings.find(b => b.kind === id && b.built < 1 && !isSite(b)), site = (g: Game) => g.s.buildings.find(b => b.kind === id && isSite(b));
  const wait = (g: Game) => { const b = going(g); return b && !isOnline(g, id) ? buildLeft(g, b) : null; };
  return {
    id, title, text, radio, wait,
    done: g => id === 'solar' ? isOnline(g, id) : id === 'battery' ? isOnline(g, id) && joined(g, id) : g.s.buildings.some(b => b.kind === id && isPowered(g, b)),
    where: g => { const b = site(g); return b ? source(g, BLD[id].cost, b.fed!, b) ?? b : findBuilding(g, id) ?? source(g, BLD[id].cost, owned(g), null); },
    progress: g => {
      const left = wait(g);
      if (left !== null) return `Being built, ${clock(left)} left`;
      const b = site(g);
      return b ? costProgress(BLD[id].cost, b.fed!) : findBuilding(g, id) ? 'Carry cable from the ship and connect it to a line that has power' : costProgress(BLD[id].cost, owned(g));
    },
  };
};

/** Make something and wait for it. count: how many must have been made since landing. */
const make = (id: StepId, what: MakeId, title: string, text: string, radio: string, done: (g: Game) => boolean, count?: [ItemKind, number]): Step => {
  const at: BuildingKind = what in RECIPES ? RECIPES[what as RecipeId].at : UPG[what as UpgradeId].at, takes = what in RECIPES ? RECIPES[what as RecipeId].takes : UPG[what as UpgradeId].cost;
  const job = (g: Game) => g.s.buildings.map(b => activeJob(b)).find(j => j?.make === what), maker = (g: Game): Building | null => findBuilding(g, at), left = (g: Game) => { const b = g.s.buildings.find(b => activeJob(b)?.make === what); return b ? activeJob(b)!.left / pace(g, b) : null; };
  return {
    id, title, text, radio, done,
    wait: left,
    where: g => { const b = maker(g); return job(g) || !b ? b : source(g, takes, b.tray ?? {}, b) ?? b; },
    progress: g => count ? `${RES[count[0]].name} ${Math.min(count[1], g.s.made[count[0]])}/${count[1]}` : job(g) ? `Working, ${clock(left(g)!)} left` : costProgress(takes, maker(g)?.tray ?? {}),
  };
};

const rigStep = build('rig', 'Build a mining rig', 'Place it on the deposit you found and connect it. A cable to a rig can be twice as long.', 'That’s a big one. No hand tool will ever reach it, so stand a rig on top and let it do the digging. It needs steady power.');

const wellStep = build('well', 'Collect water', 'Mark out a water collector on the frozen spring east of the ship, and connect it.', 'Ice is fine for making air, but a colony drinks. There is a frozen spring east of you, under that cold mist. Put a collector on it and let it melt what it finds.');

export const STEPS: Step[] = [
  { id: 'sample', title: 'Take a sample', text: 'Walk to the dark rocks with red veins and hold Mine.', radio: 'Commander Salazar, this is Control. You are the first human on Veyra. Your crew is asleep aboard the Long Patience, and they stay up there until you can keep them alive. Start with iron.', done: g => g.s.mined.iron >= 4, where: g => deposit(g, 'iron'), progress: g => `Iron ${Math.min(4, g.s.mined.iron)}/4` },
  { id: 'road', title: 'Lay a road', text: 'Open Build, choose Road and draw one from the ship. Buildings stand along roads.', radio: 'Good hands. Now think like a builder, Commander. Everything you put up needs a road at its door, so mark one out from the ship.', done: g => g.s.roads.length > 0, where: () => LANDER, progress: () => '' },
  build('solar', 'Raise a solar array', 'Tap Build and mark out the place. Then carry the materials to it and tap Open.', 'That will do. The ship’s battery won’t last. Get a panel up before dark. You need silica too: the pale crystals.'),
  { id: 'link', title: 'Run the first cable', text: 'Open the ship and take cable out of the hold. Then use Connect a cable in Build, from the array to the ship.', radio: 'She’s catching light, but none of it reaches you yet. There is a drum of cable in the hold. Take some with you and tie the array to the ship.', done: g => joined(g, 'solar'), where: g => g.cabling?.from || !atHand(g, 'cable') ? LANDER : findBuilding(g, 'solar'), progress: () => '' },
  build('oxygen', 'Make your own air', 'Ice sits just behind the ship. Build an oxygen plant and connect it. Until then, fill your suit at the ship.', 'Power is flowing. Now air. There is ice north of you, and the scans say it’s clean.'),
  build('foundry', 'Build a foundry', 'Raw ore only goes so far. Build a foundry and connect it.', 'That’s breathable. Control owes you a drink. Raw ore won’t hold a roof up, though. You need a furnace.'),
  make('bars', 'ironBar', 'Smelt iron bars', 'Carry iron into the foundry and start the furnace. It keeps working while you mine, and while the game is closed.', 'Light it up. Iron takes a while to melt, so go and find copper while you wait. Look for the green stones, east of the ship.', g => g.s.made.ironBar >= 20, ['ironBar', 20]),
  build('habitat', 'Build living quarters', 'Four beds, one galley. Your suit is not a home.', 'Real iron, made on Veyra. Nobody has ever said that before. Next, somewhere to sleep.'),
  build('workshop', 'Set up a workshop', 'Better tools make every trip shorter.', 'Quarters are holding pressure. If you’re tired of that hand drill, build a workshop.'),
  make('cutter', 'drill', 'Make a pulse cutter', 'Lithium is too hard for the hand drill. Make the pulse cutter at the workshop.', 'You have been at the soft stuff so far. Everything worth having on Veyra is harder than that, and each kind wants its own tool.', g => !!g.s.upgrades.drill),
  build('battery', 'Store some power', 'Make a power cell at the workshop, then build a battery bank and connect it.', 'Everything you run stops when the sun goes down. There is lithium west of you, in the pink stone. Make a cell and bank some daylight.'),
  make('light', 'light', 'Build a light rover', 'The workshop can put one together. It is open, so your suit air still counts, but it covers ground three times as fast as you do.', 'You have walked far enough, Commander. There is a kit in the hold for a small rover: four wheels, a seat and not much else. The workshop can bolt it together.', g => !!g.s.upgrades.light),
  make('scanner', 'scanner', 'Improve your scanner', 'The rocks up here will not last. Make the deep scan upgrade at the workshop, and Scan will look underneath too.', 'You have picked the easy ground clean, Commander. Our orbital survey says most of Veyra’s wealth is deep down. Let’s find out where.', g => !!g.s.upgrades.scanner),
  { id: 'seam', title: 'Look under the ground', text: 'Tap Scan. If it hears something, follow the direction and scan again.', radio: 'Your scanner now feels for anything heavy below you. It gives you a direction first. Get close and it will pin it down.', done: g => seamsKnown(g).length > 0, where: () => null, progress: () => '' },
  { ...rigStep, where: g => findBuilding(g, 'rig') ? rigStep.where(g) : rigStep.where(g) ?? nearestSeam(g, g.s) },
  { ...wellStep, where: g => findBuilding(g, 'well') ? wellStep.where(g) : wellStep.where(g) ?? nearestSeam(g, g.s, Infinity, 'well') },
  build('hydro', 'Build the hydroponics hall', 'It takes a lot of glass, and water from your collector.', 'Your crew will need to eat, and we are not sending groceries. Build somewhere to grow things.'),
  make('organics', 'organics', 'Grow the first harvest', 'Start the growing racks. This one takes time, so keep the power on.', 'Seeds are in the hold, vacuum packed. Give them water and light, and then leave them alone.', g => g.s.made.organics >= 16, ['organics', 16]),
  make('meals', 'meals', 'Cook for the crew', 'The galley in the living quarters turns organics into meals.', 'Something green on Veyra. Take a picture. Then put enough meals by for your crew’s first days.', g => g.s.made.meals >= 16, ['meals', 16]),
  build('command', 'Build a command center', 'Everything in one place, and a panel to improve the base from.', 'You are running a town now, not a campsite. Put up a command center, close to the other buildings.'),
  {
    id: 'improve', title: 'Improve the command center', text: 'Carry resources to its panel and put them in. Then it can improve the buildings around it.', radio: 'That center can rebuild itself and whatever stands near it. It only needs feeding, and it is always hungry.',
    done: g => levelOfCenter(g) > 1,
    where: g => { const c = center(g), u = c && upgradeOf(g, c); return u && u.left === null ? source(g, u.cost, u.fed, c) ?? c : c; },
    progress: g => {
      const c = center(g), u = c && upgradeOf(g, c);
      if (!u) return '';
      return u.left !== null ? `Being improved, ${clock(u.left)} left` : costProgress(u.cost, u.fed);
    },
    wait: g => center(g)?.improving ?? null,
  },
  build('depot', 'Build a vehicle depot', 'A flat floor, a hoist and a roof.', 'The good deposits are too far to walk. The depot template is in your files.'),
  make('rover', 'rover', 'Assemble the heavy rover', 'It has a sealed cabin, its own air tank and room for equipment. Open the depot and start the assembly.', 'There’s a flat-packed rover in the hold. It has your name on it. Literally, the crew painted it.', g => !!g.s.upgrades.rover),
  make('arm', 'arm', 'Fit the drill arm', 'Titanium is too hard for hand tools. Fit the arm at the depot.', 'She drives! For a spaceport we need titanium, and that takes a proper drill.', g => !!g.s.upgrades.arm),
  { id: 'titan', title: 'Mine titanium', text: 'Scan from the heavy rover to find the black spires, and mine them from the cabin.', radio: 'Nearest titanium is well beyond the ridge line. Watch your charge, and be home by night if you can.', done: g => g.s.mined.titan >= 40, where: g => deposit(g, 'titan'), progress: g => `Titanium ${Math.min(40, g.s.mined.titan)}/40` },
  { ...build('spaceport', 'Build the spaceport', 'Your crew needs somewhere to land. Melt the titanium into plate first.', 'That’s enough. Lay the port, Commander. It has to take the weight of a ship.'), done: g => !!landingSite(g) },
  build('comms', 'Build the communications hub', 'The last thing between you and company.', 'The port looks good from up here. I can’t wake them from this end, though. That call has to come from the surface.'),
  make('call', 'signal', 'Call the crew', 'Start the transmitter at the hub, and keep the power up until it gets through.', 'The mast is up. It draws more than anything you’ve built, so fill your batteries before you start.', g => g.s.called),
  { id: 'crew', title: 'The crew is coming down', text: 'Stand by.', radio: 'We heard you. Long Patience is releasing the shuttle. Four souls. You did this.', done: g => g.s.crew > 0, where: g => landingSite(g), progress: () => '' },
  { id: 'orders', title: 'Give your crew work', text: 'Open Crew in the menus, or walk up to one of them. They eat and drink what is kept in the living quarters.', radio: 'Four pairs of hands, Commander, and they are yours to order about. Let them dig and haul while you go further out. Keep water and meals in their quarters, and the air running.', done: g => !!g.s.people?.some(p => p.order), where: () => null, progress: () => '' },
  { id: 'signal', title: 'Find the signal', text: 'Something is transmitting to the northwest. Take the rover.', radio: 'Commander, one more thing. We’re picking up a beacon out there. It’s one of ours. That shouldn’t be possible. You’re the first ones here.', done: g => g.s.foundZero, where: () => ZERO, progress: () => '' },
  { id: 'home', title: 'Veyra is yours', text: 'Your crew follow your orders as long as they have food, water and air. Keep expanding the base.', done: () => false, where: () => null, progress: g => `${g.s.crew} crew on Veyra` },
];
export const stepNumber = (s: State) => STEPS.findIndex(o => o.id === s.step);
export const currentStep = (s: State) => STEPS[stepNumber(s)];
/** Seconds left on the current step when there is nothing to do but wait, or null. */
export const stepWait = (g: Game) => currentStep(g.s).wait?.(g) ?? null;

export const RADIO = {
  dark: 'The base just went dark. No power means no air from the plant. Add solar arrays, and a battery bank to ride out the night.',
  orders: 'Your crew are waiting for orders, Commander. Open Crew in the menus and give each of them something to do. They need meals and water in the living quarters, and an oxygen plant that runs.',
  food: 'Your crew are out of meals, and nobody hauls ore on an empty stomach. Grow organics, and cook them in the living quarters. Leave the meals there.',
  water: 'Your crew have nothing to drink, so they have stopped work. Bring water to the living quarters.',
  air: 'There is not enough air for all of your crew to go out. Check the power of your oxygen plant, or run another one.',
  blackout: (lost: boolean, why: Harm) => `You blacked out, and the suit walked you home.${lost ? ' You dropped what you were carrying.' : ''} ${{ air: 'Watch your oxygen', radiation: 'Stay away from radiation', sick: 'You are sick, and it will not pass by itself. Get to a medical center', heat: 'Lava is not a campfire', wound: 'Rest inside until you have healed' }[why]}, Commander.`,
  radiationFirst: 'Your radiation is in the red. Get away from the source and rest inside, right now. A few minutes like this will make you truly sick, and only a medical center can treat that. You don’t have one yet.',
  radiation: 'Your radiation is in the red. Get away from the source and rest inside. Stay in the red for a few minutes, and you are looking at a very long time in bed.',
  sick: 'Commander, your blood count is falling. That is radiation sickness. You will be slow and weak, and it won’t pass by itself. Get to a bed in a medical center. The cure is long, so set the base to work first.',
  cured: 'Your blood count is back to normal, Commander. Welcome back on your feet. Please don’t do that again.',
  broken: (name: string, drives: boolean) => drives ? `The ${name} is wrecked, Commander. It will only crawl like that. Bring it materials, or crawl home and repair it there.` : `We have lost the ${name}, Commander. It stands, but it has stopped working. Bring materials and repair it.`,
  breach: (name: string) => `There is a hole in our defenses, Commander. A ${name} is down, and anything can walk through. Bring materials and repair it.`,
  mended: 'You are patched up, Commander. All readings are normal.',
  bedDark: 'The medical center has lost its power, and your suit is running low on air. Get up. The treatment has to start over.',
  solarComes: 'Commander, the star has thrown a flare at you. A solar storm hits in five minutes, and it will burn through any suit. Get to the flight deck and sound the alarm, so your crew can take cover. Then stay inside yourself.',
  solarComesAlone: 'Commander, the star has thrown a flare at you. A solar storm hits in five minutes, and it will burn through any suit. Get into the ship, under a roof or down a mine, and stay there until it has passed.',
  solarGoes: 'The storm has passed, Commander. Radiation is back to normal. Everybody can go out again.',
  solarGoesIll: (n: number) => `The storm has passed, but it caught ${n === 1 ? 'one' : n} of your crew outside. They will be in bed for hours. A medical center with power gets them on their feet three times as fast.`,
  crewIll: (name: string) => `${name} was out in the storm for too long and has radiation sickness. Get everybody inside. The alarm is on the flight deck.`,
  dustComes: 'There is a wall of dust on the horizon, Commander, and it is coming your way. Your solar arrays will make next to nothing until it is gone, and that can take a day. Fill the batteries and switch off what you can spare.',
  dustHits: 'The dust is here. Stay close to what you know, it is easy to get lost out there. Watch your batteries.',
  dustGoes: 'The dust is settling, Commander. Everything out there is buried in sand, your solar arrays too. Brush them off, or they will only give you a part of their power.',
  dropFirst: 'Good news for once, Commander. We have packed you a care package, and it is on its way down. We were aiming for your front door. The signal from the ground keeps bending, so it will miss by a few hundred meters. Your map will show about where.',
  dropComes: 'Another care package is on its way down, Commander. The solar wind has pushed it off course again, so you will have to go out and get it. Look at your map.',
  dropDown: 'It is down, and it is in one piece. Somewhere inside the circle on your map. It blinks, and Scan can hear it. There is something special in it, so don’t leave it out there.',
  dropDownSure: 'It is down, and this time we know quite well where. Look at your map, Commander.',
  meteorsCome: 'Commander, a swarm of rocks is on its way to you. In four minutes meteorites come down all over the base.',
  metalComes: 'Commander, something large broke up in orbit, and it is melting on the way down. In four minutes it rains hot metal on the base. Nobody lives through that in a suit.',
  soundIt: ' Sound the alarm on the flight deck, so your crew take cover, and stay under a roof or in a mine.',
  hideAlone: ' Get into the ship, under a roof or down a mine, and stay there until it is over.',
  crewHit: (name: string) => `${name} was hit out there and is badly wounded. Get everybody inside. The alarm is on the flight deck.`,
  fallsGo: 'It is over, Commander, and the base came through it. Everybody can go out again.',
  fallsGoBad: (n: number) => `It is over, Commander. ${n === 1 ? 'One thing on the base is' : `${n} things on the base are`} badly damaged. Have a look at Upkeep and repair what you need most.`,
  burrow: 'Commander, something has dug its way up through the ice ahead of you. Our instruments say it is warm in there. We have no name for it. Keep your distance, or keep a weapon in your hand.',
  met: 'Those are alive. Commander, that is life, and it does not want you there. Get back to your rover, or open fire.',
  cleared: (food: number, n: number) => `The burrow has gone quiet. What is left of it holds ${food} units of organic matter and ${n} of iridium, so go and collect it. They will dig a new one sooner or later, but you have bought the base some peace.`,
  hive: (food: number, n: number) => `The heart has stopped, Commander. The whole hive is coming down. There are ${food} units of organic matter in there and ${n} of iridium. Bring a rover, you will not carry that in a backpack.`,
  heart: 'The last of the nests around it is gone, and the heart is open. Now, Commander. Shoot at the tower itself.',
  boss: {
    matriarch: (armed: boolean) => `Commander, stop. Something very large is moving in that hive, and the small ones keep close to it. I think that is their mother. ${armed ? 'Your rifle will do nothing to her, but the cannon on your rover will.' : 'Nothing you carry will get through that shell. Turn around, and come back with a cannon on your rover.'}`,
    colossus: (armed: boolean) => `The ground is shaking on every instrument I have. What I took for a hill ahead of you has just stood up. ${armed ? 'Use the cannon on your rover, and keep driving. Do not let it reach you.' : 'You have nothing that can hurt it, Commander. Leave, and come back with a cannon on your rover.'}`,
  },
  felled: {
    matriarch: 'She is down. They have all gone quiet, Commander, all over the map, for the first time since you landed. Collect what she leaves behind. Your crew could eat for weeks from it.',
    colossus: 'It fell, and I felt it up here on the instruments. Nobody will believe this report. There is a great deal of organic matter in it, and iridium, so go and get it.',
  },
  raidBoss: (way: string, early: boolean) => `Commander, something enormous is coming from the ${way}, and the rest of them walk behind it. Turrets will not stop it. You have about ${early ? 'four minutes' : 'two and a half minutes'}. Get to your rover and use the cannon.`,
  raid: (way: string, early: boolean) => `Movement on the ${way} side, Commander, a lot of it. They are coming for the base. You have about ${early ? 'four minutes' : 'two and a half minutes'}. Get your crew inside, load your weapon, and see that your turrets have power.`,
  raidOver: (n: number) => `They are gone, Commander. The base is still standing. ${n ? `${n === 1 ? 'One thing is' : `${n} things are`} broken. Repair ${n === 1 ? 'it' : 'them'} before they come back.` : 'Nothing is broken. That is how you hold a planet.'}`,
  fallen: (name: string, first: boolean) => `We have lost ${name}.${first ? ' Commander, I am so sorry. Their name stays on the wall up here. When you are ready, ask for somebody to take their place, in Crew or at the communications hub.' : ' You can ask for somebody to take their place, in Crew or at the communications hub.'}`,
  asked: (n: number, time: string) => `Understood, Commander. We are waking ${n === 1 ? 'somebody' : `${n} people`} and sending ship two up to fetch them. It will take ${time}.`,
  relief: (names: string) => `Ship two is down. ${names} ${names.includes(' and ') ? 'are' : 'is'} on the ground and waiting for orders.`,
  back: (title: string) => `Welcome back, Commander. ${title}.`,
};

export const ZERO_LOG = [
  'The hull is stamped 00. The dust on it is eleven years deep.',
  'A log is still playing, very quietly, to nobody:',
  '*“This is Commander Adeyemi. Living quarters are up. Air is good. Control says my crew is on its way. They have said that for two hundred days.”',
  '*“If someone comes after me and they tell you that you’re the first, ask them what is under the ice.”',
  'Your radio clicks. Mission Control has nothing to say.',
];
