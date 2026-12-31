// What you see while the commander sleeps: the cabin goes dark and the clock runs.
import { DAY } from './data.ts';
import type { Game } from './game.ts';
import { smooth } from './maths.ts';
import { el, show } from './page.ts';
import { timeOf } from './shippages.ts';
import { hourOf, sleepLength } from './sleep.ts';

/** How dark the cabin is: 0 awake, 1 deep asleep. The lamps come up again just before waking. */
export function dozing(g: Game): number {
  const z = g.sleep;
  return z ? smooth(0, 2.5, z.t) * (1 - smooth(sleepLength(z) - 2.5, sleepLength(z), z.t)) : 0;
}
let shown = '';
export function showSleep(g: Game): void {
  const z = g.sleep, text = z ? timeOf(hourOf(g.s)) : '';
  if (text === shown) return;
  if (!shown !== !text) { show(el('sleep'), !!z); el('hud').classList.toggle('sleeping', !!z); }
  shown = text;
  if (!z) return;
  el('sleep').children[1].textContent = text;
  el('sleep').children[2].textContent = `Sol ${Math.floor(g.s.time / DAY + 0.25) + 1}. The clock runs, the machines keep their own time.`;
}
