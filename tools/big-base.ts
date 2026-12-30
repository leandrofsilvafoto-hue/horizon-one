// Prints a save with 20 buildings, for checking the frame rate on a real device: node tools/big-base.ts > big-base.json
import { BLD, BUILDINGS, type BuildingKind } from '../src/data.ts';
import { makeGame, stateToSave } from '../src/game.ts';
import { depositSpots, roughness } from '../src/planet.ts';
import { newState, noMinerals } from '../src/state.ts';

const g = makeGame(newState('kestrel')), want: BuildingKind[] = [...BUILDINGS, ...BUILDINGS.slice(0, 6), 'solar', 'solar', 'solar', 'battery', 'battery', 'oxygen', 'habitat'];
want.sort((a, b) => BLD[b].radius - BLD[a].radius);
for (const kind of want) {
  const r = BLD[kind].radius;
  for (let i = 0; ; i++) {
    const a = i * 0.35, far = r + 8 + i * 0.12, x = Math.sin(a) * far, z = Math.cos(a) * far;
    if (Math.hypot(x - 5, z - 12) < r + 3 || roughness(x, z, r) > r * 0.3) continue;
    if (g.s.buildings.some(b => Math.hypot(b.x - x, b.z - z) < r + BLD[b.kind].radius + 1) || depositSpots.some(d => Math.hypot(d.x - x, d.z - z) < r + 1.5)) continue;
    g.s.buildings.push({ kind, x, z, angle: a + Math.PI, built: 1 });
    break;
  }
}
Object.assign(g.s, { stores: { iron: 500, silica: 500, ice: 500, titan: 200 }, mined: { iron: 500, silica: 500, ice: 500, titan: 200 }, step: 11, crew: 4, power: 300, z: 12, upgrades: { drill: true, pack: true, tank: true, rover: true, arm: true, rack: true, cell: true }, rover: { x: 9, z: 14, heading: 1, charge: 1, cargo: noMinerals() } });
if (g.s.buildings.length !== 20) throw new Error('Expected 20 buildings');
console.log(JSON.stringify(stateToSave(g)));
