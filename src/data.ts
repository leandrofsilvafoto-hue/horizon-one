// Game content and balance. Change numbers and words here, not in the engine.
/** What you dig out of the ground. */
export type DepositKind = 'iron' | 'silica' | 'ice' | 'titan' | 'copper' | 'lithium' | 'uranium' | 'iridium';
/** What the base makes from it. */
export type GoodsKind = 'ironBar' | 'glass' | 'cable' | 'titanBar' | 'circuit' | 'powerCell' | 'water' | 'organics' | 'meals';
export type ItemKind = DepositKind | GoodsKind;
export type Stock = Record<ItemKind, number>;
export type Cost = Partial<Stock>;
export type CorpId = 'helix' | 'kestrel' | 'vanta' | 'solace';
export type BuildingKind = 'solar' | 'battery' | 'oxygen' | 'foundry' | 'habitat' | 'workshop' | 'hydro' | 'depot' | 'pad' | 'comms' | 'spaceport' | 'command' | 'reactor' | 'rig' | 'collector';
export type UpgradeId = 'drill' | 'pack' | 'tank' | 'rover' | 'arm' | 'core' | 'scanner' | 'rack' | 'cell';
export type RecipeId = 'ironBar' | 'glass' | 'cable' | 'titanBar' | 'water' | 'circuit' | 'powerCell' | 'organics' | 'meals' | 'signal' | 'spare';

/** Every item. raw: it comes out of the ground. */
export const RES: Record<ItemKind, { name: string; raw?: true }> = {
  iron: { name: 'Iron', raw: true },
  silica: { name: 'Silica', raw: true },
  ice: { name: 'Ice', raw: true },
  titan: { name: 'Titanium', raw: true },
  copper: { name: 'Copper', raw: true },
  lithium: { name: 'Lithium', raw: true },
  uranium: { name: 'Uranium', raw: true },
  iridium: { name: 'Iridium', raw: true },
  ironBar: { name: 'Iron bars' },
  glass: { name: 'Glass' },
  cable: { name: 'Cable' },
  titanBar: { name: 'Titanium plate' },
  circuit: { name: 'Circuits' },
  powerCell: { name: 'Power cells' },
  water: { name: 'Water' },
  organics: { name: 'Organics' },
  meals: { name: 'Meals' },
};
export const ITEMS = Object.keys(RES) as ItemKind[];
export const MINERALS = ITEMS.filter(k => RES[k].raw) as DepositKind[];

/** HELIX is the only one you can play for now. The others stay so older saves keep working. */
export const CORPS: Record<CorpId, { name: string; text: string; speed: number; mining: number; air: number }> = {
  helix: { name: 'HELIX', text: 'Designing space systems. A little better at everything.', speed: 1.1, mining: 1.1, air: 1.15 },
  kestrel: { name: 'Kestrel Frontier', text: 'Scouts and pathfinders. You move 25% faster, on foot and at the wheel.', speed: 1.25, mining: 1, air: 1 },
  vanta: { name: 'Vanta Extraction', text: 'The mining giant. You extract minerals 30% faster.', speed: 1, mining: 1.3, air: 1 },
  solace: { name: 'Solace Habitats', text: 'Life-support engineers. Your oxygen lasts 40% longer.', speed: 1, mining: 1, air: 1.4 },
};

/* Every cost, time and power figure from here to TUNE is a first guess, made to be changed after playing. */

/**
 * one: only one per base. old: only in bases from before, never offered.
 * radius: footprint in metres. height: how tall it is for the camera, 0 to ignore. time: seconds to build.
 * needs: the level the command center must be at before you can build it.
 * power: kilowatts made (+) or used (-) all the time. work: extra kilowatts while it is making something.
 */
