// Game content and balance. Change numbers and words here, not in the engine.
/** What you dig out of the ground. */
export type DepositKind = 'iron' | 'silica' | 'ice' | 'titan' | 'copper' | 'lithium' | 'uranium' | 'iridium' | 'stone' | 'sand';
/** What the base makes from it. */
export type GoodsKind = 'ironBar' | 'glass' | 'cable' | 'titanBar' | 'circuit' | 'powerCell' | 'water' | 'organics' | 'meals' | 'ammo';
export type ItemKind = DepositKind | GoodsKind;
export type Stock = Record<ItemKind, number>;
export type Cost = Partial<Stock>;
export type CorpId = 'helix' | 'kestrel' | 'vanta' | 'solace';
export type BuildingKind = 'solar' | 'battery' | 'oxygen' | 'foundry' | 'habitat' | 'workshop' | 'hydro' | 'depot' | 'pad' | 'comms' | 'spaceport' | 'command' | 'reactor' | 'rig' | 'collector' | 'well' | 'medical' | 'armory' | 'quarry' | 'turret' | 'searchlight' | 'lamp';
export type UpgradeId = 'drill' | 'pack' | 'tank' | 'rover' | 'arm' | 'core' | 'scanner' | 'rack' | 'cell' | 'light' | 'shield' | 'digger' | 'cannon' | 'siege' | ArmourId | WeaponId;
/** What the commander wears, see gear.ts. */
export type ArmourId = 'guardHead' | 'guardChest' | 'guardArms' | 'guardLegs' | 'bulwarkHead' | 'bulwarkChest' | 'bulwarkArms' | 'bulwarkLegs' | 'leadWeave' | 'ceramic' | 'rebreather' | 'loadFrame' | 'steadyGrip' | 'kneeServo';
export type RecipeId = 'ironBar' | 'glass' | 'cable' | 'titanBar' | 'water' | 'circuit' | 'powerCell' | 'organics' | 'meals' | 'signal' | 'spare' | 'sandGlass' | 'ammo';
export type WeaponId = 'pistol' | 'shotgun' | 'rifle' | 'plasma';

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
  stone: { name: 'Stone', raw: true },
  sand: { name: 'Sand', raw: true },
  ironBar: { name: 'Iron bars' },
  glass: { name: 'Glass' },
  cable: { name: 'Cable' },
  titanBar: { name: 'Titanium plate' },
  circuit: { name: 'Circuits' },
  powerCell: { name: 'Power cells' },
  water: { name: 'Water' },
  organics: { name: 'Organics' },
  meals: { name: 'Meals' },
  ammo: { name: 'Ammunition' },
};
export const ITEMS = Object.keys(RES) as ItemKind[];
/** The ores, which lie in deposits. Stone and sand are dug anywhere, see digging.ts. */
export const MINERALS = ITEMS.filter(k => RES[k].raw && k !== 'stone' && k !== 'sand') as DepositKind[];

/** HELIX is the only one you can play for now. The others stay so older saves keep working. */
export const CORPS: Record<CorpId, { name: string; text: string; speed: number; mining: number; air: number }> = {
  helix: { name: 'HELIX', text: 'Designing space systems. A little better at everything.', speed: 1.1, mining: 1.1, air: 1.15 },
  kestrel: { name: 'Kestrel Frontier', text: 'Scouts and pathfinders. You move 25% faster, on foot and at the wheel.', speed: 1.25, mining: 1, air: 1 },
  vanta: { name: 'Vanta Extraction', text: 'The mining giant. You extract minerals 30% faster.', speed: 1, mining: 1.3, air: 1 },
  solace: { name: 'Solace Habitats', text: 'Life-support engineers. Your oxygen lasts 40% longer.', speed: 1, mining: 1, air: 1.4 },
};

/**
 * How slow and hard the start is, all in one place. Each number multiplies everything of its kind: 1 is as written below, 0.5 is half as much.
 * build: seconds to put up or improve a building. make: seconds to smelt, craft, grow and cook. cost: materials for buildings and improvements.
 * dig: seconds to dig one unit. fuller: how many times more a deposit holds than planet.ts says.
 */
export const PACE = { build: 1, make: 1, cost: 1, dig: 1, fuller: 4 };
const min = 60, hour = 3600;

/* Every cost, time and power figure from here to TUNE is a guess, made to be changed after playing. */

/**
 * one: only one per base. old: only in bases from before, never offered.
 * radius: footprint in metres. height: how tall it is for the camera, 0 to ignore. time: seconds to build, once the materials are there.
 * needs: the level the command center must be at before you can build it.
 * power: kilowatts made (+) or used (-) all the time. work: extra kilowatts while it is making something.
 */
