// The story, one step at a time. Radio lines are one to three sentences.
import { BLD, MINERALS, RES, UPG, ZERO, type BuildingKind, type Cost, type DepositKind } from './data.ts';
import type { Point } from './maths.ts';
import { canAfford, findBuilding, isOnline, nearestDeposit, type Game } from './game.ts';

export type Step = {
  title: string;
  text: string;
  radio?: string;
  done: (g: Game) => boolean;
  /** Where the marker points, or null for no marker. */
  where: (g: Game) => Point | null;
  progress: (g: Game) => string;
};

export const costProgress = (g: Game, cost: Cost) =>
  Object.entries(cost).map(([k, n]) => `${RES[k as DepositKind].name} ${Math.min(n, g.s.stores[k as DepositKind])}/${n}`).join(', ');

const build = (kind: BuildingKind, title: string, text: string, radio: string): Step => ({
  title, text, radio,
  done: g => isOnline(g, kind),
  where: g => {
    const cost = BLD[kind].cost;
    const short = MINERALS.find(k => g.s.stores[k] + g.s.pack[k] + (g.s.rover?.cargo[k] ?? 0) < (cost[k] ?? 0));
    if (short) return nearestDeposit(g, short);
    return canAfford(g, cost) ? null : { x: 0, z: 0 };
  },
  progress: g => costProgress(g, BLD[kind].cost),
});

export const CREW_STEP = 10;
export const SIGNAL_STEP = 11;

export const STEPS: Step[] = [
  { title: 'Take a sample', text: 'Walk to the dark rocks with red veins and hold Mine.', radio: 'Commander, this is Control. You are the first human on Veyra. Your crew is asleep aboard the Long Patience, and they stay up there until you can keep them alive. Start with iron.', done: g => g.s.mined.iron >= 4, where: g => nearestDeposit(g, 'iron'), progress: g => `Iron ${Math.min(4, g.s.mined.iron)}/4` },
  build('solar', 'Raise a solar array', 'Bring minerals back to the ship to unload them, then tap Build.', 'Good hands. The lander battery won’t last. Get a panel up before dark. You need silica too: the pale crystals.'),
  build('oxygen', 'Make your own air', 'Ice sits just behind the ship. Mine some and build an oxygen plant.', 'Power is flowing. Now air. There is ice north of you, and the scans say it’s clean.'),
  build('habitat', 'Build living quarters', 'Four beds, one galley. Your suit is not a home.', 'That’s breathable. Control owes you a drink. Next, somewhere to sleep.'),
  build('workshop', 'Set up a workshop', 'Better tools make every trip shorter.', 'Quarters are holding pressure. If you’re tired of that hand cutter, build a workshop.'),
  build('depot', 'Build a vehicle depot', 'A flat floor, a hoist and a roof.', 'The good deposits are too far to walk. The depot template is in your files.'),
  { title: 'Assemble the rover', text: 'Stand at the depot and tap Open.', radio: 'There’s a flat-packed rover in the lander hold. It has your name on it. Literally, the crew painted it.', done: g => !!g.s.upgrades.rover, where: g => findBuilding(g, 'depot'), progress: g => costProgress(g, UPG.rover.cost) },
  { title: 'Fit the drill arm', text: 'Titanium is too hard for hand tools. Fit the arm at the depot.', radio: 'She drives! For a landing pad we need titanium, and that takes a proper drill.', done: g => !!g.s.upgrades.arm, where: g => findBuilding(g, 'depot'), progress: g => costProgress(g, UPG.arm.cost) },
  { title: 'Mine titanium', text: 'Drive out to the black spires and mine from the cabin.', radio: 'Nearest titanium is well beyond the ridge line. Watch your charge, and be home by night if you can.', done: g => g.s.mined.titan >= 12, where: g => nearestDeposit(g, 'titan'), progress: g => `Titanium ${Math.min(12, g.s.mined.titan)}/12` },
  build('pad', 'Build the landing pad', 'The last thing between you and company.', 'That’s enough. Lay the pad, Commander, and I’ll wake them up.'),
  { title: 'The crew is coming down', text: 'Stand by.', radio: 'Long Patience is releasing the shuttle. Four souls. You did this.', done: g => g.s.crew > 0, where: g => findBuilding(g, 'pad'), progress: () => '' },
  { title: 'Find the signal', text: 'Something is transmitting to the northwest. Take the rover.', radio: 'Commander, one more thing. We’re picking up a beacon out there. It’s one of ours. That shouldn’t be possible. You’re the first ones here.', done: g => g.s.foundZero, where: () => ZERO, progress: () => '' },
  { title: 'Veyra is yours', text: 'Your crew now gathers iron, silica and ice. Keep expanding the base.', done: () => false, where: () => null, progress: g => `${g.s.crew} crew on Veyra` },
];

export const RADIO = {
  dark: 'The base just went dark. No power means no air from the plant. Add solar arrays, and a battery bank to ride out the night.',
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