export type BuildingInfo = { name: string; text: string; cost: Cost; time: number; radius: number; power: number; work?: number; height: number; one?: true; old?: true; needs?: 2 | 3 };
export const BLD: Record<BuildingKind, BuildingInfo> = {
  solar: { name: 'Solar array', text: 'Makes 10 kW in full sun and nothing at night. Run a cable from it to whatever needs power.', cost: { iron: 6, silica: 6 }, time: 20, radius: 3.4, power: 10, height: 3 },
  battery: { name: 'Battery bank', text: 'Stores 60 kWh for everything on the same cables: enough for 5 kW through a whole night.', cost: { ironBar: 4, powerCell: 1 }, time: 25, radius: 2.2, power: 0, height: 2.4 },
  oxygen: { name: 'Oxygen plant', text: 'Turns ice into air and water. Refills your suit nearby while it has power.', cost: { iron: 8, ice: 8 }, time: 30, radius: 3.2, power: -2, work: 3, height: 3.9 },
  foundry: { name: 'Foundry', text: 'Furnaces that melt ore into bars, plate, glass and cable.', cost: { iron: 14, silica: 10 }, time: 45, radius: 6, power: -1, work: 8, height: 7 },
  habitat: { name: 'Living quarters', text: 'Beds, medbay and a galley for four crew. The galley cooks meals.', cost: { ironBar: 10, glass: 6 }, time: 60, radius: 5.4, power: -2, work: 1, height: 4.8 },
  workshop: { name: 'Workshop', text: 'Make tools, circuits and power cells.', cost: { ironBar: 8, copper: 6 }, time: 45, radius: 4.6, power: -1, work: 4, height: 3.6 },
  hydro: { name: 'Hydroponics', text: 'A hall of growing racks. Turns water and light into organics to feed the crew.', cost: { ironBar: 10, glass: 12, water: 8 }, time: 90, radius: 7, power: -3, work: 4, height: 5 },
  depot: { name: 'Vehicle depot', text: 'Build the rover here, then fit it with equipment.', cost: { ironBar: 14, glass: 4, copper: 4 }, time: 60, radius: 6, power: -1, work: 5, height: 5.1 },
  pad: { name: 'Landing pad', text: 'Cleared, lit and level. Room for one small ship.', cost: { ironBar: 12, titanBar: 6 }, time: 75, radius: 8, power: -1, height: 0, one: true, old: true },
  comms: { name: 'Communications hub', text: 'A tall mast that can reach your crew in orbit. Calling them takes 14 kW until it is done.', cost: { ironBar: 8, titanBar: 4, circuit: 6, powerCell: 2 }, time: 120, radius: 5, power: -2, work: 12, height: 14, one: true },
  spaceport: { name: 'Spaceport', text: 'A full port with a tower and fuel lines. The crew ship comes down here.', cost: { ironBar: 20, titanBar: 10, glass: 8 }, time: 150, radius: 15, power: -3, height: 9, one: true },
  command: { name: 'Command center', text: 'The heart of the base. Feed it resources to improve itself and the buildings around it.', cost: { ironBar: 16, glass: 8, circuit: 4 }, time: 90, radius: 6, power: -2, height: 9, one: true },
  reactor: { name: 'Nuclear station', text: 'Strong, steady power by day and night, for a base that has outgrown its panels. Runs on uranium.', cost: { ironBar: 16, titanBar: 10, circuit: 8, powerCell: 4, uranium: 8 }, time: 150, radius: 6, power: 40, height: 8, needs: 2 },
  rig: { name: 'Mining rig', text: 'Stands on an underground deposit and digs day and night. Its ore collects in a bin, so come by to load up. Reaches titanium at level 2, uranium and iridium at level 3.', cost: { ironBar: 12, copper: 6, circuit: 2, powerCell: 1 }, time: 75, radius: 5, power: 0, work: 8, height: 11 },
  collector: { name: 'Organic collector', text: 'Stands on a vent. On warm ground it skims the living mats for organics, on a frozen spring it draws ice. Neither runs out.', cost: { ironBar: 10, glass: 8, circuit: 2 }, time: 60, radius: 4, power: 0, work: 4, height: 6 },
};
export const BUILDINGS = Object.keys(BLD) as BuildingKind[];