export type BuildingInfo = { name: string; text: string; cost: Cost; time: number; radius: number; power: number; work?: number; height: number; one?: true; old?: true; needs?: 2 | 3 };
export const BLD: Record<BuildingKind, BuildingInfo> = {
  solar: { name: 'Solar array', text: 'Makes 10 kW in full sun and nothing at night. Run a cable from it to whatever needs power.', cost: { iron: 16, silica: 14 }, time: 6 * min, radius: 3.4, power: 10, height: 3 },
  battery: { name: 'Battery bank', text: 'Stores 60 kWh for everything on the same cables: enough for 5 kW through a whole night.', cost: { ironBar: 10, powerCell: 2 }, time: 25 * min, radius: 2.2, power: 0, height: 2.4 },
  oxygen: { name: 'Oxygen plant', text: 'Makes air for four crew while it has power. Walk up to it to fill your suit. It also melts ice into water.', cost: { iron: 20, ice: 20 }, time: 15 * min, radius: 3.2, power: -2, work: 3, height: 3.9 },
  foundry: { name: 'Foundry', text: 'Furnaces that melt ore into bars, plate, glass and cable. Carry the ore in, and carry the bars out.', cost: { iron: 36, silica: 24 }, time: 40 * min, radius: 6, power: -1, work: 8, height: 7 },
  habitat: { name: 'Living quarters', text: 'Beds and a galley for four crew. The galley cooks meals. The crew eat and drink what is kept here.', cost: { ironBar: 24, glass: 14 }, time: 1.5 * hour, radius: 5.4, power: -2, work: 1, height: 4.8 },
  workshop: { name: 'Workshop', text: 'Make tools, circuits and power cells from what you carry in.', cost: { ironBar: 20, copper: 16 }, time: hour, radius: 4.6, power: -1, work: 4, height: 3.6 },
  hydro: { name: 'Hydroponics', text: 'A hall of growing racks. Turns water and light into organics to feed the crew.', cost: { ironBar: 26, glass: 30, water: 20 }, time: 4 * hour, radius: 7, power: -3, work: 4, height: 5 },
  depot: { name: 'Vehicle depot', text: 'Build the heavy rover and the excavator here, and fit the rover with equipment.', cost: { ironBar: 36, glass: 10, copper: 10 }, time: 5 * hour, radius: 6, power: -1, work: 5, height: 5.1 },
  pad: { name: 'Landing pad', text: 'Cleared, lit and level. Room for one small ship.', cost: { ironBar: 30, titanBar: 16 }, time: 3 * hour, radius: 8, power: -1, height: 0, one: true, old: true },
  comms: { name: 'Communications hub', text: 'A tall mast that can reach your crew in orbit. Calling them takes 14 kW until it is done.', cost: { ironBar: 20, titanBar: 10, circuit: 14, powerCell: 4 }, time: 10 * hour, radius: 5, power: -2, work: 12, height: 14, one: true },
  spaceport: { name: 'Spaceport', text: 'A full port with a tower and fuel lines. The crew ship comes down here.', cost: { ironBar: 50, titanBar: 26, glass: 20 }, time: 12 * hour, radius: 15, power: -3, height: 9, one: true },
  command: { name: 'Command center', text: 'The heart of the base. Feed it resources to improve itself and the buildings around it.', cost: { ironBar: 40, glass: 20, circuit: 10 }, time: 6 * hour, radius: 6, power: -2, height: 9, one: true },
  reactor: { name: 'Nuclear station', text: 'Strong, steady power by day and night, for a base that has outgrown its panels. Runs on uranium.', cost: { ironBar: 40, titanBar: 26, circuit: 20, powerCell: 10, uranium: 20 }, time: 16 * hour, radius: 6, power: 40, height: 8, needs: 2 },
  rig: { name: 'Mining rig', text: 'Stands on an underground deposit and digs day and night. Its ore collects in a bin, so come by to load up. Reaches titanium at level 2, uranium and iridium at level 3.', cost: { ironBar: 30, copper: 16, circuit: 5, powerCell: 2 }, time: 2.5 * hour, radius: 5, power: 0, work: 8, height: 11 },
  collector: { name: 'Organic collector', text: 'Stands on a warm vent and skims the living mats for organics. It never runs out.', cost: { ironBar: 24, glass: 20, circuit: 4 }, time: 3 * hour, radius: 4, power: 0, work: 4, height: 6 },
  well: { name: 'Water collector', text: 'Stands on a frozen spring, melts the ice as it forms and keeps the water in its tank. It never runs out.', cost: { ironBar: 16, glass: 8, copper: 8 }, time: 45 * min, radius: 4, power: 0, work: 4, height: 6 },
  medical: { name: 'Medical center', text: 'Treats wounds, washes out radiation, and is the only cure for radiation sickness. That takes three hours in bed, less at a higher level, and you can do nothing else meanwhile.', cost: { ironBar: 28, glass: 18, circuit: 6, water: 10 }, time: 3 * hour, radius: 5, power: -1, work: 6, height: 4.6 },
  armory: { name: 'Armory', text: 'Weapons are made and kept here, behind thick walls. It also makes ammunition, and flies practice drones to shoot at.', cost: { ironBar: 34, titanBar: 10, glass: 6, circuit: 6 }, time: 3 * hour, radius: 5, power: -1, work: 5, height: 4.4 },
  quarry: { name: 'Quarry', text: 'Stands beside a rock pillar and cuts it down day and night, then digs on into the ground. Keeps the stone and sand, and takes what your excavator brings.', cost: { ironBar: 40, titanBar: 8, circuit: 6, powerCell: 2 }, time: 4 * hour, radius: 5, power: 0, work: 10, height: 8 },
  turret: { name: 'Turret', text: 'Watches all around and fires at anything hostile in range, over any wall. Runs on electricity alone. With one of your crew at it, it sees further and fires faster.', cost: { ironBar: 20, copper: 10, circuit: 4, powerCell: 2 }, time: hour, radius: 1.8, power: -1, work: 6, height: 5.4 },
  searchlight: { name: 'Searchlight', text: 'A strong beam on a tower that sweeps the ground after dark, and follows whatever does not belong there. By day it uses no power.', cost: { ironBar: 14, glass: 6, circuit: 2 }, time: 30 * min, radius: 1.5, power: 0, work: 2, height: 7.6 },
  lamp: { name: 'Base light', text: 'Needs no cable and uses no power. It draws on the magnetic field of a building with power within 18 m, or of the ship, and comes on by itself after dark.', cost: { ironBar: 2, glass: 1 }, time: 3 * min, radius: 0.45, power: 0, height: 4.3 },
};
export const BUILDINGS = Object.keys(BLD) as BuildingKind[];
/** Small things that stand anywhere, without a road or a door. */
export const isPost = (kind: BuildingKind): boolean => kind === 'turret' || kind === 'searchlight' || kind === 'lamp';

