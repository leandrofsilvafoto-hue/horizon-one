// The missions about the creatures of Veyra: meeting them, clearing their burrows, holding the base, and filling an empty place in the crew.
// How the creatures behave is in aliens.ts.
import { everCleared, nearestNest, nestById, nestCleared, podsLeft, raid } from './aliens.ts';
import { findBuilding, LANDER, me, type Game } from './game.ts';
import type { Point } from './maths.ts';
import type { Mission } from './missions.ts';
import { missing } from './resupply.ts';
import type { BuildingKind } from './data.ts';

const upTo = (name: string, n: number, all: number) => `${name} ${Math.min(n, all)}/${all}`;
const many = (g: Game, kind: BuildingKind) => g.s.buildings.filter(b => b.kind === kind && b.built >= 1).length;
const FIRST = 1, GREAT = 5, HIVE = 17, HILL = 25; // see nests
const nest = (g: Game): Point | null => nearestNest(g, me(g));
const felled = (g: Game, who: 'matriarch' | 'colossus') => (g.s.wild?.felled?.[who] ?? 0) > 0;
/** The nearest pod of a hive that still lives, or the hive itself. */
const podOf = (g: Game, id: number): Point | null => [1, 2, 3].map(i => nestById(id + i)!).find(n => !nestCleared(g, n.id)) ?? nestById(id);
const armed = (g: Game) => !!g.s.upgrades.pistol || !!g.s.arms?.primary;

