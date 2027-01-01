// The exploratory missions on Veyra: signs of life, those who were here before, and what became of Horizon Zero.
// The places themselves, and what is read there, are in places.ts.
import { BLD, RES, type ItemKind } from './data.ts';
import { findMine } from './finding.ts';
import { findBuilding, type Game } from './game.ts';
import { atHand, whereIs } from './hands.ts';
import type { Point } from './maths.ts';
import { mines } from './mines.ts';
import type { Mission, MissionStep } from './missions.ts';
import { LABS, isSeen, isStudied, labLeft, placeOf, type LabId, type PlaceId } from './places.ts';
import { cacheOf, dropDown, isOpened, isSpotted, type CacheId } from './salvage.ts';
import { siteOf } from './sites.ts';
import { depositSpots } from './planet.ts';
import { clock } from './time.ts';
import { LANDER } from './game.ts';
import { SHIP } from './state.ts';

/** How wide the circle on the map is, in metres, while a place has not been seen. */
const WIDE = 120;
/** Somewhere in that circle, but never in the middle: the same spot every time. */
const roughly = (id: PlaceId): Point => about(placeOf(id));
const about = (p: Point): Point => { const a = p.x * 0.7 + p.z * 1.3; return { x: p.x + Math.sin(a) * WIDE * 0.6, z: p.z + Math.cos(a) * WIDE * 0.6 }; };

/** Go to a place, find it, and study it. */
const find = (id: PlaceId, title: string, text: string, radio: string): MissionStep => ({
  id, title, text, radio,
  done: g => isStudied(g, id),
  where: g => lacking(g, id) ?? (isSeen(g, id) ? placeOf(id) : roughly(id)),
  around: g => isSeen(g, id) || lacking(g, id) ? 0 : WIDE,
  progress: g => needs(id).map(([k, n]) => `${RES[k].name} ${Math.min(n, atHand(g, k))}/${n}`).join(', '),
});
const needs = (id: PlaceId) => Object.entries(placeOf(id).takes ?? {}) as [ItemKind, number][];
/** Where to fetch what a place needs, while you do not carry it. */
function lacking(g: Game, id: PlaceId): Point | null {
  for (const [k, n] of needs(id)) if (atHand(g, k) < n) {
    const at = whereIs(g, k)[0];
    return at ? at.id === SHIP ? LANDER : g.s.buildings.find(b => b.id === at.id) ?? null : findBuilding(g, 'workshop');
  }
  return null;
}

/** Bring samples to the base and have them examined. */
const examine = (id: LabId, title: string, text: string, radio: string): MissionStep => ({
  id: 'lab-' + id, title, text, radio,
  done: g => labLeft(g, id) === 0,
  where: g => findBuilding(g, LABS[id].at),
  progress: g => { const left = labLeft(g, id), b = findBuilding(g, LABS[id].at); return left !== null ? `Being examined, ${clock(Math.ceil(left))} left` : !b || b.built < 1 ? `Your base has no ${BLD[LABS[id].at].name.toLowerCase()} yet. The samples will keep` : ''; },
  wait: g => labLeft(g, id) || null,
});

/** Go to a crash or a depot, find it, and open it. */
const fetch = (id: Exclude<CacheId, 'drop'>, title: string, text: string, radio: string): MissionStep => ({
  id, title, text, radio,
  done: g => isOpened(g, id),
  where: g => isSpotted(g, id) ? siteOf(id) : about(siteOf(id)),
  around: g => isSpotted(g, id) ? 0 : WIDE,
  progress: () => '',
});