/** What it takes to reach level 2 and level 3, and seconds of work. Buildings that are not here have one level. Level 2 always takes lithium, in power cells, and level 3 takes iridium, so better minerals open better buildings. */
type Step = { cost: Cost; time: number };
export const LEVELS: Partial<Record<BuildingKind, [Step, Step]>> = {
  solar: [{ cost: { ironBar: 8, glass: 12, circuit: 2, powerCell: 2 }, time: 1.5 * hour }, { cost: { titanBar: 8, glass: 20, circuit: 6, iridium: 4 }, time: 5 * hour }],
  battery: [{ cost: { ironBar: 8, powerCell: 4 }, time: 1.5 * hour }, { cost: { titanBar: 6, powerCell: 8, iridium: 4 }, time: 5 * hour }],
  oxygen: [{ cost: { ironBar: 12, glass: 8, powerCell: 2 }, time: 1.5 * hour }, { cost: { titanBar: 8, circuit: 6, powerCell: 2, iridium: 6 }, time: 5 * hour }],
  foundry: [{ cost: { ironBar: 24, copper: 20, circuit: 4, powerCell: 4 }, time: 2 * hour }, { cost: { titanBar: 20, circuit: 10, powerCell: 4, iridium: 10 }, time: 6 * hour }],
  habitat: [{ cost: { ironBar: 24, glass: 16, circuit: 4, powerCell: 2 }, time: 2 * hour }, { cost: { titanBar: 16, glass: 24, circuit: 8, iridium: 8 }, time: 6 * hour }],
  workshop: [{ cost: { ironBar: 20, copper: 16, circuit: 4, powerCell: 2 }, time: 2 * hour }, { cost: { titanBar: 12, circuit: 12, powerCell: 4, iridium: 10 }, time: 6 * hour }],
  hydro: [{ cost: { ironBar: 20, glass: 32, water: 20, powerCell: 4 }, time: 2.5 * hour }, { cost: { titanBar: 16, glass: 48, water: 32, circuit: 8, iridium: 10 }, time: 8 * hour }],
  depot: [{ cost: { ironBar: 32, glass: 12, circuit: 6, powerCell: 4 }, time: 2.5 * hour }, { cost: { titanBar: 24, circuit: 12, powerCell: 8, iridium: 12 }, time: 8 * hour }],
  comms: [{ cost: { ironBar: 12, circuit: 12, powerCell: 4 }, time: 2 * hour }, { cost: { titanBar: 16, circuit: 20, powerCell: 8, iridium: 10 }, time: 6 * hour }],
  reactor: [{ cost: { titanBar: 20, circuit: 16, water: 40, uranium: 20 }, time: 6 * hour }, { cost: { titanBar: 40, circuit: 28, powerCell: 12, water: 60, iridium: 16, uranium: 32 }, time: 12 * hour }],
  rig: [{ cost: { ironBar: 24, circuit: 8, powerCell: 6 }, time: 2.5 * hour }, { cost: { titanBar: 20, circuit: 12, powerCell: 4, iridium: 8 }, time: 7 * hour }],
  collector: [{ cost: { ironBar: 16, glass: 16, circuit: 6, powerCell: 2 }, time: 2 * hour }, { cost: { titanBar: 12, glass: 24, circuit: 10, iridium: 6 }, time: 6 * hour }],
  well: [{ cost: { ironBar: 12, glass: 12, powerCell: 4 }, time: 1.5 * hour }, { cost: { titanBar: 8, glass: 16, circuit: 8, iridium: 4 }, time: 5 * hour }],
  medical: [{ cost: { ironBar: 20, glass: 16, circuit: 6, powerCell: 2 }, time: 2 * hour }, { cost: { titanBar: 14, glass: 20, circuit: 10, iridium: 8 }, time: 6 * hour }],
  armory: [{ cost: { ironBar: 24, titanBar: 6, circuit: 6, powerCell: 2 }, time: 2.5 * hour }, { cost: { titanBar: 18, circuit: 12, powerCell: 6, iridium: 8 }, time: 7 * hour }],
  quarry: [{ cost: { ironBar: 24, stone: 60, circuit: 8, powerCell: 6 }, time: 2.5 * hour }, { cost: { titanBar: 20, stone: 120, circuit: 12, iridium: 8 }, time: 7 * hour }],
  turret: [{ cost: { ironBar: 16, circuit: 6, powerCell: 4 }, time: 1.5 * hour }, { cost: { titanBar: 14, circuit: 10, powerCell: 6, iridium: 6 }, time: 5 * hour }],
  command: [{ cost: { ironBar: 40, glass: 20, circuit: 12, powerCell: 4 }, time: 3 * hour }, { cost: { titanBar: 32, circuit: 24, powerCell: 12, iridium: 16 }, time: 10 * hour }],
};
/** What levels 1, 2 and 3 give. output: times as much per batch, or as fast for things made one at a time. upkeep: times the power used. */
export const GAIN = {
  dig: [20, 13, 8], // seconds a rig takes for one easy unit
  bin: [120, 240, 400], // units a rig's bin holds
  cut: [16, 10, 6], // seconds a quarry takes for one unit
  yard: [300, 600, 1000], // units of stone and sand a quarry keeps
  skim: [40, 26, 16], // seconds a collector takes for one unit
  jar: [80, 160, 280], // units a collector holds
  output: [1, 1.5, 2],
  upkeep: [1, 1.25, 1.5],
  solar: [1, 1.6, 2.4],
  reactor: [1, 2, 3.5],
  battery: [1, 2, 3.5],
  air: [16, 10, 6], // seconds an oxygen plant takes to fill an empty suit
  bays: [1, 2, 3], // vehicles a depot has room for
  cure: [3 * hour, 2 * hour, hour], // in bed with radiation sickness
  mend: [5 * min, 3 * min, 2 * min], // in bed with the gauge full of radiation, or with no health left. Less for less
  survey: [1, 1.5, 2], // how fast deposits refill
  range: [50, 62, 75], // metres a turret reaches
  shots: [2, 4, 7], // a second
  hit: [6, 7, 10], // what one shot takes off
};