/** What it takes to reach level 2 and level 3, and seconds of work. Buildings that are not here have one level. Level 2 always takes lithium, in power cells, and level 3 takes iridium, so better minerals open better buildings. */
type Step = { cost: Cost; time: number };
export const LEVELS: Partial<Record<BuildingKind, [Step, Step]>> = {
  solar: [{ cost: { ironBar: 4, glass: 6, circuit: 1, powerCell: 1 }, time: 40 }, { cost: { titanBar: 4, glass: 10, circuit: 3, iridium: 2 }, time: 80 }],
  battery: [{ cost: { ironBar: 4, powerCell: 2 }, time: 40 }, { cost: { titanBar: 3, powerCell: 4, iridium: 2 }, time: 80 }],
  oxygen: [{ cost: { ironBar: 6, glass: 4, powerCell: 1 }, time: 50 }, { cost: { titanBar: 4, circuit: 3, powerCell: 1, iridium: 3 }, time: 100 }],
  foundry: [{ cost: { ironBar: 12, copper: 10, circuit: 2, powerCell: 2 }, time: 60 }, { cost: { titanBar: 10, circuit: 5, powerCell: 2, iridium: 5 }, time: 120 }],
  habitat: [{ cost: { ironBar: 12, glass: 8, circuit: 2, powerCell: 1 }, time: 60 }, { cost: { titanBar: 8, glass: 12, circuit: 4, iridium: 4 }, time: 120 }],
  workshop: [{ cost: { ironBar: 10, copper: 8, circuit: 2, powerCell: 1 }, time: 60 }, { cost: { titanBar: 6, circuit: 6, powerCell: 2, iridium: 5 }, time: 120 }],
  hydro: [{ cost: { ironBar: 10, glass: 16, water: 10, powerCell: 2 }, time: 75 }, { cost: { titanBar: 8, glass: 24, water: 16, circuit: 4, iridium: 5 }, time: 150 }],
  depot: [{ cost: { ironBar: 16, glass: 6, circuit: 3, powerCell: 2 }, time: 75 }, { cost: { titanBar: 12, circuit: 6, powerCell: 4, iridium: 6 }, time: 150 }],
  comms: [{ cost: { ironBar: 6, circuit: 6, powerCell: 2 }, time: 60 }, { cost: { titanBar: 8, circuit: 10, powerCell: 4, iridium: 5 }, time: 120 }],
  reactor: [{ cost: { titanBar: 10, circuit: 8, water: 20, uranium: 10 }, time: 120 }, { cost: { titanBar: 20, circuit: 14, powerCell: 6, water: 30, iridium: 8, uranium: 16 }, time: 200 }],
  rig: [{ cost: { ironBar: 12, circuit: 4, powerCell: 3 }, time: 70 }, { cost: { titanBar: 10, circuit: 6, powerCell: 2, iridium: 4 }, time: 140 }],
  collector: [{ cost: { ironBar: 8, glass: 8, circuit: 3, powerCell: 1 }, time: 60 }, { cost: { titanBar: 6, glass: 12, circuit: 5, iridium: 3 }, time: 120 }],
  command: [{ cost: { ironBar: 20, glass: 10, circuit: 6, powerCell: 2 }, time: 90 }, { cost: { titanBar: 16, circuit: 12, powerCell: 6, iridium: 8 }, time: 180 }],
};
/** What levels 1, 2 and 3 give. output: times as much per batch, or as fast for things made one at a time. upkeep: times the power used. */
export const GAIN = {
  dig: [4, 2.6, 1.6], // seconds a rig takes for one easy unit
  bin: [60, 120, 200], // units a rig's bin holds
  skim: [10, 6.5, 4], // seconds a collector takes for one unit of organics
  jar: [40, 80, 140], // units a collector holds
  output: [1, 1.5, 2],
  upkeep: [1, 1.25, 1.5],
  solar: [1, 1.6, 2.4],
  reactor: [1, 2, 3.5],
  battery: [1, 2, 3.5],
  air: [45, 60, 80], // metres an oxygen plant reaches
  bays: [1, 2, 3], // rovers a depot has room for
  survey: [1, 1.5, 2], // how fast deposits refill
};

