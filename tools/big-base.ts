// Prints a save with 20 buildings, for checking the frame rate on a real device: node tools/big-base.ts > big-base.json
import { BLD, type BuildingKind } from '../src/data.ts';
import { makeGame, stateToSave } from '../src/game.ts';
import { depositSpots, roughness } from '../src/planet.ts';
import { joinAll, newBuilding, newState, stock } from '../src/state.ts';

const g = makeGame(newState('kestrel')), want: BuildingKind[] = ['solar', 'battery', 'oxygen', 'habitat', 'workshop', 'depot', 'pad', 'solar', 'battery', 'oxygen', 'habitat', 'workshop', 'depot', 'solar', 'solar', 'solar', 'battery', 'battery', 'oxygen', 'habitat'];
want.sort((a, b) => BLD[b].radius - BLD[a].radius);
for (const kind of want) {
  const r = BLD[kind].radius;
  for (let i = 0; ; i++) {
    const a = i * 0.35, far = r + 8 + i * 0.12, x = Math.sin(a) * far, z = Math.cos(a) * far;
    if (Math.hypot(x - 5, z - 12) < r + 3 || roughness(x, z, r) > r * 0.3) continue;
    if (g.s.buildings.some(b => Math.hypot(b.x - x, b.z - z) < r + BLD[b.kind].radius + 1) || depositSpots.some(d => Math.hypot(d.x - x, d.z - z) < r + 1.5)) continue;
    g.s.buildings.push({ ...newBuilding(g.s.nextId++, kind, x, z, a + Math.PI, 1), charge: kind === 'battery' ? 100 : 0 });
    break;
  }
}
Object.assign(g.s, { cables: joinAll(g.s.buildings), stores: stock({ iron: 500, silica: 500, ice: 500, titan: 200, copper: 300, lithium: 100, ironBar: 200, glass: 200, cable: 200, titanBar: 100, circuit: 50, powerCell: 30, water: 50, meals: 60 }), mined: stock({ iron: 500, silica: 500, ice: 500, titan: 200 }), step: 'signal', called: true, crew: 4, power: 60, z: 12, upgrades: { drill: true, pack: true, tank: true, rover: true, arm: true, rack: true, cell: true }, rover: { x: 9, z: 14, heading: 1, charge: 1, cargo: stock() } });
if (g.s.buildings.length !== 20) throw new Error('Expected 20 buildings');
console.log(JSON.stringify(stateToSave(g)));