/** What each building makes from what, and how many seconds one batch takes. once: it can only be done one time. */
export type Recipe = { at: BuildingKind; name: string; text: string; takes: Cost; gives: Cost; time: number; once?: true };
export const RECIPES: Record<RecipeId, Recipe> = {
  ironBar: { at: 'foundry', name: 'Iron bars', text: 'Smelted iron. Nearly every building needs it.', takes: { iron: 6 }, gives: { ironBar: 4 }, time: 6 * min },
  glass: { at: 'foundry', name: 'Glass', text: 'Melted silica, for windows, growing racks and circuits.', takes: { silica: 6 }, gives: { glass: 4 }, time: 6 * min },
  sandGlass: { at: 'foundry', name: 'Glass from sand', text: 'Clean sand from the excavator or a quarry melts into glass as well as silica does.', takes: { sand: 8 }, gives: { glass: 4 }, time: 6 * min },
  cable: { at: 'foundry', name: 'Cable', text: 'Copper drawn into cable. One piece reaches 8 m.', takes: { copper: 4 }, gives: { cable: 4 }, time: 4 * min },
  titanBar: { at: 'foundry', name: 'Titanium plate', text: 'Slow to melt, and strong enough to land a ship on.', takes: { titan: 6 }, gives: { titanBar: 4 }, time: 12 * min },
  water: { at: 'oxygen', name: 'Water', text: 'Melted and cleaned ice. A water collector on a frozen spring gives more.', takes: { ice: 4 }, gives: { water: 6 }, time: 4 * min },
  circuit: { at: 'workshop', name: 'Circuits', text: 'Copper on glass. The communications hub is full of them.', takes: { cable: 1, glass: 2 }, gives: { circuit: 1 }, time: 8 * min },
  powerCell: { at: 'workshop', name: 'Power cell', text: 'Lithium in an iron case, for batteries and vehicles.', takes: { lithium: 4, ironBar: 2 }, gives: { powerCell: 1 }, time: 12 * min },
  organics: { at: 'hydro', name: 'Organics', text: 'Beans, greens and algae. Slow to grow.', takes: { water: 10 }, gives: { organics: 16 }, time: 45 * min },
  meals: { at: 'habitat', name: 'Meals', text: 'Two rounds for a crew of four.', takes: { organics: 6, water: 2 }, gives: { meals: 8 }, time: 10 * min },
  ammo: { at: 'armory', name: 'Ammunition', text: 'One box fills one magazine of a pistol, shotgun or rifle. Keep a few in your backpack to reload.', takes: { ironBar: 2, copper: 4 }, gives: { ammo: 6 }, time: 8 * min },
  signal: { at: 'comms', name: 'Call the crew', text: 'Warm up the transmitter and reach the Long Patience. The power has to last until it is done.', takes: {}, gives: {}, time: 10 * min, once: true },
  spare: { at: 'depot', name: 'Another heavy rover', text: 'One more, with the same equipment as the first. Each needs a bay in a depot.', takes: { ironBar: 50, glass: 16, circuit: 6, powerCell: 6 }, gives: {}, time: 6 * hour, once: true },
};

