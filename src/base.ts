// The Base menu: every kind of building you have, with its picture and what it is doing right now. Walk up to one and tap Open, or use the Base tab from anywhere.
import { BLD, BUILDINGS, DAY, TUNE, UPG, type BuildingKind, type UpgradeId } from './data.ts';
import { canBreathe, countOnline, powerSize, sunHeight, type Game } from './game.ts';
import { clock } from './hud.ts';
import { clamp, distance } from './maths.ts';
import { deck, facts, item, openSheet } from './sheets.ts';
import { setStage } from './stage.ts';
import { thumbs } from './thumbs.ts';

const signed = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(1);
const sunShare = (time: number) => clamp(sunHeight({ time } as Game['s']) * 2.2, 0, 1);
const meter = (name: string, value: string, share: number) => `<div class="meter" style="--share:${clamp(share, 0, 1)}"><span>${name}</span><b>${value}</b><i></i></div>`;
/** Seconds until the batteries are full or empty at the present rate. */
const batteryTime = (g: Game) => { const room = g.net > 0 ? powerSize(g) - g.s.power : g.s.power; return Math.abs(g.net) < 0.01 || room < 0.5 ? null : room / (Math.abs(g.net) * 0.12); };
const fitted = (g: Game, at: 'workshop' | 'depot') => facts(...(Object.keys(UPG) as UpgradeId[]).filter(k => UPG[k].at === at).map((k): [string, string] => [UPG[k].name, g.s.upgrades[k] ? 'Made' : 'Not made yet']));
const powered = (g: Game) => g.s.power > 0 ? 'Working' : 'Stopped, no power';

/** How much sun there is through one day, with a line at this moment. */
function sunCurve(g: Game): string {
  const at = (i: number) => `${i * 2} ${(90 - sunShare(i / 100 * DAY) * 78).toFixed(1)}`, line = Array.from({ length: 101 }, (_, i) => at(i)).join('L'), now = g.s.time / DAY % 1 * 200;
  return `<svg class="curve" viewBox="0 0 200 92" preserveAspectRatio="none" role="img" aria-label="Sunlight through one day"><path class="under" d="M${line}L200 92H0Z"/><path d="M${line}"/><path class="now" d="M${now} 0V92"/></svg><div class="times"><span>Sunrise</span><span>Sunset</span><span>Sunrise</span></div>`;
}

/** What each building has to say. A new kind of building needs an entry here. */
const PAGES: Record<BuildingKind, (g: Game, n: number) => string> = {
  solar: (g, n) => meter('Making now', `${(BLD.solar.power * n * sunShare(g.s.time)).toFixed(1)} of ${BLD.solar.power * n}`, sunShare(g.s.time)) + sunCurve(g),
  battery: (g, n) => {
    const time = batteryTime(g);
    return meter('Stored in the base', `${Math.round(g.s.power)}/${powerSize(g)}`, g.s.power / powerSize(g))
      + facts([g.net < 0 ? 'Empty in' : 'Full in', time ? clock(time) : g.net < 0 ? 'Empty' : 'Full'], ['Room from batteries', String(TUNE.batteryPower * n)], ['Ship battery', String(TUNE.basePower)]);
  },
  oxygen: g => facts(['Status', powered(g)], ['Refills your suit within', '45 m'], ['Your suit', `${Math.round(g.s.oxygen * 100)}%${canBreathe(g) ? ', refilling here' : ''}`]),
  habitat: (g, n) => facts(['Status', powered(g)], ['Beds', String(4 * n)], ['Crew living here', String(g.s.crew)], ['Crew gather', g.s.crew && g.s.power > 0 ? `${n} ${n > 1 ? 'units' : 'unit'} every ${TUNE.crewGatherEvery} s` : 'Nothing yet']) + (g.s.crew ? '' : '<p class="hint">The crew comes down once there is a landing pad.</p>'),
  workshop: g => fitted(g, 'workshop') + '<p class="hint">Walk up to it and tap Open to make things.</p>',
  depot: g => (g.s.rover ? meter('Rover charge', Math.round(g.s.rover.charge * 100) + '%', g.s.rover.charge) : '') + fitted(g, 'depot') + '<p class="hint">Walk up to it and tap Open to make things.</p>',
  pad: g => facts(['Status', 'Lit and level'], ['Crew landed', String(g.s.crew)]),
};

export function openBase(g: Game, seen?: BuildingKind): void {
  const all = BUILDINGS.filter(k => g.s.buildings.some(b => b.kind === k)), now = seen ?? all[0];
  const sum = `<div class="sum"><div><small>Power stored</small><b>${Math.round(g.s.power)}/${powerSize(g)}</b></div><div><small>Power balance</small><b>${signed(g.net)}</b></div></div>`;
  if (!now) return openSheet('Base', '<div class="story"><p>Nothing is built yet. Bring minerals back to the ship to unload them, then open Build and choose a solar array.</p></div>', () => {}, undefined, 'base');
  const n = countOnline(g, now), sites = g.s.buildings.filter(b => b.kind === now && b.built < 1), b = BLD[now], near = Math.min(...g.s.buildings.filter(b => b.kind === now).map(b => distance(b, g.s)));
  const list = all.map(k => { const on = countOnline(g, k), coming = g.s.buildings.filter(b => b.kind === k).length - on; return item(k, thumbs[k], BLD[k].name, [on ? `${on} online` : '', coming ? `${coming} being built` : ''].filter(Boolean).join(', '), k === now, false); });
  setStage(now);
  openSheet('Base', deck(sum + list.join(''), `<h3>${b.name}</h3><p>${b.text}</p>`
    + facts([b.power > 0 ? 'Power made' : 'Power used', b.power ? `${Math.abs(b.power * n)}${b.power > 0 ? ' in full sun' : ''}` : 'None'], ['Nearest', `${Math.round(near)} m away`])
    + sites.map(s => meter('Being built', clock(Math.ceil((1 - s.built) * TUNE.buildTime)) + ' left', s.built)).join('') + (n ? PAGES[now](g, n) : '')), id => openBase(g, id.slice(4) as BuildingKind), undefined, 'base');
}
