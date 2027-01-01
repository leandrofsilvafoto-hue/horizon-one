// The vehicles: what each kind can do, and the shared questions about them. No drawing here; the shapes are in rover.ts.
import type { UpgradeId } from './data.ts';
import type { RoverState } from './state.ts';

/** heavy is the six-wheeled rover from before there were others, so older saves do not name it. */
export type VehicleKind = 'light' | 'heavy' | 'digger';
/**
 * speed: metres a second. turn: radians a second at most. pull, brake: metres a second it gains or loses each second. cargo, range, cell: units, metres and kWh, without and with its add-on.
 * sealed: a cabin with air, so the suit rests. air: seconds of breathing its own tank holds for filling suits. body: circles along its length that you bump into. wide: how much room it needs.
 */
export type Vehicle = { name: string; made: UpgradeId; speed: number; turn: number; pull: number; brake: number; cargo: [number, number]; range: [number, number]; cell: [number, number]; sealed: boolean; air: number; body: number[]; r: number; wide: number };
/* Speeds, ranges and loads are guesses, made to be changed after playing. */
export const VEHICLES: Record<VehicleKind, Vehicle> = {
  light: { name: 'Light rover', made: 'light', speed: 7.6, turn: 1.7, pull: 3.4, brake: 6, cargo: [40, 40], range: [800, 800], cell: [6, 6], sealed: false, air: 0, body: [-0.8, 0.8], r: 1.45, wide: 1.4 },
  heavy: { name: 'Heavy rover', made: 'rover', speed: 8.6, turn: 1.25, pull: 2.6, brake: 5, cargo: [60, 140], range: [1500, 3600], cell: [20, 45], sealed: true, air: 2150, body: [-2, 0, 2], r: 2.2, wide: 1.9 },
  digger: { name: 'Excavator', made: 'digger', speed: 3.6, turn: 0.85, pull: 1.5, brake: 4, cargo: [160, 160], range: [1000, 1000], cell: [30, 30], sealed: true, air: 0, body: [-2.5, -0.6, 1.2], r: 1.95, wide: 2.1 },
};
export const kindOf = (r: { kind?: 'light' | 'digger' }): VehicleKind => r.kind ?? 'heavy';
export const vehicleOf = (r: RoverState): Vehicle => VEHICLES[kindOf(r)];

type Fitted = Partial<Record<UpgradeId, true>>;
export const cargoSize = (up: Fitted, r: RoverState): number => vehicleOf(r).cargo[up.rack ? 1 : 0];
export const rangeOf = (up: Fitted, r: RoverState): number => vehicleOf(r).range[up.cell ? 1 : 0];
export const cellOf = (up: Fitted, r: RoverState): number => vehicleOf(r).cell[up.cell ? 1 : 0];
/** Share of its own air tank left, 0 to 1. */
export const airOf = (r: RoverState): number => vehicleOf(r).air ? r.air ?? 1 : 0;