/** Things you make once and keep. time: seconds to make. level: what the building must be at. */
export const UPG: Record<UpgradeId, { at: 'workshop' | 'depot' | 'armory'; name: string; text: string; cost: Cost; time: number; needs?: UpgradeId; level?: 2 | 3 }> = {
  drill: { at: 'workshop', name: 'Pulse cutter', text: 'Mines twice as fast by hand, and cuts lithium.', cost: { ironBar: 10, copper: 10 }, time: 20 * min },
  pack: { at: 'workshop', name: 'Freight pack', text: 'Carry 40 units instead of 20.', cost: { ironBar: 12 }, time: 15 * min },
  tank: { at: 'workshop', name: 'Twin air tank', text: 'Double your suit oxygen.', cost: { ironBar: 10, glass: 6 }, time: 20 * min },
  scanner: { at: 'workshop', name: 'Deep scan upgrade', text: 'Improves the scanner you already have. Scan then also looks under the ground, for large deposits that only a mining rig can reach.', cost: { ironBar: 10, glass: 6, circuit: 4 }, time: 30 * min },
  shield: { at: 'workshop', name: 'Radiation suit', text: 'Heavy plate under the armour that stops nearly all radiation. Without it uranium cannot be mined, not even from the rover.', cost: { titanBar: 10, glass: 6, circuit: 4 }, time: hour },
  light: { at: 'workshop', name: 'Light rover', text: 'Four wheels, two seats and a roll cage. Open, so you breathe from your suit. Drives 800 m and carries 40 units, for collecting on foot further out.', cost: { ironBar: 16, copper: 12, powerCell: 1 }, time: 45 * min },
  rover: { at: 'depot', name: 'Heavy rover', text: 'Six wheels and a sealed cabin. Drives 1500 m, carries 60 units, and its own air tank fills your suit three times. The equipment below fits onto it.', cost: { ironBar: 50, glass: 16, circuit: 6, powerCell: 6 }, time: 6 * hour },
  digger: { at: 'depot', name: 'Mining excavator', text: 'Slow and strong. Breaks up rock pillars for stone, digs sand out of open ground, and leaves a hole behind. Carries 160 units and needs a bay of its own.', cost: { ironBar: 40, titanBar: 16, circuit: 8, powerCell: 8 }, time: 6 * hour, level: 2 },
  arm: { at: 'depot', name: 'Drill arm', text: 'Mine from the driver seat, and break titanium for the first time. Lithium too.', cost: { ironBar: 20, copper: 14 }, time: 2 * hour, needs: 'rover' },
  core: { at: 'depot', name: 'Core drill', text: 'A diamond bit for the drill arm, and one for your pulse cutter. The only way into uranium and iridium.', cost: { titanBar: 14, circuit: 10, powerCell: 8 }, time: 4 * hour, needs: 'arm', level: 2 },
  rack: { at: 'depot', name: 'Cargo rack', text: 'The heavy rover carries 140 units.', cost: { ironBar: 12, titanBar: 8 }, time: 2 * hour, needs: 'rover', level: 2 },
  cell: { at: 'depot', name: 'Long-range cell', text: 'The heavy rover drives 3600 m, once around the planet and half again.', cost: { titanBar: 6, powerCell: 8 }, time: 2 * hour, needs: 'rover', level: 3 },
  cannon: { at: 'depot', name: 'Rail cannon', text: 'Sits on the roof of the heavy rover, and you fire it from the seat. Each shot takes 0.3 kWh from the battery. The only weapon that gets through the armour of the largest creatures.', cost: { ironBar: 24, titanBar: 12, circuit: 8, powerCell: 4 }, time: 3 * hour, needs: 'rover', level: 2 },
  siege: { at: 'depot', name: 'Siege cannon', text: 'A longer barrel for the rail cannon. Hits nearly twice as hard, fires faster, and the blast reaches further.', cost: { titanBar: 20, circuit: 12, powerCell: 8, iridium: 10 }, time: 5 * hour, needs: 'cannon', level: 3 },
  pistol: { at: 'armory', name: 'HX-2 pistol', text: 'Light, quick to draw and steady. Sits on your thigh, so you always have it with you.', cost: { ironBar: 8, circuit: 1 }, time: 30 * min },
  shotgun: { at: 'armory', name: 'HX-12 shotgun', text: 'Eight pellets at once. Terrible up close, and of little use beyond twenty metres.', cost: { ironBar: 16, titanBar: 2, circuit: 1 }, time: hour },
  rifle: { at: 'armory', name: 'HX-7 automatic rifle', text: 'Ten rounds a second and a long reach. Hold the button and it keeps firing.', cost: { ironBar: 14, titanBar: 8, circuit: 4 }, time: 2 * hour, level: 2 },
  plasma: { at: 'armory', name: 'HX-90 plasma cannon', text: 'Throws a slow ball of plasma that bursts and hits everything around it. Runs on power cells, five shots from each.', cost: { titanBar: 16, circuit: 12, powerCell: 6, iridium: 6 }, time: 5 * hour, level: 3 },
  guardHead: { at: 'armory', name: 'Guard helmet', text: 'A second shell over the helmet, with a guard above the visor.', cost: { ironBar: 8, glass: 4 }, time: 30 * min },
  guardChest: { at: 'armory', name: 'Guard chest plate', text: 'Pressed plates over chest and back. The first thing to have when something has teeth.', cost: { ironBar: 16, circuit: 2 }, time: hour },
  guardArms: { at: 'armory', name: 'Guard arm plates', text: 'Shoulder caps and bracers that steady the hand.', cost: { ironBar: 10, cable: 4 }, time: 30 * min },
  guardLegs: { at: 'armory', name: 'Guard leg plates', text: 'Thigh and shin plates, with hooks for a heavier pack.', cost: { ironBar: 14, cable: 4 }, time: 45 * min },
  bulwarkHead: { at: 'armory', name: 'Bulwark helmet', text: 'Closed up to a narrow visor, with titanium all around.', cost: { titanBar: 8, glass: 6, circuit: 4 }, time: 2 * hour, needs: 'guardHead', level: 3 },
  bulwarkChest: { at: 'armory', name: 'Bulwark chest plate', text: 'Titanium over iridium foil, as thick as your thumb. Two sockets.', cost: { titanBar: 16, circuit: 6, iridium: 4 }, time: 4 * hour, needs: 'guardChest', level: 3 },
  bulwarkArms: { at: 'armory', name: 'Bulwark arm plates', text: 'High shoulder plates that cover the neck from the side.', cost: { titanBar: 10, circuit: 4 }, time: 2 * hour, needs: 'guardArms', level: 3 },
  bulwarkLegs: { at: 'armory', name: 'Bulwark leg plates', text: 'Heavy plates with a motor at each hip, so you hardly feel them.', cost: { titanBar: 14, circuit: 4, powerCell: 2 }, time: 3 * hour, needs: 'guardLegs', level: 3 },
  leadWeave: { at: 'workshop', name: 'Lead weave', text: 'A lining that stops some of the radiation.', cost: { copper: 16, glass: 4 }, time: 30 * min },
  ceramic: { at: 'workshop', name: 'Ceramic insert', text: 'Baked sand, and harder than steel. Until it breaks.', cost: { silica: 20, ironBar: 4 }, time: 30 * min },
  rebreather: { at: 'workshop', name: 'Rebreather', text: 'Cleans the air you breathe out and uses it again.', cost: { glass: 6, circuit: 2, organics: 6 }, time: 45 * min },
  loadFrame: { at: 'workshop', name: 'Load frame', text: 'Puts the weight of the pack on your hips.', cost: { ironBar: 12, cable: 6 }, time: 45 * min },
  steadyGrip: { at: 'workshop', name: 'Steady grip', text: 'A brace that locks your wrist while you aim.', cost: { ironBar: 6, circuit: 2 }, time: 30 * min },
  kneeServo: { at: 'workshop', name: 'Knee servo', text: 'A small motor for each knee.', cost: { ironBar: 8, circuit: 4, powerCell: 1 }, time: hour },
};

