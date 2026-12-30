// Game content and balance. Change numbers and words here, not in the engine.
export type DepositKind = 'iron' | 'silica' | 'ice' | 'titan';
export type Minerals = Record<DepositKind, number>;
export type Cost = Partial<Minerals>;
export type CorpId = 'helix' | 'kestrel' | 'vanta' | 'solace';
export type BuildingKind = 'solar' | 'battery' | 'oxygen' | 'habitat' | 'workshop' | 'depot' | 'pad';
export type UpgradeId = 'drill' | 'pack' | 'tank' | 'rover' | 'arm' | 'rack' | 'cell';

export const RES: Record<DepositKind, { name: string }> = {
  iron: { name: 'Iron' },
  silica: { name: 'Silica' },
  ice: { name: 'Ice' },
  titan: { name: 'Titanium' },
};
export const MINERALS = Object.keys(RES) as DepositKind[];

/** HELIX is the only one you can play for now. The others stay so older saves keep working. */
export const CORPS: Record<CorpId, { name: string; text: string; speed: number; mining: number; air: number }> = {
  helix: { name: 'HELIX', text: 'Designing space systems. A little better at everything.', speed: 1.1, mining: 1.1, air: 1.15 },
  kestrel: { name: 'Kestrel Frontier', text: 'Scouts and pathfinders. You move 25% faster, on foot and at the wheel.', speed: 1.25, mining: 1, air: 1 },
  vanta: { name: 'Vanta Extraction', text: 'The mining giant. You extract minerals 30% faster.', speed: 1, mining: 1.3, air: 1 },
  solace: { name: 'Solace Habitats', text: 'Life-support engineers. Your oxygen lasts 40% longer.', speed: 1, mining: 1, air: 1.4 },
};

/** radius: footprint in metres. power: made (+) or used (-). height: how tall it is for the camera, 0 to ignore. */
export const BLD: Record<BuildingKind, { name: string; text: string; cost: Cost; radius: number; power: number; height: number }> = {
  solar: { name: 'Solar array', text: 'Powers the base by day. Build several to charge up for the night.', cost: { iron: 6, silica: 6 }, radius: 3.4, power: 5, height: 3 },
  battery: { name: 'Battery bank', text: 'Stores 100 more power, so the base survives the dark.', cost: { iron: 10, silica: 8 }, radius: 2.2, power: 0, height: 2.4 },
  oxygen: { name: 'Oxygen plant', text: 'Turns ice into air. Refills your suit within 45 m. Also works as a remote outpost.', cost: { iron: 8, ice: 8 }, radius: 3.2, power: -1.5, height: 3.9 },
  habitat: { name: 'Living quarters', text: 'Beds, galley and medbay for four crew.', cost: { iron: 18, silica: 12, ice: 6 }, radius: 5.4, power: -1.5, height: 4.8 },
  workshop: { name: 'Workshop', text: 'Craft better tools, a bigger pack and a larger air tank.', cost: { iron: 20, silica: 10 }, radius: 4.6, power: -1, height: 3.6 },
  depot: { name: 'Vehicle depot', text: 'Build the rover here, then fit it with equipment.', cost: { iron: 28, silica: 16 }, radius: 6, power: -1, height: 5.1 },
  pad: { name: 'Landing pad', text: 'Cleared, lit and level. The crew ship needs one to come down.', cost: { iron: 30, silica: 15, titan: 12 }, radius: 8, power: -1, height: 0 },
};
export const BUILDINGS = Object.keys(BLD) as BuildingKind[];

export const UPG: Record<UpgradeId, { at: 'workshop' | 'depot'; name: string; text: string; cost: Cost; needs?: UpgradeId }> = {
  drill: { at: 'workshop', name: 'Pulse cutter', text: 'Mine twice as fast by hand.', cost: { iron: 14, silica: 8 } },
  pack: { at: 'workshop', name: 'Freight pack', text: 'Carry 30 units instead of 14.', cost: { iron: 12, ice: 4 } },
  tank: { at: 'workshop', name: 'Twin air tank', text: 'Double your suit oxygen.', cost: { iron: 10, ice: 12 } },
  rover: { at: 'depot', name: 'Rover', text: 'Six wheels and a sealed cabin. No suit oxygen used inside. Carries 60 units.', cost: { iron: 25, silica: 12 } },
  arm: { at: 'depot', name: 'Drill arm', text: 'Mine from the driver seat, and break titanium for the first time.', cost: { iron: 22, silica: 14 }, needs: 'rover' },
  rack: { at: 'depot', name: 'Cargo rack', text: 'Rover carries 140 units.', cost: { iron: 20, titan: 6 }, needs: 'rover' },
  cell: { at: 'depot', name: 'Long-range cell', text: 'Three times the driving range.', cost: { silica: 16, titan: 8 }, needs: 'rover' },
};

/** What the commander wears and carries. Each slot starts with something basic, and some have a better one to make. */
export type SlotId = 'tool' | 'pack' | 'air' | 'primary' | 'sidearm';
export type Slot = { label: string; name: string; text: string; upgrade?: UpgradeId; weapon?: true };
export const SLOTS: Record<SlotId, Slot> = {
  tool: { label: 'Tool', name: 'Hand cutter', text: 'Cuts iron, silica and ice. Too weak for titanium.', upgrade: 'drill' },
  pack: { label: 'Backpack', name: 'Field pack', text: 'Carry 14 units before you have to unload.', upgrade: 'pack' },
  air: { label: 'Life support', name: 'Single air tank', text: 'Refills by itself at the ship, near an oxygen plant and in the rover.', upgrade: 'tank' },
  primary: { label: 'Primary weapon', name: 'No weapon yet', text: 'The suit has a mount for a rifle. Nothing on Veyra needs one so far.', weapon: true },
  sidearm: { label: 'Sidearm', name: 'No sidearm yet', text: 'The holster is empty. Nothing on Veyra needs one so far.', weapon: true },
};

export const DAY = 420; // seconds in one Veyra day

export const TUNE = {
  walkSpeed: 7,
  roverSpeed: 19,
  roverFlatBattery: 4,
  packSize: [14, 30], // without, with the freight pack
  roverSize: [60, 140], // without, with the cargo rack
  roverRange: [900, 2600], // metres, without and with the long-range cell
  suitAir: 110, // seconds
  basePower: 60,
  batteryPower: 100,
  mineTime: { hand: 0.95, cutter: 0.5, rover: 0.28 }, // seconds per unit
  buildTime: 3,
  regrowEvery: 5,
  regrowBy: 0.12,
  crewGatherEvery: 9,
  autosaveEvery: 5,
};

/** The wreck of Horizon Zero, in metres from your lander. */
export const ZERO = { x: -232, z: -214 };
