// Which kind of screen this is, and keeping things in the world clear of the panels. The places themselves are in layout.css.
import { clamp } from './maths.ts';
import { el } from './page.ts';

/**
 * desk: a computer, with the vitals in the lower left corner.
 * tablet and phone, upright and sideways: held in two hands, so the lower corners belong to the thumbs and everything to read is higher up.
 */
export type Fit = 'desk' | 'tablet-upright' | 'tablet-sideways' | 'phone-upright' | 'phone-sideways';
export function fitFor(w: number, h: number, touch: boolean): Fit {
  const way = w < h ? 'upright' : 'sideways';
  if (Math.min(w, h) <= (touch ? 620 : 500)) return `phone-${way}`;
  return !touch && w >= 1200 && h >= 680 ? 'desk' : `tablet-${way}`;
}

let touch = matchMedia('(pointer: coarse)').matches;
function choose(): void {
  document.documentElement.dataset.fit = fitFor(innerWidth, innerHeight, touch);
  measure();
}

type Box = { l: number; t: number; r: number; b: number };
const PANELS = ['stores', 'commander', 'goal', 'vitals', 'bodyNote', 'radio', 'toast', 'dial', 'bearing', 'menu', 'fps', 'place', 'roadTools', 'wallTools'], GAP = 6;
let toolsHigh = 0;
let panels: Box[] = [], line: Box | null = null; // where the panels are, and the words in the world
const sizes = { callout: { w: 240, h: 60 }, marker: { w: 60, h: 40 } };

const boxOf = (e: Element): Box | null => { const r = e.getBoundingClientRect(); return r.width && r.height ? { l: r.left - GAP, t: r.top - GAP, r: r.right + GAP, b: r.bottom + GAP } : null; };
/** Look where the panels are now. A few times a second is enough, since they only change with their words. */
export function measure(): void {
  panels = [...PANELS.map(id => el(id)).filter(Boolean), ...el('actions').children].map(boxOf).filter(b => b !== null);
  if (thumb) putStick(thumb); // a message may have come up where it was
  const tools = Math.max(...['roadTools', 'wallTools'].map(id => el(id)?.offsetHeight ?? 0));
  if (tools && tools !== toolsHigh) el('hud').style.setProperty('--tools', (toolsHigh = tools) + 'px'); // messages sit above them
  const words = el('callout').children[1] as HTMLElement, marker = el('marker');
  if (words.offsetWidth) sizes.callout = { w: words.offsetWidth, h: words.offsetHeight };
  if (marker.offsetWidth) sizes.marker = { w: marker.offsetWidth, h: marker.offsetHeight };
}

const touching = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
/** Would something here lie over a panel, or over the words in the world? */
export const covered = (l: number, t: number, r: number, b: number): boolean => { const a = { l, t, r, b }; return panels.some(p => touching(a, p)) || !!stick && touching(a, stick) || !!line && !el('callout').classList.contains('hide') && touching(a, line); };

type Side = { l: number; t: number; r: number; b: number }; // from a point to each side of what belongs to it
/** The place nearest to x, y where something is on the screen and touches none of these, or null when there is none. */
function nearest(side: Side, others: Box[], x: number, y: number): { x: number; y: number } | null {
  const lowX = GAP - side.l, highX = Math.max(lowX, innerWidth - GAP - side.r), lowY = GAP - side.t, highY = Math.max(lowY, innerHeight - GAP - side.b);
  const free = (x: number, y: number) => { const a = { l: x + side.l, t: y + side.t, r: x + side.r, b: y + side.b }; return !others.some(p => touching(a, p)); };
  x = clamp(x, lowX, highX);
  y = clamp(y, lowY, highY);
  if (free(x, y)) return { x, y };
  let best: { x: number; y: number } | null = null;
  // It always lies against the side of a panel, or straight across from where we are.
  const xs = [x, ...others.flatMap(p => [p.l - side.r, p.r - side.l])].filter(v => v >= lowX && v <= highX), ys = [y, ...others.flatMap(p => [p.t - side.b, p.b - side.t])].filter(v => v >= lowY && v <= highY);
  let least = Infinity;
  for (const px of xs) for (const py of ys) { const far = Math.hypot(px - x, py - y); if (far < least && free(px, py)) { least = far; best = { x: px, y: py }; } }
  return best;
}

/** Where the callout or the marker goes for something in the world at x, y. null: a full screen has no room for it now. */
export function clearOf(what: 'callout' | 'marker', x: number, y: number): { x: number; y: number } | null {
  const { w, h } = sizes[what], call = what === 'callout';
  // The words of the callout hang up and to the right of its dot.
  const side = call ? { l: -4, t: -52 - h, r: 41 + w, b: 5 } : { l: -w / 2, t: -h, r: w / 2, b: 0 };
  const best = nearest(side, [...panels, ...stick ? [stick] : [], ...!call && line && !el('callout').classList.contains('hide') ? [line] : []], x, y);
  if (call) line = best && { l: best.x + side.l, t: best.y + side.t, r: best.x + side.r, b: best.y + side.b };
  return best;
}

let stick: Box | null = null, thumb: { x: number; y: number } | null = null;
/** Draw the stick for a thumb at x, y: under it, or as near as it gets without lying over anything. null: no thumb. */
export function putStick(at: { x: number; y: number } | null): void {
  thumb = at;
  stick = null;
  if (!at) return;
  const e = el('stick'), r = e.offsetWidth / 2, { x, y } = nearest({ l: -r, t: -r, r, b: r }, panels, at.x, at.y) ?? at;
  e.style.left = x + 'px';
  e.style.top = y + 'px';
  stick = { l: x - r, t: y - r, r: x + r, b: y + r };
}

/** Held in the hands, or on a desk. */
export function setHand(fingers: boolean): void { if (touch !== fingers) { touch = fingers; choose(); } }
choose();
addEventListener('resize', choose);
// A laptop with a touch screen, or a tablet that said it has a mouse: the first finger tells.
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setHand(true); }, true);