/**
 * How each weapon shoots. All guesses, made to be changed after playing.
 * hit: damage of one pellet. every: seconds between shots. holds: shots in a full magazine, which takes one unit of `takes`. reload: seconds.
 * range: metres. spread: how far a shot can stray, in radians. flies: metres a second for a shot that can be seen coming. blast: metres around it that are hit too. kick: 0 to 1.
 */
export type Weapon = { slot: 'primary' | 'sidearm'; hit: number; pellets: number; every: number; holds: number; takes: 'ammo' | 'powerCell'; reload: number; range: number; spread: number; flies?: number; blast?: number; kick: number };
export const WEAPONS: Record<WeaponId, Weapon> = {
  pistol: { slot: 'sidearm', hit: 20, pellets: 1, every: 0.3, holds: 12, takes: 'ammo', reload: 1.4, range: 45, spread: 0.018, kick: 0.45 },
  shotgun: { slot: 'primary', hit: 12, pellets: 8, every: 0.9, holds: 6, takes: 'ammo', reload: 2.6, range: 26, spread: 0.07, kick: 1 },
  rifle: { slot: 'primary', hit: 13, pellets: 1, every: 0.1, holds: 30, takes: 'ammo', reload: 2, range: 70, spread: 0.028, kick: 0.25 },
  plasma: { slot: 'primary', hit: 120, pellets: 1, every: 1.3, holds: 5, takes: 'powerCell', reload: 3, range: 90, spread: 0, flies: 36, blast: 4.5, kick: 1 },
};
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
/** Target practice at the armory. */
export const PRACTICE = { drones: 6, seconds: 90, health: 40, near: 13, far: 24, leave: 90 };