export const ENCOUNTERS: Mission[] = [
  {
    id: 'contact', kind: 'encounter', title: 'Something alive',
    about: 'Something lives under the ice of Veyra, and it has started to come up. Find out what it is, and whether it bleeds.',
    opens: g => armed(g) || !!g.s.wild?.met, after: 'Opens when you have made your first weapon.',
    steps: [
      {
        id: 'meet', title: 'Find what dug the hole', text: 'Something has opened the ground beyond the old wreck. Take a weapon, go there and see what it is.',
        radio: 'I am glad you are armed, Commander, because there is something I have to show you. The ground has opened beyond the wreck of Horizon Zero, and it opened from below. Go and look, but do not go close.',
        done: g => !!g.s.wild?.met, where: () => nestById(FIRST), progress: () => '',
      },
      {
        id: 'hunt', title: 'Bring three of them down', text: 'Take out your weapon and hold the large button. Keep moving, so that the acid of the tall ones misses you.',
        radio: 'They will not let you get near that burrow, and they will not let you get near the ice either. We need to know if they can be stopped. Keep your distance and shoot.',
        done: g => (g.s.wild?.killed ?? 0) >= 3, where: nest, progress: g => upTo('Creatures', g.s.wild?.killed ?? 0, 3),
      },
    ],
    end: 'So that is what is under the ice. Adeyemi knew, Commander. It is all in the logs, and somebody up here took the page out before you left. I am sending you everything we have on where they are soft.',
    reward: 'You know where they are soft. Every shot at them, from you, your guards and your turrets, does a quarter more harm.',
  },
  {
    id: 'burrows', kind: 'encounter', title: 'Into the nest',
    about: 'They come out of burrows, and as long as one is alive, more of them will follow. Attacks on the base come from the nearest one.',
    opens: g => g.s.missions?.at.contact === 'done' && !!g.s.arms?.primary, after: 'Opens after Something alive, once you have a shotgun, a rifle or a plasma cannon.',
    steps: [
      {
        id: 'clear', title: 'Destroy a burrow', text: 'Shoot at the burrow itself until it falls in. While you do, more of them come out, so bring plenty of ammunition.',
        radio: 'They breed in those mounds, Commander. We counted four of them coming out of one in an hour. If a burrow goes, its creatures go with it. Bring more ammunition than you think you need.',
        done: g => everCleared(g, 'burrow') > 0, where: nest, progress: () => '',
      },
      {
        id: 'great', title: 'Destroy the great burrow', text: 'The largest of them lies far to the northeast. A breaker guards it. Fill the tank of the heavy rover, and take your best weapon.',
        radio: 'That one was small. There is another far to the northeast, and the ground around it shakes at night. Whatever lives in there is as big as your rover. Plan this one properly.',
        done: g => g.s.wild?.cleared[GREAT] !== undefined, where: () => nestById(GREAT), progress: () => '',
      },
    ],
    end: 'The ground has gone still out there. They have pulled back, Commander. They will dig again, but it will take them a long time to forget this.',
    reward: 'Every burrow you destroy now stays empty twice as long.',
  },
  {
    id: 'harvest', kind: 'encounter', title: 'What they are made of',
    about: 'Their small nests are full of organic matter, more than your racks grow in a day. Take it from them.',
    opens: g => g.s.missions?.at.contact === 'done', after: 'Opens after Something alive.',
    steps: [
      {
        id: 'raid', title: 'Raid two small nests', text: 'The small nests lie closer to the base than the burrows, and only two or three creatures live in each. Shoot at the sacs until they burst.',
        radio: 'I have looked at what you scraped off your boots, Commander. It is food. Not good food, but the racks can use it. There are small nests all around the base, and they are not well guarded.',
        done: g => everCleared(g, 'little') >= 2, where: g => nearestNest(g, me(g), 'little'), progress: g => upTo('Nests', everCleared(g, 'little'), 2),
      },
      {
        id: 'carry', title: 'Collect 60 organics from nests', text: 'What is left of a nest stays where it fell. Stand next to it, or drive up to it, and collect it. A vehicle carries far more than your backpack.',
        radio: 'That is how it is done. Now bring it home. It does not run away, so you can come back with a vehicle if it is too much to carry.',
        done: g => (g.s.wild?.harvest ?? 0) >= 60, where: g => g.s.wild?.loot?.[0] ?? nearestNest(g, me(g), 'little'), progress: g => upTo('Organics', g.s.wild?.harvest ?? 0, 60),
      },
    ],
    end: 'Your cook asked me what is in the stew. I told them it is from the racks. Keep going, Commander. The nests fill again after an hour or so, and now we know which parts are worth taking.',
    reward: 'You know which parts are worth taking. Every nest leaves half as much organic matter again.',
  },
  {
    id: 'mother', kind: 'encounter', title: 'The mother of them',
    about: 'The burrows are only the edge of it. Far to the north stands a whole base of theirs, and something in it makes all the others.',
    opens: g => everCleared(g, 'burrow') > 0 && !!g.s.upgrades.rover, after: 'Opens when you have destroyed a burrow and own the heavy rover.',
    steps: [
      {
        id: 'cannon', title: 'Build the rail cannon', text: 'Make it at the vehicle depot. It sits on the roof of the heavy rover. At the wheel, the weapon button takes it out and the large button fires it.',
        radio: 'I have pictures from orbit that I did not want to show you. There is a tower in the north, and something walks around it that is bigger than your rover. A rifle will not help you there. I am sending plans for a cannon.',
        done: g => !!g.s.upgrades.cannon, where: g => findBuilding(g, 'depot'), progress: () => '',
      },
      {
        id: 'pods', title: 'Destroy the three nests of the hive', text: 'They stand around the tower and feed it. As long as one of them is alive, nothing hurts the tower. Arrive with a full battery, because every shot of the cannon uses some of it.',
        radio: 'Every shot comes out of the battery that has to bring you home, so count them. Take the three nests around the tower first.',
        done: g => podsLeft(g, HIVE) === 0 || nestCleared(g, HIVE), where: g => podOf(g, HIVE), progress: g => upTo('Nests', 3 - podsLeft(g, HIVE), 3),
      },
      {
        id: 'matriarch', title: 'Bring down the Matriarch', text: 'Only the cannon gets through her shell. She spits from far away and sets down small ones while she fights, so keep the rover moving.',
        radio: 'The nests are gone and she knows it. Do not stand still, Commander.',
        done: g => felled(g, 'matriarch'), where: () => nestById(HIVE), progress: () => '',
      },
      {
        id: 'heart', title: 'Destroy the heart of a hive', text: 'The tower is open now. Shoot at it until it comes down, and collect what is left with the rover.',
        done: g => everCleared(g, 'hive') > 0, where: () => nestById(HIVE), progress: () => '',
      },
    ],
    end: 'I watched the tower fall from up here. I have also been looking at your shots, Commander, and the rails throw away almost half of what you put into them. I can fix that from here.',
    reward: 'A shot of the cannon takes forty percent less from the battery.',
  },
  {
    id: 'hill', kind: 'encounter', title: 'The hill that walks',
    about: 'There is a hill in the west that was not there last week.',
    opens: g => felled(g, 'matriarch'), after: 'Opens when the Matriarch is dead.',
    steps: [
      {
        id: 'siege', title: 'Build the siege cannon', text: 'A longer barrel for the rail cannon, made at the depot. It needs iridium, which the burrows and the far craters have.',
        radio: 'You should see this. There is a hill in the west, and it was four hundred metres further away last week. Before you go and look at it, make that barrel longer.',
        done: g => !!g.s.upgrades.siege, where: g => findBuilding(g, 'depot'), progress: () => '',
      },
      {
        id: 'colossus', title: 'Bring down the Colossus', text: 'It is slow, but one blow wrecks a rover. Stay far away from it, keep driving, and keep firing.',
        radio: 'It is slower than your rover. That is the only good thing I can tell you about it.',
        done: g => felled(g, 'colossus'), where: () => nestById(HILL), progress: () => '',
      },
    ],
    end: 'It is down. I have measured one of its plates, and it is harder than anything we make. I want that on your rover, Commander.',
    reward: 'Plates of its shell on your vehicles. Creatures do half as much damage to whatever you drive.',
  },
  {
    id: 'hold', kind: 'encounter', title: 'Hold the line',
    about: 'They have noticed the base. Get it ready, and keep it standing.',
    opens: g => !!g.s.wild?.raid || (g.s.wild?.raids ?? 0) > 0, after: 'Opens when the base is attacked for the first time.',
    steps: [
      {
        id: 'first', title: 'Get through the attack', text: 'Sound the alarm on the flight deck so that your crew take cover. Then defend the base. Nobody inside a building that stands can be hurt.',
        done: g => (g.s.wild?.raids ?? 0) >= 1, where: g => raid(g)?.from ?? LANDER, progress: g => { const r = raid(g); return r ? upTo('Beaten', r.size - r.left, r.size) : ''; },
      },
      {
        id: 'guns', title: 'Put up two turrets', text: 'Turrets fire by themselves as long as they have power. Give somebody from your crew the order Guard, and a turret sees further and fires faster.',
        radio: 'They will be back, and there will be more of them. You cannot be everywhere, Commander, so let the base defend itself. Two turrets, with power, on the side they came from.',
        done: g => many(g, 'turret') >= 2, where: g => findBuilding(g, 'turret') ?? LANDER, progress: g => upTo('Turrets', many(g, 'turret'), 2),
      },
      {
        id: 'again', title: 'Beat off three attacks', text: 'Each attack is larger than the last. Walls hold them up while your turrets fire. Repair what they break before the next one comes.',
        radio: 'That looks like a base that can bite back. Now we wait for them. Use the time to repair, and to close the gaps in your walls.',
        done: g => (g.s.wild?.raids ?? 0) >= 3, where: () => null, progress: g => upTo('Attacks', g.s.wild?.raids ?? 0, 3),
      },
    ],
    end: 'Three times, and you are still there. I have been watching them from up here, Commander, and I know now how they move before they come. Next time I can warn you sooner.',
    reward: 'Control warns you of attacks a minute and a half earlier.',
  },
  {
    id: 'chair', kind: 'encounter', title: 'An empty chair',
    about: 'You have lost somebody. Ask the Long Patience to send another.',
    opens: g => !!g.s.fallen?.length, after: 'Opens if somebody from your crew dies.',
    steps: [
      {
        id: 'ask', title: 'Ask for somebody new', text: 'Open Crew in the menus, or the communications hub, and ask for new crew. The hub needs power.',
        done: g => !!g.s.resupply || missing(g) === 0, where: g => findBuilding(g, 'comms'), progress: () => '',
      },
      {
        id: 'wait', title: 'Wait for ship two', text: 'New crew are on their way down. This goes on while the game is closed.',
        done: g => !g.s.resupply && (g.s.replaced ?? 0) > 0, where: g => findBuilding(g, 'spaceport'), progress: () => '', wait: g => g.s.resupply?.left ?? null,
      },
    ],
    end: 'They read the name on the wall before they left, Commander. They wanted to come anyway.',
    reward: 'Ship two stays ready. From now on, new crew arrive in half the time.',
  },
];
