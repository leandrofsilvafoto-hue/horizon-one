// A simple player that walks, mines, builds and drives using only the same controls a person has.
import assert from 'node:assert/strict';
import { BLD, DIG, ITEMS, LEVELS, RECIPES, TUNE, ZERO, type BuildingKind, type Cost, type DepositKind, type ItemKind, type RecipeId, type UpgradeId } from '../src/data.ts';
import { scan, trace } from '../src/finding.ts';
import { atShip, bag, bagSize, findBuilding, isAboard, makeGame, me, nearestDeposit, rovers, stateToSave, suitAir, total, type Game } from '../src/game.ts';
import { atHand as nearHand, putIn, roomLeft, spotOf, takeOut, whereIs } from '../src/hands.ts';
import { begin, blocked, catchUp, finishLog, goAboard, goOutside, refill, pressAction, pressSecond, aimRoad, placingProblem, startCable, startPlacing, startRoad, tick } from '../src/simulation.ts';
import { making, recipeFor, startJob } from '../src/jobs.ts';
import { cableLength, cablePieces, gridOf, isPowered, placeOf } from '../src/power.ts';
import { SHIP, isSite, levelOf, readSave, type MakeId } from '../src/state.ts';
import { fromPlan, planOf } from '../src/plans.ts';
import { roadSpots, siteAt } from '../src/roads.ts';
import { feedAll, upgradeOf } from '../src/levels.ts';
import type { Building } from '../src/state.ts';
import { isMachine, nearestSeam, seams, seamsKnown } from '../src/underground.ts';
import { kindOf, type VehicleKind } from '../src/vehicles.ts';
import { KINDS, eventNow } from '../src/calendar.ts';
import { WEAR, about, dustOf, harmOf, repairCost, startRepair, startSweep } from '../src/wear.ts';
import { offShip } from '../src/aboard.ts';
import { distance as distanceTo, type Point } from '../src/maths.ts';

/** On foot only what is on the back counts, even beside a rover with something in it. */
const atHand = (g: Game, k: ItemKind): number => g.s.inRover ? nearHand(g, k) : g.s.pack[k];

export class Bot {
  g: Game;
  ticks = 0;
  blackouts = 0;
  away = 0; // seconds the game was closed
  radio: string[] = [];
  constructor(g: Game) { this.g = g; begin(g); }

  step(): void {
    const was = this.g.cutscene;
    tick(this.g);
    if (this.g.cutscene?.kind === 'blackout' && !was) this.blackouts++;
    for (const e of this.g.events.splice(0)) if (e.type === 'radio') this.radio.push(e.text);
    const e = eventNow(this.g);
    if (e && !this.hiding && !this.g.cutscene && KINDS[e.kind]?.shelter) this.hide();
    if (++this.ticks > 60 * 60 * 600) throw new Error(`Stuck on step ${this.g.s.step} after ten hours: ${JSON.stringify(this.g.s)}`);
  }
  hiding = false; hides = 0;
  /** A storm nobody lives through outside, or something falls from the sky: into the ship until it is over, and then on with whatever it was. */
  hide(): void {
    const g = this.g, drove = g.s.inRover, { mine } = g.input;
    this.hiding = true;
    if (drove) { this.goHome(); pressSecond(g); this.step(); }
    // The button at the ship, since the rover can stand where the ramp comes down. So come from the other side.
    for (const x of [-6, 6]) if (!isAboard(g)) { this.goTo(offShip(g.ship.heading, { x, z: -2 }), () => atShip(g, 3)); goAboard(g); this.step(); }
    assert.ok(isAboard(g), 'could not get into the ship');
    while (eventNow(g)) this.step();
    goOutside(g);
    this.step();
    // Out into the open again with a full suit: whatever comes next can be a long walk.
    if (drove) this.board(); else this.breathe();
    this.hides++;
    g.input.mine = mine;
    this.hiding = false;
  }
  wait(seconds: number): void { this.stop(); for (let i = 0; i < seconds * 60; i++) this.step(); }
  stop(): void { this.g.input = { x: 0, z: 0, mine: false }; }

  /** Go to where the work is done: inside for the ones with a room. */
  goToWork(b: Building): boolean {
    const at = planOf(b)?.stations[0];
    return this.goTo(at ? fromPlan(b, at) : b, () => this.g.use?.kind === b.kind);
  }

