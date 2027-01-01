import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SKILL, TUNE, type DepositKind } from '../src/data.ts';
import { payDeeds } from '../src/deeds.ts';
import { digProblem, makeGame, packSize, roverRange, stateToSave, suitAir, unitTime, type Game } from '../src/game.ts';
import { begin, tick } from '../src/simulation.ts';
import { BRANCHES, SKILLS, SKILL_IDS, forget, gain, has, learn, learnProblem, pointsAt, pointsLeft, rankOf, stepXp, xpOf, type SkillId } from '../src/skills.ts';
import { newState, readSave, type State } from '../src/state.ts';

/** On the ground, past the landing. */
function onFoot(change: (s: State) => void = () => {}): Game {
  const s = newState('helix');
  Object.assign(s, { savedAt: 1, x: 40, z: 60 });
  change(s);
  const g = makeGame(s);
  begin(g);
  return g;
}
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };
const again = (g: Game) => { const b = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g))))); begin(b); return b; };
/** Learn it and all that comes before it, whatever it takes. */
const teach = (g: Game, id: SkillId) => { for (let k: SkillId | undefined = id; k; k = SKILLS[k].needs) if (!has(g.s, k)) g.s.skills!.has.push(k); };

test('levels take more each time, and give points', () => {
  const g = onFoot();
  g.s.skills!.by = {};
  assert.deepEqual(rankOf(g.s), { level: 1, into: 0, of: 100 });
  gain(g, 99, 'Test');
  assert.equal(pointsLeft(g.s), 0);
  gain(g, 1, 'Test');
  assert.deepEqual(rankOf(g.s), { level: 2, into: 0, of: 150 });
  assert.equal(pointsLeft(g.s), 1);
  for (let l = 2; l < 5; l++) gain(g, stepXp(l), 'Test');
  assert.equal(pointsLeft(g.s), 5, 'the fifth level gives one more');
  assert.equal(pointsAt(10), 11);
});

test('the trees hang together', () => {
  for (const id of SKILL_IDS) {
    const k = SKILLS[id], up = k.needs && SKILLS[k.needs];
    assert.ok(k.branch in BRANCHES && k.cost > 0, id);
    if (up) assert.ok(up.branch === k.branch && (up.level ?? 1) <= (k.level ?? 1), `${id} comes after ${k.needs}`);
  }
});

test('a skill takes the one before it, a level and points, and can be given back', () => {
  const g = onFoot();
  g.s.skills!.by = {};
  assert.equal(learn(g, 'steady'), 'Needs 1 skill point');
  gain(g, 100, 'Test');
  assert.equal(learn(g, 'hotRock'), 'Learn Steady hands first');
  assert.equal(learn(g, 'steady'), '');
  assert.equal(learnProblem(g.s, 'steady'), 'Learned');
  assert.equal(pointsLeft(g.s), 0);
  assert.equal(learn(g, 'hotRock'), 'Needs commander level 5');
  forget(g);
  assert.equal(pointsLeft(g.s), 1);
});

test('digging pays once for each unit, and a better ore pays more', () => {
  const g = onFoot();
  payDeeds(g);
  const was = xpOf(g.s);
  g.s.mined.iron += 10;
  payDeeds(g); payDeeds(g);
  assert.equal(xpOf(g.s), was + 10);
  g.s.mined.iridium += 10;
  payDeeds(g);
  assert.equal(xpOf(g.s), was + 60);
  g.s.mined.sand += 500;
  payDeeds(g);
  assert.equal(xpOf(g.s), was + 60, 'sand teaches nothing');
});

test('new ground pays, and the same ground does not pay twice', () => {
  const g = onFoot();
  run(g, 1);
  const was = g.s.skills!.by.Exploring ?? 0, n = g.s.skills!.been.length;
  g.found.clear();
  g.s.x += 160; run(g, 1);
  assert.equal(g.s.skills!.been.length, n + 1);
  assert.ok(g.s.skills!.by.Exploring > was);
  g.s.x -= 160; run(g, 1);
  assert.equal(g.s.skills!.been.length, n + 1);
});

