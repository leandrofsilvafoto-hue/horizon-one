// A simple player that walks, mines, builds and drives using only the same controls a person has.
import { BLD, MINERALS, TUNE, UPG, ZERO, type BuildingKind, type Cost, type UpgradeId } from '../src/data.ts';
import { bag, bagSize, canAfford, findBuilding, isOnline, makeGame, me, nearestDeposit, stateToSave, suitAir, total, type Game } from '../src/game.ts';
import { begin, craft, finishLog, pressAction, pressSecond, rotatePlacing, startPlacing, tick } from '../src/simulation.ts';
import { readSave } from '../src/state.ts';
import { distance as distanceTo, type Point } from '../src/maths.ts';

export class Bot {
  g: Game;
  ticks = 0;
  blackouts = 0;
  radio: string[] = [];
  constructor(g: Game) { this.g = g; begin(g); }

  step(): void {
    const was = this.g.cutscene;
    tick(this.g);
    if (this.g.cutscene?.kind === 'blackout' && !was) this.blackouts++;
    for (const e of this.g.events.splice(0)) if (e.type === 'radio') this.radio.push(e.text);
    if (++this.ticks > 60 * 60 * 240) throw new Error(`Stuck on step ${this.g.s.step} after four hours: ${JSON.stringify(this.g.s)}`);
  }
  wait(seconds: number): void { this.stop(); for (let i = 0; i < seconds * 60; i++) this.step(); }
  stop(): void { this.g.input = { x: 0, z: 0, mine: false }; }

  /** Head for a point until arrive() is true. Steps sideways when something is in the way. */
  goTo(to: Point, arrive: () => boolean, seconds = 200): boolean {
    let last = Infinity, side = 0;
    for (let i = 0; i < seconds * 60; i++) {
      if (arrive()) { this.stop(); return true; }
      const p = me(this.g), m = distanceTo(p, to);
      if (i % 60 === 0) { side = last - m < 1.5 ? (side || (i % 120 ? 1 : -1)) : 0; last = m; }
      const a = (this.roundShip(p, to) ?? Math.atan2(to.x - p.x, to.z - p.z)) + side * 1.3;
      this.g.input = { x: Math.sin(a), z: Math.cos(a), mine: false };
      this.step();
      if (this.g.cutscene) return false;
    }
    this.stop();
    return false;
  }

  /** Which way to walk when the parked ship lies between here and there, or null when it does not. */
  roundShip(p: Point, to: Point): number | null {
    const dx = to.x - p.x, dz = to.z - p.z, t = -(p.x * dx + p.z * dz) / (dx * dx + dz * dz), far = Math.hypot(p.x, p.z);
    if (t <= 0 || t >= 1 || Math.hypot(to.x, to.z) < 11 || Math.hypot(p.x + dx * t, p.z + dz * t) > 10.5) return null;
    const side = p.x * dz - p.z * dx > 0 ? -1 : 1; // the shorter way round
    return Math.atan2(p.x, p.z) + side * (far < 12 ? 1.2 : 1.6);
  }

  goHome(): void { this.goTo({ x: 0, z: 0 }, () => distanceTo(me(this.g), { x: 0, z: 0 }) < 9); this.wait(1); }
  breathe(): void { while (this.g.s.oxygen < 0.98) this.wait(1); }

  /** Can we get to a point and back on the air we have? */
  airFor(to: Point): boolean {
    if (this.g.s.inRover) return true;
    const metres = distanceTo(me(this.g), to) + distanceTo(to, { x: 0, z: 0 });
    return this.g.s.oxygen * suitAir(this.g) > metres / 5 + 15;
  }

  gather(cost: Cost): void {
    const g = this.g;
    while (!canAfford(g, cost)) {
      const want = MINERALS.find(k => g.s.stores[k] + bag(g)[k] < (cost[k] ?? 0));
      const d = want && nearestDeposit(g, want);
      if (!d || total(bag(g)) >= bagSize(g) || !this.airFor(d)) { this.goHome(); this.breathe(); if (want && !this.airFor(d!)) throw new Error('No reachable ' + want); continue; }
      if (this.goTo(d, () => g.target === d || (g.target?.kind === want))) this.mineHere(() => g.s.stores[want] + bag(g)[want] < cost[want]!);
    }
  }
  mineHere(wanted: () => boolean): void {
    const g = this.g, t = g.target;
    while (g.target === t && wanted() && total(bag(g)) < bagSize(g) && !g.cutscene && (g.s.inRover || this.airFor(g.target!))) { g.input = { x: 0, z: 0, mine: true }; this.step(); }
    this.stop();
  }

  build(kind: BuildingKind): void {
    const g = this.g;
    if (g.s.inRover) { this.goHome(); pressSecond(g); this.step(); }
    this.gather(BLD[kind].cost);
    this.goHome();
    startPlacing(g, kind);
    rotatePlacing(g);
    // Walk an outward spiral around the lander until the spot is free.
    for (let i = 0; g.placing; i++) {
      if (i > 60 * 400) throw new Error('No room for ' + kind);
      if (g.placing.problem) { const p = g.s, a = Math.atan2(p.x, p.z) + 1.45 - i / 60 / 400; g.input = { x: Math.sin(a), z: Math.cos(a), mine: false }; this.step(); }
      else pressAction(g);
      if (g.cutscene) throw new Error('Blacked out while placing');
    }
    this.goHome();
    this.wait(TUNE.buildTime);
    if (!isOnline(g, kind)) throw new Error(kind + ' did not come online');
  }

  make(id: UpgradeId): void {
    const g = this.g, at = UPG[id].at;
    if (g.s.inRover) { this.goHome(); pressSecond(g); this.step(); }
    this.gather(UPG[id].cost);
    this.breathe();
    if (!this.goTo(findBuilding(g, at)!, () => g.use?.kind === at)) throw new Error('Could not reach ' + at);
    if (!craft(g, id)) throw new Error('Could not make ' + id);
    this.goHome();
  }

  board(): void { const g = this.g; if (!this.goTo(g.s.rover!, () => g.canBoard)) throw new Error('No rover'); pressSecond(g); this.step(); }

  reload(): void { this.g = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(this.g))))); begin(this.g); }

  visitZero(): void {
    const g = this.g;
    for (let i = 0; i < 6 && distanceTo(g.s.rover!, ZERO) > 25; i++) this.goTo(ZERO, () => distanceTo(g.s.rover!, ZERO) < 14);
    pressSecond(g); this.step();
    if (!this.goTo(ZERO, () => g.use?.kind === 'zero')) throw new Error('Could not reach the wreck');
    pressAction(g);
    if (!g.events.some(e => e.type === 'readLog')) throw new Error('The log did not play');
    finishLog(g);
    this.step();
  }
}
