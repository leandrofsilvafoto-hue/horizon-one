// The thin visor frame around the screen. It opens up at the top for the stores and at the bottom for the place readouts.
import { clamp } from './maths.ts';
import { small } from './layout.ts';
import { el } from './page.ts';
import { look } from './view.ts';

const EDGE = 9, CORNER = 22, SLOPE = 20;
const svg = el('frame');
const hands = [...document.querySelectorAll<HTMLElement>('#hud > .hand')]; // apart from the frame, so moving them never redraws it
let from = 0, long = 0;

/** Where a readout sits, or null when it is hidden on this screen. */
function room(id: string): DOMRect | null { const r = el(id).getBoundingClientRect(); return r.width ? r : null; }

/** Draw the frame to fit the screen and the readouts set into it. Call when either changes size. */
export function drawFrame(): void {
  if (small()) return; // no frame in the hands, to see more of the planet
  const w = innerWidth, h = innerHeight, top = room('stores'), low = room('place'), e = EDGE, c = CORNER;
  const l = (x: number, y: number) => `L${x.toFixed(1)} ${y.toFixed(1)}`;
  // The readouts reach the edge of a narrow screen, and then the frame simply runs below them.
  const notch = (r: DOMRect | null, y: number, edge: number, way: 1 | -1): string => {
    if (!r) return '';
    const a = Math.max(r.left, e + SLOPE), b = Math.min(r.right, w - e - SLOPE);
    return way > 0 ? l(a - SLOPE, edge) + l(a, y) + l(b, y) + l(b + SLOPE, edge) : l(b + SLOPE, edge) + l(b, y) + l(a, y) + l(a - SLOPE, edge);
  };
  const full = top && top.width > w - 80, inside = `M${full ? e : e + c} ${full ? top.bottom : e}` + (full ? l(w - e, top.bottom) : notch(top, top?.bottom ?? 0, e, 1) + l(w - e - c, e) + l(w - e, e + c))
    + l(w - e, h - e - c) + l(w - e - c, h - e) + notch(low, low?.top ?? 0, h - e, -1) + l(e + c, h - e) + l(e, h - e - c) + (full ? '' : l(e, e + c)) + 'Z';
  long = Math.min(220, h * 0.26);
  from = (h - long) / 2;
  const marks = Array.from({ length: 21 }, (_, i) => { const y = from + long * i / 20, n = i % 10 ? i % 5 ? 4 : 7 : 11; return `M${e} ${y.toFixed(1)}h${n}M${w - e} ${y.toFixed(1)}h${-n}`; }).join('');
  const bright = [top && !full ? `M${top.left} ${top.bottom}h26M${top.right} ${top.bottom}h-26` : '', low ? `M${low.left} ${low.top}h26M${low.right} ${low.top}h-26` : '',
    `M${e} ${h - e - c - 30}v30l${c} ${c}h30M${w - e} ${h - e - c - 30}v30l${-c} ${c}h-30`, full ? '' : `M${e} ${e + c + 30}v-30l${c} ${-c}h30M${w - e} ${e + c + 30}v-30l${-c} ${-c}h-30`].join('');
  svg.innerHTML = `<path class="hull" fill-rule="evenodd" d="M0 0H${w}V${h}H0Z${inside}"/><path class="hair" d="${inside}"/><path class="marks" d="${marks}"/><path class="bright" d="${bright}"/>`;
}

/** The left scale shows the camera's tilt, the right one its distance. */
export function moveHands(): void {
  const at = [clamp((1.35 - look.pitch) / 1.23, 0, 1), clamp(Math.log(look.zoom / 9) / Math.log(105 / 9), 0, 1)];
  hands.forEach((h, i) => { const to = `translateY(${Math.round(from + long * at[i])}px)`; if (h.style.transform !== to) h.style.transform = to; });
}

addEventListener('resize', drawFrame);
const watch = new ResizeObserver(drawFrame);
for (const id of ['stores', 'place']) watch.observe(el(id));