/** What the commander wears and carries. Each slot starts with something basic, and some have a better one to make. */
export type SlotId = 'tool' | 'pack' | 'air' | 'suit' | 'primary' | 'sidearm';
export type Slot = { label: string; name: string; text: string; upgrade?: UpgradeId; weapon?: true };
export const SLOTS: Record<SlotId, Slot> = {
  tool: { label: 'Tool', name: 'Hand drill', text: 'Drills iron, silica, ice and copper. Anything harder needs a better tool.', upgrade: 'drill' },
  pack: { label: 'Backpack', name: 'Field pack', text: 'Carry 20 units before you have to put them away.', upgrade: 'pack' },
  air: { label: 'Life support', name: 'Single air tank', text: 'Lasts about eight minutes. Fill it at the ship or at an oxygen plant. Rooms with power and the rover cabin use none of it.', upgrade: 'tank' },
  suit: { label: 'Suit', name: 'Field suit', text: 'Good against cold, dust and sunlight. It does little against uranium, so keep your distance.', upgrade: 'shield' },
  primary: { label: 'Primary weapon', name: 'No weapon yet', text: 'The mount on your back is empty. A shotgun, a rifle or a plasma cannon goes here, made at an armory.', weapon: true },
  sidearm: { label: 'Sidearm', name: 'No sidearm yet', text: 'The holster on your thigh is empty. An armory can make you a pistol.', weapon: true },
};

/**
 * What it takes to dig each mineral. tier: 1 easy to 4 hardest. hand and rover: the equipment that breaks it, on foot and at the wheel.
 * skill: what the commander has to have learned, see skills.ts. suit: what you must wear, at the wheel too.
 */
export type Dig = { tier: 1 | 2 | 3 | 4; hand?: UpgradeId; rover: UpgradeId; skill?: 'hotRock' | 'hardMetal'; suit?: UpgradeId };
export const DIG: Record<DepositKind, Dig> = {
  iron: { tier: 1, rover: 'arm' }, silica: { tier: 1, rover: 'arm' }, ice: { tier: 1, rover: 'arm' }, copper: { tier: 1, rover: 'arm' },
  lithium: { tier: 2, hand: 'drill', rover: 'arm' },
  titan: { tier: 3, hand: 'core', rover: 'arm' },
  uranium: { tier: 4, hand: 'core', rover: 'core', skill: 'hotRock', suit: 'shield' },
  iridium: { tier: 4, hand: 'core', rover: 'core', skill: 'hardMetal' },
  stone: { tier: 1, hand: 'digger', rover: 'digger' }, sand: { tier: 1, hand: 'digger', rover: 'digger' },
};
/** Only for older saves: units dug in all that used to teach mining skill 1, 2, 3 and so on. Now it is a tree, see skills.ts. */
export const SKILL = [0, 80, 240, 500, 900];

/** Seconds in one Veyra hour. One minute of play, so 1 kW for one minute is 1 kWh. */
export const HOUR = 60;
export const DAY = 24 * HOUR; // seconds in one Veyra day: half of it light, half dark

/** Who gets power first when there is not enough for everyone: air, then shelter, food and the rest. The ones that only make or store it are left out. */
export const POWER_ORDER: BuildingKind[] = ['oxygen', 'medical', 'turret', 'habitat', 'command', 'hydro', 'searchlight', 'comms', 'spaceport', 'pad', 'workshop', 'foundry', 'armory', 'depot', 'well', 'collector', 'rig', 'quarry'];

