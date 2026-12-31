// A simple player that walks, mines, builds and drives using only the same controls a person has.
import { BLD, DIG, ITEMS, MINERALS, RECIPES, TUNE, UPG, ZERO, type BuildingKind, type Cost, type DepositKind, type ItemKind, type RecipeId, type UpgradeId } from '../src/data.ts';
import { scan, trace } from '../src/finding.ts';
import { bag, bagSize, canAfford, findBuilding, isOnline, makeGame, me, nearestDeposit, stateToSave, suitAir, total, type Game } from '../src/game.ts';
import { begin, blocked, finishLog, pressAction, pressSecond, aimRoad, placingProblem, startCable, startPlacing, startRoad, tick } from '../src/simulation.ts';
import { making, recipeFor, startJob } from '../src/jobs.ts';
import { cableLength, gridOf, isPowered, placeOf } from '../src/power.ts';
import { levelOf, readSave, type MakeId } from '../src/state.ts';
import { fromPlan, planOf } from '../src/plans.ts';
import { roadSpots, siteAt } from '../src/roads.ts';
import { feedAll, upgradeOf } from '../src/levels.ts';
import type { Building } from '../src/state.ts';
import { nearestSeam, seams, seamsKnown } from '../src/underground.ts';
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

  /** Go to where the work is done: inside for the ones with a room. */
  goToWork(b: Building): boolean {
    const at = planOf(b)?.stations[0];
    return this.goTo(at ? fromPlan(b, at) : b, () => this.g.use?.kind === b.kind);
  }

  /** Head for a point until arrive() is true, going round whatever is in the way. */
  goTo(to: Point, arrive: () => boolean, seconds = 200): boolean {
    let path: Point[] = [], last = { x: Infinity, z: 0 };
    for (let i = 0; i < seconds * 60; i++) {
      if (arrive()) { this.stop(); return true; }
      const p = me(this.g);
      if (i % 60 === 0) { if (!path.length || distanceTo(last, p) < 0.8) path = this.findWay(p, to); last = { x: p.x, z: p.z }; }
      const near = this.g.s.inRover ? 1.6 : 0.35;
      while (path.length > 1 && distanceTo(p, path[0]) < near) path.shift();
      const next = path[0] ?? to, a = Math.atan2(next.x - p.x, next.z - p.z), k = path.length < 6 ? 0.6 : 1;
      this.g.input = { x: Math.sin(a) * k, z: Math.cos(a) * k, mine: false };
      this.step();
      if (this.g.cutscene) return false;
    }
    this.stop();
    return false;
  }

  /** The shortest free way there, or as close as one can stand, in steps of half a metre. */
  findWay(from: Point, to: Point): Point[] {
    const g = this.g, onFoot = !g.s.inRover, S = 0.5, WIDE = 4096, id = (i: number, j: number) => (j + 2048) * WIDE + i + 2048, spot = (n: number): Point => ({ x: (n % WIDE - 2048) * S, z: (Math.floor(n / WIDE) - 2048) * S });
    for (const radius of onFoot ? [0.6, 0.5] : [2.6, 1.95]) {
      const known = new Map<number, boolean>(), free = (n: number) => { let k = known.get(n); if (k === undefined) known.set(n, k = !blocked(g, spot(n), radius, onFoot)); return k; };
      // The target can be solid itself, such as a rock. Then beside it is near enough.
      let close = 0.6;
      while (close < 20 && !Array.from({ length: 16 }, (_, i) => i / 16 * 6.28).some(a => !blocked(g, { x: to.x + Math.sin(a) * (close - 0.5), z: to.z + Math.cos(a) * (close - 0.5) }, radius, onFoot))) close += 0.5;
      const first = id(Math.round(from.x / S), Math.round(from.z / S)), cost = new Map([[first, 0]]), came = new Map<number, number>(), queue: Map<number, number[]> = new Map(), guess = (n: number) => distanceTo(spot(n), to) * 1.15;
      let level = Math.floor(guess(first));
      queue.set(level, [first]);
      for (let looked = 0; looked < 60000 && queue.size; looked++) {
        while (!queue.has(level)) level++;
        const list = queue.get(level)!, n = list.pop()!;
        if (!list.length) queue.delete(level);
        if (distanceTo(spot(n), to) < close) {
          const path = [spot(n)];
          for (let m = came.get(n); m !== undefined; m = came.get(m)) path.unshift(spot(m));
          return path.slice(1);
        }
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const m = n + di + dj * WIDE, c = cost.get(n)! + S * Math.hypot(di, dj);
          if (c >= (cost.get(m) ?? Infinity) || !free(m)) continue;
          cost.set(m, c);
          came.set(m, n);
          const l = Math.max(level, Math.floor(c + guess(m)));
          if (!queue.has(l)) queue.set(l, []);
          queue.get(l)!.push(m);
        }
      }
    }
    return [];
  }

  goHome(): void { this.goTo({ x: 0, z: 0 }, () => distanceTo(me(this.g), { x: 0, z: 0 }) < 9); this.wait(1); }
  breathe(): void { while (this.g.s.oxygen < 0.98) this.wait(1); }

  /** Can we get to a point and back on the air we have? */
  airFor(to: Point): boolean {
    if (this.g.s.inRover) return true;
    const metres = distanceTo(me(this.g), to) + distanceTo(to, { x: 0, z: 0 });
    return this.g.s.oxygen * suitAir(this.g) > metres / 5 + 15;
  }

  /** Get everything on a list into the stores, making what cannot be mined. */
  gather(cost: Cost): void {
    const g = this.g;
    for (let i = 0; !canAfford(g, cost); i++) {
      if (i > 40) throw new Error('Going round in circles for ' + JSON.stringify(cost));
      for (const k of ITEMS) {
        const id = recipeFor(k), short = (cost[k] ?? 0) - g.s.stores[k];
        if (id && short > 0) this.produce(id, Math.ceil(short / RECIPES[id].gives[k]!));
      }
      this.mineAll(Object.fromEntries(MINERALS.filter(k => cost[k]).map(k => [k, cost[k]])));
    }
  }
  produce(id: RecipeId, batches: number): void {
    const each = Math.min(batches, 4);
    this.gather(Object.fromEntries(Object.entries(RECIPES[id].takes).map(([k, n]) => [k as ItemKind, n * each])));
    this.work(id, each);
  }
  /** Walk up, put it on the list, and wait at home until it is done. */
  work(id: MakeId, times = 1): void {
    const g = this.g, at = making(id).at;
    if (g.s.inRover) { this.goHome(); pressSecond(g); this.step(); }
    this.goHome();
    this.breathe();
    if (!this.goToWork(findBuilding(g, at)!)) throw new Error('Could not reach ' + at);
    const building = (g.use as { building: number }).building;
    for (let i = 0; i < times; i++) { const problem = startJob(g, building, id); if (problem) throw new Error(`${id}: ${problem}`); }
    this.goHome();
    const b = g.s.buildings.find(b => b.id === building)!;
    for (let i = 0; b.jobs.length; i++) { this.wait(1); if (i > 1500) throw new Error(`${id} never finished: ${JSON.stringify([b, gridOf(g, b.id)])}`); }
  }
  mineAll(cost: Cost): void {
    const g = this.g;
    while (!canAfford(g, cost)) {
      const want = MINERALS.find(k => g.s.stores[k] + bag(g)[k] < (cost[k] ?? 0));
      const tool = want && !g.s.inRover && DIG[want].hand;
      if (tool === 'drill' && !g.s.upgrades.drill) { this.make('drill'); continue; }
      const d = want && nearestDeposit(g, want);
      if (want && !d && total(bag(g)) < bagSize(g)) { this.search(want); continue; }
      if (!d || total(bag(g)) >= bagSize(g) || !this.airFor(d)) { this.goHome(); this.breathe(); if (want && !this.airFor(d!)) throw new Error('No reachable ' + want); continue; }
      if (this.goTo(d, () => g.target === d || (g.target?.kind === want))) this.mineHere(() => g.s.stores[want] + bag(g)[want] < cost[want]!);
    }
  }
  /** Scan, and follow the traces until this mineral turns up. */
  search(kind: DepositKind): void {
    const g = this.g;
    if (!g.s.inRover) { this.goHome(); this.breathe(); }
    for (let i = 0; !nearestDeposit(g, kind); i++) {
      if (i > 60) throw new Error('Never found ' + kind);
      this.wait(TUNE.scan.rest);
      scan(g);
      const t = trace(g, kind), p = { ...me(g) };
      if (nearestDeposit(g, kind)) return;
      if (!t) throw new Error('No more ' + kind);
      if (!this.airFor(t)) throw new Error('Too far to walk: ' + kind);
      this.goTo(t, () => distanceTo(me(g), p) > 45 || !!nearestDeposit(g, kind), 30);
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
    const seam = kind === 'rig' ? nearestSeam(g, g.s)! : null, spot = seam ? { site: { ...seam, angle: 0 }, from: { x: seam.x * (1 - 7 / Math.hypot(seam.x, seam.z)), z: seam.z * (1 - 7 / Math.hypot(seam.x, seam.z)) } } : this.findSite(kind);
    if (!this.goTo(spot.from, () => distanceTo(g.s, spot.from) < 1.2)) throw new Error('Could not walk to the place for ' + kind);
    startPlacing(g, kind);
    for (let i = 0; g.placing; i++) {
      if (i > 120) throw new Error(`No room for ${kind}: ${g.placing.problem}`);
      g.input = { x: (spot.site.x - g.s.x) * 0.02, z: (spot.site.z - g.s.z) * 0.02, mine: false }; // look at it
      this.step();
      if (distanceTo(g.placing, spot.site) < 3 && !g.placing.problem) { pressAction(g); break; }
    }
    if (g.placing) throw new Error('Could not place ' + kind);
    const b = g.s.buildings.at(-1)!;
    if (g.cabling) {
      // Try, and go and make more cable if there is too little.
      for (let i = 0; i < 4 && g.cabling; i++) {
        const near = gridOf(g, 0).ids.filter(id => id !== b.id).sort((p, q) => cableLength(g.s, b.id, p) - cableLength(g.s, b.id, q))[0], there = placeOf(g.s, near)!;
        this.goHome();
        this.goTo(there, () => g.cabling?.to === near, 60);
        const { to, problem, pieces } = g.cabling;
        if (to === near && !problem) { pressAction(g); break; }
        pressSecond(g);
        this.gather({ cable: pieces + 3 });
        this.goHome();
        startCable(g, b.id);
        this.step();
      }
      if (!g.s.cables.some(c => c.a === b.id || c.b === b.id)) throw new Error(`Could not connect ${kind}: ${JSON.stringify(g.cabling)}`);
    }
    this.goHome();
    this.wait(BLD[kind].time + 1);
    if (!isOnline(g, kind)) throw new Error(kind + ' did not come online');
    for (let i = 0; BLD[kind].power < 0 && !isPowered(g, b); i++) { this.wait(1); if (i > 1500) throw new Error(kind + ' never got power'); }
  }

  /** Scan until something turns up under the ground, always from full air. */
  findSeam(): void {
    const g = this.g;
    for (let i = 0; !seamsKnown(g).length; i++) {
      if (i > 20) throw new Error('Never found anything underground');
      this.goHome();
      this.breathe();
      const next = [...seams].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], p = { ...me(g) };
      this.goTo(next, () => distanceTo(me(g), p) > 20 * (i + 1), 30);
      this.wait(TUNE.scan.rest);
      scan(g);
    }
  }
  /** A free place beside a road, close to the ship. Lays more road when there is none. */
  findSite(kind: BuildingKind): { site: Point & { angle: number }; from: Point } {
    const g = this.g;
    for (let more = 0; more < 25; more++) {
      const free = g.s.roads.flatMap(r => roadSpots(r).flatMap(p => [1, -1].map(side => ({ site: siteAt(kind, p, side), from: { x: p.x, z: p.z } }))))
        .sort((a, b) => distanceTo(a.from, { x: 0, z: 0 }) - distanceTo(b.from, { x: 0, z: 0 })).find(o => !placingProblem(g, kind, o.site, o.site.angle));
      if (free) return free;
      this.pave();
    }
    throw new Error('No room for ' + kind);
  }
  /** Lay one more piece, wherever it stays closest to the ship. */
  pave(): void {
    const g = this.g, starts: Point[] = [...Array.from({ length: 12 }, (_, i) => ({ x: Math.sin(i / 6 * Math.PI) * 11.5, z: Math.cos(i / 6 * Math.PI) * 11.5 })), ...g.s.roads.flatMap(r => [r.a, r.b, r.c])];
    const tries = starts.flatMap(from => Array.from({ length: 12 }, (_, i) => ({ from, to: { x: from.x + Math.sin(i / 6 * Math.PI) * 20, z: from.z + Math.cos(i / 6 * Math.PI) * 20 } })))
      .filter(t => g.s.roads.every(r => roadSpots(r).every(p => distanceTo(p, t.to) > 16))).sort((a, b) => Math.hypot(a.to.x, a.to.z) - Math.hypot(b.to.x, b.to.z));
    startRoad(g);
    for (const t of tries) {
      g.paving!.from = null;
      aimRoad(g, t.from);
      if (!g.paving!.near) continue;
      pressAction(g);
      aimRoad(g, t.to);
      if (g.paving!.problem) continue;
      pressAction(g);
      pressSecond(g);
      return this.step();
    }
    throw new Error('Nowhere to lay a road');
  }
  /** Feed a building at the command center until it reaches its next level. */
  improve(kind: BuildingKind): void {
    const g = this.g, b = findBuilding(g, kind)!, was = levelOf(b);
    this.gather(upgradeOf(g, b)!.cost);
    this.goHome();
    this.goTo(findBuilding(g, 'command')!, () => g.use?.kind === 'command');
    if (!feedAll(g, b)) throw new Error(`${kind}: ${upgradeOf(g, b)!.problem}`);
    this.goHome();
    for (let i = 0; levelOf(b) === was; i++) { this.wait(1); if (i > 600) throw new Error(`${kind} never improved: ${JSON.stringify([upgradeOf(g, b), b])}`); }
  }

  make(id: UpgradeId): void { this.gather(UPG[id].cost); this.work(id); if (!this.g.s.upgrades[id]) throw new Error('Did not get ' + id); }

  board(): void { const g = this.g; if (!this.goTo(g.s.rover!, () => g.canBoard)) throw new Error('No rover'); pressSecond(g); this.step(); }

  reload(): void { this.g = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(this.g))))); begin(this.g); }

  visitZero(): void {
    const g = this.g;
    for (let i = 0; i < 6 && distanceTo(g.s.rover!, ZERO) > 25; i++) this.goTo(ZERO, () => distanceTo(g.s.rover!, ZERO) < 14);
    pressSecond(g); this.step();
    if (!this.goTo(ZERO, () => g.use?.kind === 'zero')) throw new Error('Could not reach the wreck: ' + JSON.stringify([g.s.x, g.s.z, g.s.oxygen, g.s.rover, g.cutscene, g.s.step, g.use, g.s.inRover]));
    pressAction(g);
    if (!g.events.some(e => e.type === 'readLog')) throw new Error('The log did not play');
    finishLog(g);
    this.step();
  }
}