  /** Head for a point until arrive() is true, going round whatever is in the way. */
  goTo(to: Point, arrive: () => boolean, seconds = 500): boolean {
    let path: Point[] = [], last = { x: Infinity, z: 0 }, { hides } = this;
    for (let i = 0; i < seconds * 60; i++) {
      if (arrive()) { this.stop(); return true; }
      const p = me(this.g);
      if (hides !== this.hides) { hides = this.hides; path = this.findWay(p, to); } // come out of the ship after a storm: the old way can lead back up the ramp
      if (i % 60 === 0 && isAboard(this.g)) { goOutside(this.g); path = []; } // it strayed up the ramp, and no way is ever seen from in there
      if (i % 60 === 0) { if (!path.length || distanceTo(last, p) < 0.8) path = this.findWay(p, to); if (!path.length && distanceTo(last, p) < 0.1 && distanceTo(p, to) > 1) path = this.stepBack(p, to); last = { x: p.x, z: p.z }; }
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

  /** Pressed into a corner with no way to be seen from there: a few steps back, and on from there. */
  stepBack(p: Point, to: Point): Point[] {
    for (const far of [1.5, 2.5]) for (let a = 0; a < 6.2; a += 0.785) {
      const q = { x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far }, on = blocked(this.g, q, 0.5, !this.g.s.inRover) ? [] : this.findWay(q, to);
      if (on.length) return [q, ...on];
    }
    return [];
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

  goHome(): void { this.goTo({ x: 0, z: 0 }, () => atShip(this.g, this.g.s.inRover ? 5 : 3)); this.wait(0.1); }
  /** Fill the suit at the ship. */
  breathe(): void {
    if (this.g.s.oxygen > 0.9 || this.g.s.inRover) return;
    this.goHome();
    if (this.g.s.oxygen > 0.995) return; // it filled on the way
    const problem = refill(this.g);
    if (problem) throw new Error(`No air: ${problem}`);
    while (this.g.refilling) this.step();
  }

  /** Can we get to a point and back on the air we have? */
  airFor(to: Point): boolean {
    if (this.g.s.inRover) return true;
    const metres = distanceTo(me(this.g), to) + distanceTo(to, { x: 0, z: 0 });
    return this.g.s.oxygen * suitAir(this.g) > metres / 2.2 + 15;
  }
  /** Close the game for a while. */
  sleep(seconds: number): void { const before = this.g.s.time; catchUp(this.g, seconds); this.away += this.g.s.time - before; this.step(); }

  /** What makes the power, and what is out of order, gets repaired after something fell on it. */
  repair(): void {
    const g = this.g;
    for (const b of g.s.buildings) {
      if (this.repairing || b.built < 1 || b.mending !== undefined || harmOf(b) < (b.kind === 'solar' ? WEAR.slow : 0.9) || eventNow(g)) continue;
      this.repairing = true;
      this.bring(repairCost(b), null);
      if (!this.goTo(b, () => distanceTo(me(g), b) < about(b).reach + WEAR.sweepReach - 1)) throw new Error('Could not reach the broken ' + b.kind);
      const problem = startRepair(g, b);
      if (problem) throw new Error(`repair of ${b.kind}: ${problem}`);
      this.stash();
      this.repairing = false;
    }
  }
  repairing = false;
  /** After a dust storm the arrays lie under sand, and Mission Control says to brush them. */
  brush(): void {
    const g = this.g, sandy = g.s.buildings.filter(b => b.kind === 'solar' && b.built >= 1 && dustOf(b) > 0.4);
    if (!sandy.length || eventNow(g)) return;
    if (g.s.inRover) { this.goHome(); pressSecond(g); this.step(); }
    for (const b of sandy) {
      this.breathe();
      if (!this.goTo(b, () => distanceTo(me(g), b) < about(b).reach + WEAR.sweepReach - 1)) throw new Error('Could not reach the sandy array');
      assert.equal(startSweep(g, b), '');
      for (let i = 0; g.sweep && i < 1500; i++) this.step();
      assert.ok(dustOf(b) < 0.1, 'still sandy');
    }
    this.goHome();
  }

  /** Walk to where things lie. */
  goWhere(id: number): void {
    const g = this.g;
    if (g.s.inRover) { this.goHome(); pressSecond(g); this.step(); }
    if (g.s.oxygen < 0.5) this.breathe();
    if (id === SHIP) return this.goHome();
    const b = g.s.buildings.find(b => b.id === id)!;
    if (isSite(b) || isMachine(b.kind) ? !this.goTo(b, () => g.use?.building === id) : !this.goToWork(b)) throw new Error('Could not reach ' + b.kind);
  }
  stash(): void { this.goHome(); putIn(this.g, spotOf(this.g, { at: 'ship' })!); }

  /** Carry everything on a list to one place by hand, digging and making what is not there. Without a place it stays in the backpack. */
  bring(cost: Cost, to: { id: number; have: () => Readonly<Cost>; put: () => void } | null): void {
    const g = this.g;
    for (let i = 0; ; i++) {
      if (i > 400) throw new Error('Going round in circles for ' + JSON.stringify([cost, to?.have(), g.s.pack]));
      const need = (k: ItemKind) => (cost[k] ?? 0) - (to?.have()[k] ?? 0), short = ITEMS.filter(k => need(k) > 0), enough = short.every(k => atHand(g, k) >= need(k));
      if (!short.length || (!to && enough)) return;
      if (to && short.some(k => atHand(g, k)) && (enough || !roomLeft(g))) { this.goWhere(to.id); to.put(); continue; }
      const k = short.find(k => atHand(g, k) < need(k))!, lies = whereIs(g, k).find(o => o.id !== to?.id), id = recipeFor(k);
      if (!roomLeft(g)) { this.stash(); continue; }
      if (lies) { this.goWhere(lies.id); takeOut(g, spotOf(g, lies.id === SHIP ? { at: 'ship' } : { at: 'building', id: lies.id })!, { [k]: Math.min(roomLeft(g), need(k) - atHand(g, k)) }); continue; }
      if (id) { if (total(g.s.pack)) this.stash(); this.produce(id, Math.ceil(need(k) / RECIPES[id].gives[k]!)); continue; }
      this.mine(k as DepositKind, need(k) - atHand(g, k));
    }
  }
  /** Get everything on a list into the ship. */
  gather(cost: Cost): void { this.bring(cost, { id: SHIP, have: () => this.g.s.stores, put: () => putIn(this.g, spotOf(this.g, { at: 'ship' })!) }); }
  into(b: Building, cost: Cost): void { this.bring(cost, { id: b.id, have: () => (isSite(b) ? b.fed : b.tray) ?? (b.built < 1 ? cost : {}), put: () => putIn(this.g, spotOf(this.g, { at: 'building', id: b.id })!, cost) }); }

  produce(id: RecipeId, batches: number): void { this.work(id, Math.min(batches, TUNE.queue)); }
  /** Bring the materials, put it on the list, and stay away until it is done. */
  work(id: MakeId, times = 1): void {
    const g = this.g, m = making(id), b = findBuilding(g, m.at)!;
    if (!b) throw new Error(`${id} needs a ${m.at}`);
    this.into(b, Object.fromEntries(Object.entries(m.takes).map(([k, n]) => [k, n * times])));
    this.goWhere(b.id);
    for (let i = 0; i < times; i++) { const problem = startJob(g, b.id, id); if (problem) throw new Error(`${id}: ${problem}`); }
    this.goHome();
    for (let i = 0; b.jobs.length; i++) { if (i % 20 === 0) { this.brush(); this.repair(); } this.sleep(120); if (i > 1500) throw new Error(`${id} never finished: ${JSON.stringify([b, gridOf(g, b.id)])}`); }
  }
  /** Dig some of one mineral, until there is enough or no more fits. */
  mine(want: DepositKind, count: number): void {
    const g = this.g, tool = DIG[want].hand;
    if (tool === 'drill' && !g.s.upgrades.drill) { if (total(g.s.pack)) this.stash(); this.make('drill'); return; }
    if (tool === 'core' && !g.s.upgrades.core) {
      if (total(g.s.pack)) this.stash();
      if (!g.s.inRover) this.board();
      const goal = g.s.rover!.cargo[want] + Math.min(count, roomLeft(g));
      while (g.s.rover!.cargo[want] < goal) this.dig(want, () => g.s.rover!.cargo[want] < goal);
      this.stash();
      pressSecond(g); this.step();
      return;
    }
    const goal = g.s.pack[want] + Math.min(count, roomLeft(g));
    while (g.s.pack[want] < goal) this.dig(want, () => g.s.pack[want] < goal);
  }
  dig(want: DepositKind, more: () => boolean): void {
    const g = this.g, d = nearestDeposit(g, want);
    if (!d) return this.search(want);
    if (!this.airFor(d)) { this.breathe(); if (!this.airFor(d)) throw new Error('No reachable ' + want); return; }
    if (this.goTo(d, () => g.target === d || g.target?.kind === want)) this.mineHere(more);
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
    this.breathe();
    const seam = isMachine(kind) ? nearestSeam(g, g.s, Infinity, kind)! : null, k = seam ? 1 - 7 / Math.hypot(seam.x, seam.z) : 0, spot = seam ? { site: { ...seam, angle: 0 }, from: { x: seam.x * k, z: seam.z * k } } : this.findSite(kind);
    if (!this.goTo(spot.from, () => distanceTo(g.s, spot.from) < 1.2)) throw new Error(`Could not walk to the place for ${kind}: ${JSON.stringify([spot.from, me(g), g.s.oxygen, g.s.body, g.cutscene, g.s.big, g.s.rover && { x: g.s.rover.x, z: g.s.rover.z }, this.radio.slice(-3)])}`);
    startPlacing(g, kind);
    for (let i = 0; g.placing; i++) {
      if (i > 120) throw new Error(`No room for ${kind}: ${g.placing.problem}`);
      g.input = { x: (spot.site.x - g.s.x) * 0.02, z: (spot.site.z - g.s.z) * 0.02, mine: false }; // look at it
      this.step();
      if (distanceTo(g.placing, spot.site) < 3 && !g.placing.problem) { pressAction(g); break; }
    }
    if (g.placing) throw new Error('Could not place ' + kind);
    const b = g.s.buildings.at(-1)!;
    this.into(b, BLD[kind].cost);
    if (BLD[kind].power || kind === 'battery' || isMachine(kind)) this.connect(b);
    this.goHome();
    for (let i = 0; b.built < 1; i++) { if (i % 20 === 0) { this.brush(); this.repair(); } this.sleep(120); if (i > 1000) throw new Error(kind + ' was never finished'); }
    for (let i = 0; BLD[kind].power < 0 && !isPowered(g, b); i++) { this.wait(1); if (i > 1500) throw new Error(kind + ' never got power'); }
  }
  /** Fetch enough cable and run it to the nearest thing on the ship's line. */
  connect(b: Building): void {
    const g = this.g, near = gridOf(g, SHIP).ids.filter(id => id !== b.id).sort((p, q) => cableLength(g.s, b.id, p) - cableLength(g.s, b.id, q))[0];
    if (total(g.s.pack)) this.stash();
    this.bring({ cable: cablePieces(cableLength(g.s, b.id, near)) }, null);
    startCable(g, b.id);
    this.goTo(placeOf(g.s, near)!, () => g.cabling?.to === near, 60);
    if (g.cabling?.to !== near || g.cabling.problem) throw new Error(`Could not connect ${b.kind}: ${JSON.stringify(g.cabling)}`);
    pressAction(g);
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
    this.bring(upgradeOf(g, b)!.cost, { id: findBuilding(g, 'command')!.id, have: () => b.fed ?? (b.improving === undefined ? {} : LEVELS[kind]![was - 1].cost), put: () => { if (!feedAll(g, b)) throw new Error(`${kind}: ${upgradeOf(g, b)!.problem}`); this.step(); } });
    this.goHome();
    for (let i = 0; levelOf(b) === was; i++) { if (i % 20 === 0) { this.brush(); this.repair(); } this.sleep(120); if (i > 600) throw new Error(`${kind} never improved: ${JSON.stringify([upgradeOf(g, b), b])}`); }
  }

  make(id: UpgradeId): void { this.work(id); if (!this.g.s.upgrades[id]) throw new Error('Did not get ' + id); }

  /** Get into a vehicle, the heavy rover unless told otherwise. */
  board(kind: VehicleKind = 'heavy'): void { const g = this.g, r = rovers(g.s).find(o => kindOf(o) === kind); if (!r || !this.goTo(r, () => g.canBoard && g.s.rover === r)) throw new Error('No ' + kind); pressSecond(g); this.step(); }

  reload(): void { this.g = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(this.g))))); begin(this.g); }

  visitZero(): void {
    const g = this.g;
    for (let i = 0; i < 6 && distanceTo(g.s.rover!, ZERO) > 25; i++) { if (!g.s.inRover) this.board(); this.goTo(ZERO, () => distanceTo(g.s.rover!, ZERO) < 14); }
    pressSecond(g); this.step();
    if (!this.goTo(ZERO, () => g.use?.kind === 'zero')) throw new Error('Could not reach the wreck: ' + JSON.stringify([g.s.x, g.s.z, g.s.oxygen, g.s.rover, g.cutscene, g.s.step, g.use, g.s.inRover]));
    pressAction(g);
    if (!g.events.some(e => e.type === 'readLog')) throw new Error('The log did not play');
    finishLog(g);
    this.step();
  }
}