export const TUNE = {
  walkSpeed: 2.8, // metres a second with the stick all the way: an easy jog in a suit. Pushed halfway it is a walk
  indoors: 0.6, // share of that in a room, or in the ship
  legs: { starts: 7, stops: 11 }, // metres a second gained or lost each second: nobody starts or stops at once
  roverFlatBattery: 3,
  run: { pace: 1.8, lasts: 25, back: 20, winded: 0.3 }, // on foot: how much faster, seconds until out of breath and back to full, and how much breath it takes to run again after running out
  packSize: [20, 40], // without, with the freight pack
  roverAir: 20, // seconds the heavy rover takes to fill an empty suit
  roverAirFills: 120, // seconds its own tank takes to fill where it charges
  dig: { time: 1.3, ahead: 7, wide: 6.2, perUnit: 0.12, deepest: 5, ship: 45 }, // the excavator: seconds a unit, metres ahead it digs, metres across, metres of ground a unit takes, the deepest hole, and how far from the ship
  suitAir: 600, // seconds
  shipAir: 12, // seconds the ship takes to fill an empty suit
  basePower: 40, // kWh in the ship's own battery
  batteryPower: 60, // kWh in one battery bank
  shipMakes: 3, // kW from the ship itself, day and night: always enough for one oxygen plant
  powerRestart: 3, // kWh before a line that ran dry switches everything back on
  reserves: [0, 0.25, 0.5], // shares of the batteries you can keep back for air and lights
  charger: 15, // kW one rover charges with
  mineTime: { hand: 2.4, cutter: 1.4, rover: 0.8 }, // seconds per unit
  queue: 8, // jobs one building can have waiting
  cablePiece: 8, // metres one piece of cable reaches
  cableLongest: 60, // metres
  rigCable: 120, // metres, when one end is a mining rig: its mast is tall
  smellVents: { foot: 65, rover: 100 }, // metres you notice the vapour of a field from
  deepScan: { foot: 50, rover: 90 }, // metres the ground scanner looks around you
  startCable: 16, // pieces the ship brings
  chestSize: 60, // items one chest or locker holds
  traySize: 200, // items a building keeps beside its machines
  roverNear: 20, // metres from the parked rover at which you can load straight from its cargo
  commandReach: [40, 60, 90], // metres a command center can improve buildings within, by its level
  sleep: {
    crew: [21, 6] as [number, number], // the hours the crew sleep between
    from: 17, // the hour from which the commander can go to bed
    seconds: 30, // of play that a whole night takes
    rested: 16, // hours it lasts after a full night
    digs: 1.2, // how much faster a rested commander digs
  },
  lampReach: 18, // metres from the edge of a building with power, or the ship, at which a base light still works
  beam: 70, // metres the beam of a searchlight reaches
  regrowEvery: 5,
  regrowBy: 0.01, // units. An empty deposit takes most of a day to fill up
  sight: { foot: 26, rover: 45 }, // metres you notice deposits from
  scan: { foot: 80, rover: 150, rest: 12 }, // metres a scan reaches, and seconds between two
  autosaveEvery: 5,
  awayMost: 7 * 24 * hour, // seconds the base works on by itself while the game is closed
};

/** The people aboard the Long Patience. The first four come down together, the others take the place of somebody who died. good: what they do better than the others. */
export type Trade = 'dig' | 'build' | 'grow' | 'craft';
export const PEOPLE: { name: string; trade: string; text: string; good: Trade }[] = [
  { name: 'Duarte', trade: 'Engineer', text: 'Better than the others at putting up and improving buildings.', good: 'build' },
  { name: 'Okoye', trade: 'Geologist', text: 'Better than the others at digging, by hand and with a rig.', good: 'dig' },
  { name: 'Lindgren', trade: 'Botanist', text: 'Better than the others with plants, meals, water and air.', good: 'grow' },
  { name: 'Sato', trade: 'Machinist', text: 'Better than the others at the foundry, the workshop and the depot.', good: 'craft' },
];
for (const name of ['Haddad', 'Moreau', 'Kiplagat', 'Novak', 'Reyes', 'Tanaka', 'Oyelaran', 'Berg', 'Silveira', 'Petrov', 'Nakamura', 'Costa', 'Iversen', 'Mbeki', 'Fontaine', 'Rahman']) PEOPLE.push({ ...PEOPLE[PEOPLE.length % 4], name }); // the same four trades, over and over
/** How the crew work and live. Every number is a guess, made to be changed after playing. */
export const CREW = {
  stroll: 1.75, run: 3, // metres a second
  pack: 20, // units they carry
  dig: [12, 8], // seconds for one unit, without and with the pulse cutter
  reach: 250, // metres they go for minerals: there and back on one suit of air
  mendFrom: 0.3, // damage from which they repair a building without being asked about that one
  sweep: 40, // seconds one of them takes to brush off a full cover of sand
  handle: 6, // seconds to load or unload
  least: 4, // units worth a trip from a building
  fill: 50, // units of one kind they stack up in one building
  help: 0.5, // how much faster work goes with one of them at it
  better: 1.5, // times that for the one who is good at it
  food: 5400, water: 3600, // seconds until somebody full is starving or parched
  ask: 0.35, // they go for a meal or a drink below this
  eat: 20, // seconds
  offDuty: [9, 18] as [number, number], // the hours in which guards sleep, because they stand watch at night
  manned: { range: 1.25, shots: 1.5 }, // times as far and as fast with somebody at the turret
  awake: 4320, sleep: 600, // seconds from rested to worn out, and back
  flee: 24, dash: 4.4, // metres from which they run from a creature, and how fast
  weak: 0.4, // health below which they stay inside until they are better
  heals: 1500, healsCared: 400, // seconds from nearly dead to well, in a bed or the ship, and with a medical center that has power
  air: [4, 8, 12], // people one oxygen plant makes air for, by its level
};

/** The wreck of Horizon Zero, in metres from your lander. */
export const ZERO = { x: -232, z: -214 };

for (const b of [...Object.values(BLD), ...Object.values(LEVELS).flat()]) {
  b.time *= PACE.build;
  for (const k of ITEMS) if (b.cost[k]) b.cost[k] = Math.max(1, Math.round(b.cost[k]! * PACE.cost));
}
for (const m of [...Object.values(RECIPES), ...Object.values(UPG)]) m.time *= PACE.make;
for (const k of ['hand', 'cutter', 'rover'] as const) TUNE.mineTime[k] *= PACE.dig;