export const EXPLORATION: Mission[] = [
  {
    id: 'life', kind: 'explore', title: 'Signs of life',
    about: 'Something on Veyra is growing. Find out what it is, and how much of it there is.',
    opens: g => !!(g.s.upgrades.light || g.s.upgrades.rover), after: 'Opens when you have your first rover.',
    steps: [
      find('mat', 'Find the dark stain', 'Orbit saw a dark patch beside the thermal field in the north. Drive there and look at it up close.', 'Now that you have wheels, Commander: orbit shows a dark stain beside the thermal field north of you. It is bigger than it was last week. Rock does not do that.'),
      find('garden', 'Find the stone garden', 'The same colour shows up in the southwest, where no warm ground is. Find out what it is.', 'We are all looking at your pictures up here, and nobody is saying much. There is a second patch, southwest of you. An old one, by the look of it.'),
      examine('mats', 'Examine the samples', 'Take the samples to a hydroponics hall with power and hand them in.', 'Get those samples under a light, Commander. The growing racks can keep them alive and tell us what they are made of.'),
      find('grove', 'Find where it still grows', 'Far to the south there is a crater with a light in it. Take the heavy rover and fill its tank.', 'It breathes, Commander. It takes in this thin air and gives off oxygen. And there is a light in a crater far to the south that we cannot explain. You will need the heavy rover.'),
    ],
    end: 'So we are not alone here. Control has gone into a meeting, and they have asked me not to talk about it on this channel. Something has been walking through that grove, Commander. Keep your eyes open.',
    reward: 'A living filter from the mats goes into your suit. Your air lasts a quarter longer.',
  },
  {
    id: 'zero', kind: 'explore', title: 'The one before you',
    about: 'Commander Adeyemi stood here eleven years ago. Follow her tracks from Horizon Zero.',
    opens: g => g.s.foundZero, after: 'Opens when you have found the signal in the northwest.',
    steps: [
      find('camp', 'Find her camp', 'Her log names a survey camp to the west of the ship. See what she left there.', 'Horizon Zero was a test without a crew, Commander. That is what my screen says. My screen also says there is a camp of hers to the west. I did not send you this.'),
      find('lostRover', 'Find her rover', 'She left the camp by rover. Its tracks went further west.', 'A core from under the spring. I have looked for that order, and somebody has deleted it. Her rover went west and never came back.'),
      find('drill', 'Find her drill', 'The big frozen spring in the south is where she was going. Look around it.', 'Three cuts. Please tell me that was the wind. She was on her way to the frozen spring in the far south, on foot, with a drill. Go and see how far she got.'),
    ],
    end: 'I have heard the recording. From now on, I tell you what I know before I tell Control. What I know is this: they have never once asked me how you are. They ask how deep you have dug.',
    reward: 'Adeyemi’s charts show every mine, and the uranium and iridium in the far lands.',
    finish: g => { for (const m of mines) findMine(g, m.id); for (const d of depositSpots) if ((d.kind === 'uranium' || d.kind === 'iridium') && !d.bare && d.mine === undefined) g.found.add(d.id); },
  },
  {
    id: 'builders', kind: 'explore', title: 'Who was here',
    about: 'There are stones on Veyra that no wind has shaped. Find them, and find out what they are for.',
    opens: g => g.s.missions?.at.life === 'done' || g.s.missions?.at.zero === 'done', after: 'Opens when you have finished Signs of life, or The one before you.',
    steps: [
      find('stone1', 'Find the straight shadow', 'There is a shadow with a straight edge in a great crater to the northwest. Go and see what throws it.', 'Orbit has a picture I want you to see for yourself. A great crater, northwest of you, and a shadow in it with a perfectly straight edge.'),
      find('stone2', 'Follow the line', 'The longest line on the stone points east, past the ship and on. Follow it.', 'We have run your pictures twice. It was cut, Commander, and it was cut long before there was a HELIX. That line points east. Right over your base, as it happens.'),
      find('stone3', 'Find the third stone', 'The map on the stone shows one more, far to the north. The rover needs its long-range cell to get there and back.', 'A map with your landing site on it. I would like to know who chose that site. There is one more stone, far to the north. Fit the long-range cell before you go.'),
      find('gate', 'Wake the ring', 'The ring lies on the far side of Veyra, to the west. Bring four power cells, and fit the long-range cell.', 'Holding something shut. I wish you had not said that. The ring on the map is on the far side, and it needs power. Four cells should do. Think about whether you want to.'),
    ],
    end: 'The white world is called Ossa, Commander. It is next on the list of landing sites. It has been on that list for twelve years. Say nothing on the open channel, and finish your base. We are going to need it.',
    reward: 'Your scanner listens the way the stones do. A scan reaches twice as far.',
  },
  {
    id: 'cargo', kind: 'explore', title: 'Lost cargo',
    about: 'Three supply landers were sent ahead of you and never answered. Find out where they came down, and take what is left.',
    opens: g => !!(g.s.upgrades.light || g.s.upgrades.rover), after: 'Opens when you have your first rover.',
    steps: [
      fetch('courier3', 'Find Courier 3', 'It was the first of three landers that were sent ahead with supplies. It should lie east of the ship.', 'You have wheels now, so here is something for a quiet hour. Three supply landers went down before you and never answered. One of them should lie east of you.'),
      fetch('courier7', 'Find Courier 7', 'The second lander aimed for the plain in the south. Look for it there.', 'So it crashed, and nobody told us. The next one was aiming for the plain in the south, Commander. I would not expect a soft landing there either.'),
      fetch('courier11', 'Find Courier 11', 'The last lander is far to the southeast. Its beacon still works now and then. Take the heavy rover.', 'We hear a beacon far to the southeast, on and off. That is Courier 11. If its memory is in one piece, we can learn why everything we drop on Veyra misses.'),
    ],
    end: 'That memory is worth more than the cargo, Commander. Something under the ground bends our signal, and now we know by how much. The next care package will come down a lot closer to your door.',
    reward: 'Care packages land closer to the ship, and the circle on the map is half as wide.',
  },
  {
    id: 'meridian', kind: 'explore', title: 'A suit for nobody',
    about: 'HELIX laid four sealed depots on Veyra for a crew that never came. Each one holds a piece of the same suit.',
    opens: g => g.s.foundZero, after: 'Opens when you have found the signal in the northwest.',
    steps: [
      fetch('depot1', 'Find depot one', 'Adeyemi’s log has a list of four depots. The first lies north of the ship.', 'Her log has a list in it. Four depots, laid down before she landed, and not one of them is in my files. The first is close to you, in the north.'),
      fetch('depot2', 'Find depot two', 'The second depot is in the west, a little past her camp.', 'Meridian. I asked what that is, and I was told to ask something else. The second depot is west of you, Commander.'),
      fetch('depot3', 'Find depot three', 'The third depot is far to the northeast. Take the heavy rover.', 'I have read the packing list twice. That is not a suit for building a base. The third one is far out, to the northeast.'),
      fetch('depot4', 'Find depot four', 'The last depot lies far to the northwest. Fit the long-range cell before you go.', 'One more, a very long way northwest. Whatever this suit was made for, it was made before anybody had set foot on Veyra.'),
    ],
    end: 'For work at depth, in the presence of. In the presence of what, Commander? Wear it, please. I would feel better if you did.',
    reward: 'The Meridian suit is complete. Worn together, its four pieces give you more air and keep out more radiation.',
  },
  {
    // Starts over each time a package has landed, see dropHits in salvage.ts.
    id: 'drop', kind: 'explore', title: 'Care package',
    about: 'The Long Patience drops you something special now and then. It never lands where it should, so you have to go out and fetch it.',
    opens: g => !!dropDown(g) && !dropDown(g)!.open, after: 'Opens when the first package comes down.',
    steps: [{
      id: 'fetch', title: 'Fetch the care package', text: 'It has come down away from the base. Go there and open it.',
      done: g => !!dropDown(g)?.open,
      where: g => isSpotted(g, 'drop') ? cacheOf(g, 'drop') : dropDown(g)?.near ?? null,
      around: g => isSpotted(g, 'drop') ? 0 : dropDown(g)?.wide ?? 0,
      progress: () => '',
    }],
    end: 'Did it arrive in one piece? Good. We will pack another one, Commander. Give us a day or so.',
    reward: 'The next one is being packed.',
    finish: g => { const d = dropDown(g); if (d?.was) { g.s.missions!.follow = d.was; delete d.was; } },
  },
];
