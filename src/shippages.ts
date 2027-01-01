// The pages you open inside the ship. The hold is the same page as outside, in storage.ts; the bunk and the suit rack need no page.
import type { ShipStation } from './aboard.ts';
import { KINDS, alarmOn, eventNow, soundAlarm } from './calendar.ts';
import { outlook } from './storms.ts';
import { DAY, HOUR, TUNE } from './data.ts';
import { sunShare, total, type Game } from './game.ts';
import { crewOf, kept, outdoors } from './people.ts';
import { goOutside } from './simulation.ts';
import { gridOf } from './power.ts';
import { act, closeSheet, deck, facts, meter, openSheet } from './sheets.ts';
import { crewAsleep, hourOf, isRested, sleepProblem } from './sleep.ts';
import { setStage } from './stage.ts';
import { SHIP } from './state.ts';
import { openStorage } from './storage.ts';
import { clock } from './story.ts';

export const timeOf = (hours: number): string => { const h = ((hours % 24) + 24) % 24; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; };

export function openShipStation(g: Game, station: ShipStation, again = false): void {
  if (station === 'hold') return openStorage(g, { at: 'ship' });
  if (station !== 'helm') return;
  if (!again) setStage('ship');
  const s = g.s, grid = gridOf(g, SHIP), part = s.time / DAY % 1, day = part < 0.5, hour = hourOf(s);
  const e = eventNow(g), rings = alarmOn(g), out = crewOf(g).filter(p => outdoors(g, p)).length, n = s.crew;
  openSheet('Flight deck', deck(
    `<h3>Base alarm</h3><p${e && e.kind !== 'dust' && !rings && n ? ' class="stop"' : ''}>${rings ? n ? out ? `The crew drop everything and run for cover. ${out} of ${n} still outside.` : 'The sirens sound, and everybody is under a roof.' : 'The sirens sound over an empty base.' : n ? e && KINDS[e.kind]?.shelter ? `Your crew do not know what is coming. ${out} of ${n} are outside.` : 'Calls all of your crew inside, wherever they are. They stay there until it stops.' : 'Calls the crew inside. They have not landed yet.'}</p>`
      + act('alarm', true, rings ? 'Stop the alarm' : 'Sound the alarm')
      + facts(['Sky', outlook(g)], ...(e?.left != null ? [[e.stage === 'warn' ? 'Gets here in' : 'Over in', clock(Math.ceil(e.left))] as [string, string]] : []))
      + `<h3>The base</h3>` + meter('Batteries on the ship’s line', `${Math.round(grid.stored)}/${Math.round(grid.size)} kWh`, grid.stored / (grid.size || 1))
      + facts(['Power', `${grid.net < 0 ? '−' : '+'}${Math.abs(grid.net).toFixed(1)} kW`], ['Buildings', String(s.buildings.filter(b => b.built >= 1).length)], ['In the ship’s hold', `${total(s.stores)} units`],
        ...(s.crew ? [['Crew', `${s.crew}, ${crewAsleep(g) ? `asleep until ${timeOf(TUNE.sleep.crew[1])}` : s.hungry ? 'hungry' : 'awake'}`], ['Meals for the crew', String(kept(g, 'meals'))]] as [string, string][] : [])),
    `<h3>Sol ${Math.floor(s.time / DAY + 0.25) + 1}, ${timeOf(hour)}</h3>` + meter('Sunlight', `${Math.round(sunShare(s) * 100)}%`, sunShare(s))
      + facts([day ? 'Sunset in' : 'Sunrise in', clock((day ? 0.5 - part : 1 - part) * DAY)], ['You', isRested(s) ? `Rested until ${timeOf(hour + (s.rested! - s.time) / HOUR)}` : sleepProblem(g) ? 'Awake' : 'Ready for bed'])
      + act('out', true, 'Step outside')),
  tap => { if (tap === 'alarm') { soundAlarm(g, !alarmOn(g)); openShipStation(g, 'helm', true); } if (tap === 'out') { closeSheet(); goOutside(g); } }, undefined, undefined, () => openShipStation(g, 'helm', true));
}