/** What each building makes from what, and how many seconds one batch takes. once: it can only be done one time. */
export type Recipe = { at: BuildingKind; name: string; text: string; takes: Cost; gives: Cost; time: number; once?: true };
export const RECIPES: Record<RecipeId, Recipe> = {
  ironBar: { at: 'foundry', name: 'Iron bars', text: 'Smelted iron. Nearly every building needs it.', takes: { iron: 3 }, gives: { ironBar: 2 }, time: 14 },
  glass: { at: 'foundry', name: 'Glass', text: 'Melted silica, for windows, growing racks and circuits.', takes: { silica: 3 }, gives: { glass: 2 }, time: 14 },
  cable: { at: 'foundry', name: 'Cable', text: 'Copper drawn into cable. One piece reaches 4 m.', takes: { copper: 2 }, gives: { cable: 4 }, time: 10 },
  titanBar: { at: 'foundry', name: 'Titanium plate', text: 'Slow to melt, and strong enough to land a ship on.', takes: { titan: 3 }, gives: { titanBar: 2 }, time: 24 },
  water: { at: 'oxygen', name: 'Water', text: 'Melted and cleaned ice.', takes: { ice: 2 }, gives: { water: 4 }, time: 10 },
  circuit: { at: 'workshop', name: 'Circuits', text: 'Copper on glass. The communications hub is full of them.', takes: { cable: 1, glass: 1 }, gives: { circuit: 1 }, time: 16 },
  powerCell: { at: 'workshop', name: 'Power cell', text: 'Lithium in an iron case, for batteries and vehicles.', takes: { lithium: 3, ironBar: 1 }, gives: { powerCell: 1 }, time: 20 },
  organics: { at: 'hydro', name: 'Organics', text: 'Beans, greens and algae. Slow to grow.', takes: { water: 4 }, gives: { organics: 6 }, time: 60 },
  meals: { at: 'habitat', name: 'Meals', text: 'One round for a crew of four.', takes: { organics: 3, water: 1 }, gives: { meals: 4 }, time: 20 },
  signal: { at: 'comms', name: 'Call the crew', text: 'Warm up the transmitter and reach the Long Patience. The power has to last until it is done.', takes: {}, gives: {}, time: 120, once: true },
  spare: { at: 'depot', name: 'Another rover', text: 'One more rover, with the same equipment as the first. Each needs a bay in a depot.', takes: { ironBar: 10, glass: 4, powerCell: 1 }, gives: {}, time: 60, once: true },
};

/** Things you make once and keep. time: seconds to make. level: what the depot must be at. */
export const UPG: Record<UpgradeId, { at: 'workshop' | 'depot'; name: string; text: string; cost: Cost; time: number; needs?: UpgradeId; level?: 2 | 3 }> = {
  drill: { at: 'workshop', name: 'Pulse cutter', text: 'Mines twice as fast by hand, and cuts lithium.', cost: { ironBar: 4, copper: 4 }, time: 25 },
  pack: { at: 'workshop', name: 'Freight pack', text: 'Carry 30 units instead of 14.', cost: { ironBar: 5 }, time: 20 },
  tank: { at: 'workshop', name: 'Twin air tank', text: 'Double your suit oxygen.', cost: { ironBar: 4, glass: 2 }, time: 25 },
  scanner: { at: 'workshop', name: 'Deep scan upgrade', text: 'Improves the scanner you already have. Scan then also looks under the ground, for large deposits that only a mining rig can reach.', cost: { ironBar: 4, glass: 2, circuit: 2 }, time: 30 },
  rover: { at: 'depot', name: 'Rover', text: 'Six wheels and a sealed cabin. No suit oxygen used inside. Carries 60 units.', cost: { ironBar: 10, glass: 4, powerCell: 1 }, time: 60 },
  arm: { at: 'depot', name: 'Drill arm', text: 'Mine from the driver seat, and break titanium for the first time. Lithium too.', cost: { ironBar: 8, copper: 6 }, time: 40, needs: 'rover' },
  core: { at: 'depot', name: 'Core drill', text: 'A diamond bit for the drill arm, and one for your cutter. The only way into uranium and iridium.', cost: { titanBar: 6, circuit: 4, powerCell: 4 }, time: 60, needs: 'arm', level: 2 },
  rack: { at: 'depot', name: 'Cargo rack', text: 'Rover carries 140 units.', cost: { ironBar: 4, titanBar: 3 }, time: 40, needs: 'rover', level: 2 },
  cell: { at: 'depot', name: 'Long-range cell', text: 'Three times the driving range.', cost: { titanBar: 2, powerCell: 3 }, time: 40, needs: 'rover', level: 3 },
};

/** What the commander wears and carries. Each slot starts with something basic, and some have a better one to make. */
export type SlotId = 'tool' | 'pack' | 'air' | 'primary' | 'sidearm';
export type Slot = { label: string; name: string; text: string; upgrade?: UpgradeId; weapon?: true };
export const SLOTS: Record<SlotId, Slot> = {
  tool: { label: 'Tool', name: 'Hand cutter', text: 'Cuts iron, silica, ice and copper. Anything harder needs a better tool.', upgrade: 'drill' },
  pack: { label: 'Backpack', name: 'Field pack', text: 'Carry 14 units before you have to unload.', upgrade: 'pack' },
  air: { label: 'Life support', name: 'Single air tank', text: 'Refills by itself at the ship, near an oxygen plant and in the rover.', upgrade: 'tank' },
  primary: { label: 'Primary weapon', name: 'No weapon yet', text: 'The suit has a mount for a rifle. Nothing on Veyra needs one so far.', weapon: true },
  sidearm: { label: 'Sidearm', name: 'No sidearm yet', text: 'The holster is empty. Nothing on Veyra needs one so far.', weapon: true },
};

