import assert from 'node:assert/strict';
import { test } from 'node:test';
import { less, more } from '../src/bonus.ts';
import { UPG, type UpgradeId } from '../src/data.ts';
import { makeGame, packSize, stateToSave, suitAir, type Game } from '../src/game.ts';
import { ARMOUR, GEAR, GEAR_IDS, fitIn, fitOn, gearName, gearShares, gotGear, isFound, seatOf, shareWords, socketsOn, takeOff, wear, wholeSet, wornOn, type GearId } from '../src/gear.ts';
import { SITES } from '../src/sites.ts';
import { stillToCome } from '../src/salvage.ts';
import { newState, readSave, type State } from '../src/state.ts';

const start = (more: Partial<State> = {}): Game => makeGame({ ...newState('kestrel'), savedAt: 1, step: 'depot', ...more });
const give = (g: Game, ...ids: GearId[]) => { for (const id of ids) if (!isFound(id)) (g.s.upgrades as Record<string, boolean>)[id] = true; for (const id of ids) gotGear(g.s, id); };

test('every piece has a name, words and something it gives, and can be had somewhere', () => {
  const sent = stillToCome(start());
  for (const id of GEAR_IDS) {
    assert.ok(gearName(id).length <= 22, id + ' fits a tile');
    assert.ok(shareWords(GEAR[id].gives).length > 0, id);
    if (isFound(id)) assert.equal(SITES.filter(o => o.gear === id).length + +sent.includes(id), 1, id + ' is found in one place');
    else assert.ok(UPG[id as UpgradeId], id + ' can be made');
  }
});

test('armor goes on by itself when nothing is there, and never takes the place of a piece', () => {
  const g = start();
  assert.equal(wornOn(g.s, 'chest'), null);
  give(g, 'guardChest');
  assert.equal(wornOn(g.s, 'chest'), 'guardChest');
  give(g, 'meridianChest');
  assert.equal(wornOn(g.s, 'chest'), 'guardChest', 'the player chooses');
  assert.ok(wear(g.s, 'chest', 'meridianChest'));
  assert.equal(wear(g.s, 'head', 'meridianChest'), false, 'not on the wrong part of the body');
  assert.equal(wear(g.s, 'head', 'guardHead'), false, 'not without having it');
});

test('components need a socket, sit in one place, and come along to another piece', () => {
  const g = start();
  give(g, 'ceramic');
  assert.equal(seatOf(g.s, 'ceramic'), null, 'no armor, no socket');
  give(g, 'meridianChest', 'rebreather', 'loadFrame');
  assert.ok(fitIn(g.s, 'chest', 'ceramic'));
  assert.deepEqual([...fitOn(g.s, 'chest')], ['rebreather', 'loadFrame', 'ceramic']);
  give(g, 'guardArms');
  assert.ok(fitIn(g.s, 'arms', 'ceramic'));
  assert.equal(seatOf(g.s, 'ceramic'), 'arms');
  assert.equal(fitOn(g.s, 'chest').length, 2, 'it is not in two places');
  give(g, 'guardChest');
  wear(g.s, 'chest', 'guardChest');
  assert.equal(fitOn(g.s, 'chest').length, socketsOn(g.s, 'chest'), 'what does not fit comes out');
  takeOff(g.s, 'ceramic');
  assert.equal(seatOf(g.s, 'ceramic'), null);
  wear(g.s, 'chest', null);
  assert.equal(fitOn(g.s, 'chest').length, 0);
});

test('what is worn counts in play, and a whole set gives more', () => {
  const g = start(), air = suitAir(g), pack = packSize(g);
  give(g, 'meridianChest', 'loadFrame');
  assert.ok(suitAir(g) > air, 'more air');
  assert.ok(packSize(g) > pack, 'more in the pack');
  const before = gearShares(g.s).radiation!;
  assert.equal(wholeSet(g.s), null);
  give(g, 'meridianHead', 'meridianArms', 'meridianLegs');
  assert.equal(wholeSet(g.s), 'meridian');
  assert.ok(Math.abs(gearShares(g.s).radiation! - before - GEAR.meridianHead.gives.radiation! - 0.1) < 1e-9);
  assert.ok(less(g.s, 'armor') > 0 && less(g.s, 'armor') < 1 && more(g.s, 'pace') > 1);
});

test('gear is kept in a save, and a broken save is refused', () => {
  const g = start();
  give(g, 'guardHead', 'cryoLoop', 'guardLegs');
  const save = JSON.parse(JSON.stringify(stateToSave(g)));
  assert.deepEqual(readSave(save).gear, g.s.gear);
  for (const spoil of [(s: any) => { s.gear.worn.head = 'crown'; }, (s: any) => { s.gear.worn.chest = 'guardHead'; }, (s: any) => { s.gear.own = ['cryoLoop', 'cryoLoop']; }, (s: any) => { s.gear.fit = { head: ['cryoLoop'], legs: ['cryoLoop'] }; }, (s: any) => { s.gear.worn.arms = 'meridianArms'; }]) {
    const bad = structuredClone(save); spoil(bad);
    let read: unknown = null; try { read = readSave(bad); } catch { /* refused */ }
    assert.ok(!read);
  }
  for (const a of ARMOUR) assert.ok(wear(g.s, a, null));
});
