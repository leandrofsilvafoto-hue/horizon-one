// The tour of the screen on a new planet: one part at a time is lit up and explained, while everything stands still.
// To explain something new, add a line to PARTS.
import { el, show } from './page.ts';

type Stop = { at: string; title: string; text: string };
/** at: the part to light up, as a CSS selector. One that is hidden on this screen is left out. */
const PARTS: Stop[] = [
  { at: '#goal', title: 'Your objective', text: 'What to do next, and what it still needs. The orange marker out in the world shows you the way. More missions open as you go: see Missions in the menu.' },
  { at: '#body', title: 'Health and radiation', text: 'Health comes back when you rest indoors. Radiation must stay low: too much for too long makes you truly sick, and the cure is a very long time in bed.' },
  { at: '#air', title: 'Oxygen', text: 'How much air your suit has left, and for how long. Fill it at the ship or at an oxygen plant, before it runs out.' },
  { at: '#bars', title: 'Oxygen, health and radiation', text: 'Fill your oxygen at the ship or at an oxygen plant, before it runs out. Health comes back when you rest indoors. Radiation must stay low, or you get truly sick.' },
  { at: '#lines', title: 'Power and cargo', text: 'The power stored in the base, and how much you carry. Once you have a vehicle, a line below shows the charge of the one you last drove. When your crew lands, a line shows how they are doing.' },
  { at: '#stores', title: 'Minerals at the base', text: 'What lies at the base in all, for information. To use it, you carry it to where it is needed. The arrow hides them, and where only five fit you can drag to see the rest.' },
  { at: '#dial', title: 'The map', text: 'You are in the middle. It fills up as you find deposits. Tap it to see further.' },
  { at: '#place', title: 'Time and place', text: 'The hour on Veyra, and how long the light lasts.' },
  { at: '#commander', title: 'You', text: 'Tap your badge to see your suit, your tools, what you are able to mine, and the skills you can learn. When your crew lands, a page there gives them their jobs.' },
  { at: '#actions', title: 'What you can do', text: 'Scan, the radar symbol, looks for deposits. Build, the crane, puts up your base. The large button appears when there is something to mine, open or use.' },
  { at: '#menu', title: 'The menu', text: 'Pause, sound settings, and how to play. You can take this tour again from there.' },
];

let stops: Stop[] = [], now = 0, over: () => void = () => {};
export const touring = () => stops.length > 0;
const seen = (at: string) => { const r = document.querySelector(at)?.getBoundingClientRect(); return !!r && r.width > 4 && r.height > 4; };

export function startTour(done: () => void): void {
  stops = PARTS.filter(p => seen(p.at));
  over = done;
  now = 0;
  if (!stops.length) return done();
  show(el('tour'), true);
  draw();
}
export function endTour(): void {
  if (!stops.length) return;
  stops = [];
  show(el('tour'), false);
  (document.activeElement as HTMLElement | null)?.blur();
  over();
}
export function nextStop(): void { if (++now >= stops.length) endTour(); else draw(); }

function draw(): void {
  const { at, title, text } = stops[now], r = document.querySelector(at)!.getBoundingClientRect(), edge = 8, w = innerWidth, h = innerHeight;
  const x0 = Math.max(3, r.left - edge), y0 = Math.max(3, r.top - edge), x1 = Math.min(w - 3, r.right + edge), y1 = Math.min(h - 3, r.bottom + edge);
  Object.assign(el('lens').style, { left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
  const card = el('tourCard'), [count, name, words] = card.children;
  count.textContent = `${now + 1} of ${stops.length}`;
  name.textContent = title;
  words.textContent = text;
  el('tourNext').textContent = now === stops.length - 1 ? 'Start' : 'Next';
  // Beside the lit part where there is room: below, above, or to the side.
  const c = card.getBoundingClientRect(), gap = 16, middle = (x0 + x1) / 2 - c.width / 2;
  const [left, top] = y1 + gap + c.height < h - 10 ? [middle, y1 + gap] : y0 - gap - c.height > 10 ? [middle, y0 - gap - c.height] : x1 + gap + c.width < w - 10 ? [x1 + gap, y1 - c.height] : [x0 - gap - c.width, y1 - c.height];
  card.style.left = Math.max(10, Math.min(w - c.width - 10, left)) + 'px';
  card.style.top = Math.max(10, Math.min(h - c.height - 10, top)) + 'px';
  el('tourNext').focus({ preventScroll: true });
}
el('tourNext').onclick = nextStop;
el('tourSkip').onclick = endTour;
addEventListener('resize', () => { if (stops.length) { stops = stops.filter((s, i) => i < now || seen(s.at)); if (now >= stops.length) endTour(); else requestAnimationFrame(() => { if (stops.length) draw(); }); } });