/**
 * What it takes to dig each mineral. tier: 1 easy to 4 hardest. hand and rover: the equipment that breaks it, on foot and at the wheel.
 * skill: the mining skill you need, which grows with every unit you dig.
 */
export type Dig = { tier: 1 | 2 | 3 | 4; hand?: UpgradeId; rover: UpgradeId; skill?: number };
export const DIG: Record<DepositKind, Dig> = {
  iron: { tier: 1, rover: 'arm' }, silica: { tier: 1, rover: 'arm' }, ice: { tier: 1, rover: 'arm' }, copper: { tier: 1, rover: 'arm' },
  lithium: { tier: 2, hand: 'drill', rover: 'arm' },
  titan: { tier: 3, hand: 'core', rover: 'arm' },
  uranium: { tier: 4, hand: 'core', rover: 'core', skill: 3 },
  iridium: { tier: 4, hand: 'core', rover: 'core', skill: 4 },
};
/** Units dug in all to reach mining skill 1, 2, 3 and so on. Each one also digs a tenth faster. */
export const SKILL = [0, 80, 240, 500, 900];

/** Seconds in one Veyra hour. One minute of play, so 1 kW for one minute is 1 kWh. */
export const HOUR = 60;
export const DAY = 24 * HOUR; // seconds in one Veyra day: half of it light, half dark

/** Who gets power first when there is not enough for everyone: air, then shelter, food and the rest. The ones that only make or store it are left out. */
export const POWER_ORDER: BuildingKind[] = ['oxygen', 'habitat', 'command', 'hydro', 'comms', 'spaceport', 'pad', 'workshop', 'foundry', 'depot', 'collector', 'rig'];

export const TUNE = {
  walkSpeed: 7,
  roverSpeed: 19,
  roverFlatBattery: 4,
  packSize: [14, 30], // without, with the freight pack
  roverSize: [60, 140], // without, with the cargo rack
  roverRange: [900, 2600], // metres, without and with the long-range cell
  suitAir: 110, // seconds
  basePower: 40, // kWh in the ship's own battery
  batteryPower: 60, // kWh in one battery bank
  shipMakes: 3, // kW from the ship itself, day and night: always enough for one oxygen plant
  powerRestart: 3, // kWh before a line that ran dry switches everything back on
  reserves: [0, 0.25, 0.5], // shares of the batteries you can keep back for air and lights
  roverCell: [15, 40], // kWh, without and with the long-range cell
  charger: 15, // kW one rover charges with
  mineTime: { hand: 0.95, cutter: 0.5, rover: 0.28 }, // seconds per unit
  queue: 5, // jobs one building can have waiting
  cablePiece: 4, // metres one piece of cable reaches
  cableLongest: 60, // metres
  rigCable: 120, // metres, when one end is a mining rig: its mast is tall
  smellVents: { foot: 65, rover: 100 }, // metres you notice the vapour of a field from
  rigReach: 9, // metres from the middle of a rig to load ore from its bin
  deepScan: { foot: 50, rover: 90 }, // metres the ground scanner looks around you
  crewLoad: 10, // units each home's crew brings from the rigs in one round
  startCable: 16, // pieces the ship brings
  chestSize: 60, // items one chest or locker holds
  commandReach: [40, 60, 90], // metres a command center can improve buildings within, by its level
  mealEvery: 210, // seconds between crew meals, half a day
  regrowEvery: 5,
  regrowBy: 0.01, // units. An empty deposit takes over an hour to fill up
  sight: { foot: 26, rover: 45 }, // metres you notice deposits from
  scan: { foot: 80, rover: 150, rest: 12 }, // metres a scan reaches, and seconds between two
  crewGatherEvery: 25,
  autosaveEvery: 5,
};

/** The wreck of Horizon Zero, in metres from your lander. */
export const ZERO = { x: -232, z: -214 };