test('a new level is announced', () => {
  const g = onFoot();
  g.events = [];
  gain(g, 5000, 'Test');
  g.s.mined.iron += 1;
  payDeeds(g);
  g.s.mined.iron += 20000;
  run(g, 9);
  assert.ok(g.events.some(e => e.type === 'toast' && /^Level \d+\. You have \d+ skill points to spend/.test(e.text)), JSON.stringify(g.events));
});

test('an older save keeps the mining skill it had, and is paid for what it did', () => {
  for (let rank = 1; rank <= SKILL.length; rank++) {
    const g = onFoot(s => { s.mined.iron = SKILL[rank - 1]; s.upgrades = { core: true, shield: true }; }), works = (k: DepositKind) => digProblem(g, k) === '';
    assert.equal(works('uranium'), rank >= 3, `uranium at ${rank}`);
    assert.equal(works('iridium'), rank >= 4, `iridium at ${rank}`);
    assert.ok(Math.abs(unitTime(onFoot()) / unitTime(g) - (0.9 + 0.1 * rank)) < 1e-9, 'as fast as before');
    assert.ok(xpOf(g.s) >= SKILL[rank - 1]);
    const points = pointsLeft(g.s), back = again(g);
    assert.equal(points, pointsAt(rankOf(g.s).level), 'the gift costs none of the points');
    assert.deepEqual(back.s.skills, g.s.skills);
    assert.equal(pointsLeft(back.s), points, 'paid only once');
  }
});

test('a save with a skill this version does not know still opens', () => {
  const g = onFoot();
  g.s.skills!.has.push('flying');
  const back = again(g);
  assert.equal(pointsLeft(back.s), pointsLeft(g.s));
  assert.throws(() => readSave({ ...JSON.parse(JSON.stringify(stateToSave(g))), skills: { by: { a: -5 }, paid: {}, has: [], gift: 0, been: [] } }));
});

test('running is faster, uses up stamina, and it comes back', () => {
  const far = (run2: boolean, ...skills: SkillId[]) => {
    const g = onFoot(s => { s.x = 300; s.z = 300; });
    skills.forEach(k => teach(g, k));
    const x = g.s.x;
    g.input = { x: 1, z: 0, mine: false, run: run2 };
    run(g, 5);
    return { g, m: Math.abs(g.s.x - x) };
  };
  const walk = far(false), ran = far(true), legs = far(true, 'legs');
  assert.ok(ran.m > walk.m * 1.25, `${ran.m} and ${walk.m}`);
  assert.equal(walk.g.breath, 1);
  assert.ok(ran.g.breath < 0.85 && legs.g.breath > ran.g.breath);
  run(ran.g, 21);
  assert.ok(ran.g.winded || ran.g.breath < 0.4, 'out of breath in the end');
  ran.g.input = { x: 0, z: 0, mine: false };
  run(ran.g, TUNE.run.back + 1);
  assert.equal(ran.g.breath, 1);
});

test('skills change what they say', () => {
  const g = onFoot(s => { s.upgrades = { rover: true }; s.rover = { x: 60, z: 60, heading: 0, charge: 1, cargo: structuredClone(s.pack) }; });
  const pack = packSize(g), air = suitAir(g), range = roverRange(g);
  teach(g, 'back'); teach(g, 'driver');
  assert.equal(packSize(g), pack * 1.25);
  assert.ok(Math.abs(suitAir(g) / air - 1.2) < 1e-9);
  assert.ok(Math.abs(roverRange(g) / range - 1.2) < 1e-9);
});

test('with a tight grip a blackout leaves the backpack alone', () => {
  for (const grip of [false, true]) {
    const g = onFoot();
    if (grip) teach(g, 'grip');
    g.s.pack.iron = 5;
    g.s.body!.health = 0.001;
    g.s.oxygen = 0;
    run(g, 2);
    assert.equal(g.s.pack.iron, grip ? 5 : 0);
  }
});
