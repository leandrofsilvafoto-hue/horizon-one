// The round map: real height lines, what is around you, and a compass ring.
import { BLD } from './data.ts';
import { others, rovers, hasOre, me, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { el } from './page.ts';
import { SIZE, groundAt } from './planet.ts';
import { currentStep } from './story.ts';
import { isFree, seamsKnown } from './underground.ts';
import { look } from './view.ts';

const { hypot, PI, sin, cos } = Math;
const R = LOOK.radar, c = el<HTMLCanvasElement>('radar').getContext('2d')!, MID = 220, INNER = 178, OUTER = 212;
const RANGES = [75, 150, 300];
let range = 0, driving = false;
/** How far the map reaches, in metres. */
export const reach = () => RANGES[range];
el('dial').onclick = () => { range = (range + 1) % RANGES.length; };

/** Which way the camera looks, in degrees from north. */
export const bearing = () => ((Math.round(-look.yaw * 180 / PI) % 360) + 360) % 360;
export const wayName = (degrees: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];

const DOTS = 1.5, STEP = 1.6; // dots per metre, metres between height lines
let lines: HTMLCanvasElement | null = null;
/** The whole planet's height lines, drawn once from the real ground. */
function heightLines(): HTMLCanvasElement {
  const n = SIZE * DOTS, sheet = document.createElement('canvas'), p = sheet.getContext('2d')!, picture = new ImageData(n, n);
  sheet.width = sheet.height = n;
  const [r, g, b] = [1, 3, 5].map(i => parseInt(R.contour.slice(i, i + 2), 16));
  const row = (y: number) => Float32Array.from({ length: n + 1 }, (_, x) => groundAt(x / DOTS - SIZE / 2, y / DOTS - SIZE / 2) / STEP);
  let above = row(0);
  for (let y = 0; y < n; y++) {
    const below = row(y + 1);
    for (let x = 0; x < n; x++) {
      const h = above[x], slope = hypot(above[x + 1] - h, below[x] - h), off = Math.abs(h - Math.round(h));
      if (slope < 0.004) continue;
      const i = (y * n + x) * 4, strong = Math.round(h) % 5 ? 0.42 : 0.8;
      picture.data[i] = r; picture.data[i + 1] = g; picture.data[i + 2] = b;
      picture.data[i + 3] = 255 * strong * Math.max(0, Math.min(1, 1.15 - off / slope));
    }
    above = below;
  }
  p.putImageData(picture, 0, 0);
  return sheet;
}

export function drawRadar(g: Game): void {
  lines ??= heightLines();
  // Driving shows more by itself.
  if (g.s.inRover !== driving) { driving = g.s.inRover; range = driving ? Math.max(range, 1) : 0; }
  const p = me(g), s = g.s, scale = INNER / reach();
  c.clearRect(0, 0, 440, 440);
  c.save();
  c.translate(MID, MID);
  c.fillStyle = R.back;
  c.beginPath(); c.arc(0, 0, OUTER, 0, 7); c.fill();

  // The ring turns with the camera.
  c.save();
  c.rotate(look.yaw);
  c.strokeStyle = c.fillStyle = R.tick;
  for (let i = 0; i < 72; i++) {
    const a = i * PI / 36, long = i % 6 ? i % 2 ? 5 : 9 : 14;
    c.globalAlpha = i % 6 ? 0.35 : 0.8;
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(sin(a) * OUTER, -cos(a) * OUTER); c.lineTo(sin(a) * (OUTER - long), -cos(a) * (OUTER - long)); c.stroke();
  }
  c.globalAlpha = 1;
  c.restore();
  c.strokeStyle = R.ring; c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, OUTER - 1, 0, 7); c.stroke();

  c.save();
  c.beginPath(); c.arc(0, 0, INNER, 0, 7); c.stroke(); c.clip();
  c.rotate(look.yaw);
  c.save();
  c.scale(scale / DOTS, scale / DOTS);
  c.drawImage(lines, -(p.x + SIZE / 2) * DOTS, -(p.z + SIZE / 2) * DOTS);
  c.restore();
  for (const r of [INNER / 3, INNER * 2 / 3]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  const dot = (o: { x: number; z: number }, size: number, colour: string, square = false) => {
    const x = (o.x - p.x) * scale, y = (o.z - p.z) * scale;
    if (hypot(x, y) > INNER + 12) return;
    c.fillStyle = colour;
    if (square) c.fillRect(x - size, y - size, size * 2, size * 2); else { c.beginPath(); c.arc(x, y, size, 0, 7); c.fill(); }
  };
  const small = range === 2 ? 0.75 : 1;
  if (g.pulse && g.pulse.t < 1.6) { // the scan spreading out
    const { t, x, z, reach } = g.pulse, k = t / 1.6;
    c.globalAlpha = 1 - k * k; c.lineWidth = 5; c.strokeStyle = LOOK.accent;
    c.beginPath(); c.arc((x - p.x) * scale, (z - p.z) * scale, reach * k * scale, 0, 7); c.stroke();
    c.globalAlpha = 1; c.lineWidth = 2; c.strokeStyle = R.ring;
  }
  for (const n of g.deposits) if (hasOre(n) && g.found.has(n.id)) dot(n, 5 * small, LOOK.mineral[n.kind]);
  for (const o of seamsKnown(g)) if (isFree(g, o)) { // underground: a ring around a dot
    dot(o, 3 * small, LOOK.mineral[o.kind]);
    c.strokeStyle = LOOK.mineral[o.kind]; c.lineWidth = 3;
    c.beginPath(); c.arc((o.x - p.x) * scale, (o.z - p.z) * scale, 9 * small, 0, 7); c.stroke();
  }
  c.strokeStyle = R.ring; c.lineWidth = 2;
  for (const b of s.buildings) dot(b, Math.max(4, BLD[b.kind].radius * scale * 0.6), R.building, true);
  dot({ x: 0, z: 0 }, Math.max(5, 5 * scale), R.home, true);
  for (const r of s.inRover ? others(s) : rovers(s)) dot(r, 7 * small, LOOK.accent, true);
  c.restore();

  // Letters stay upright on the ring.
  c.fillStyle = R.tick;
  c.font = '600 22px "Geist Mono", monospace';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  ['N', 'E', 'S', 'W'].forEach((letter, i) => {
    const a = look.yaw + i * PI / 2, far = (INNER + OUTER) / 2 - 3;
    c.fillStyle = letter === 'N' ? LOOK.accent : R.tick;
    c.fillText(letter, sin(a) * far, -cos(a) * far);
  });

  const goal = g.cutscene ? null : currentStep(s).where(g);
  if (goal) {
    const x0 = (goal.x - p.x) * scale, y0 = (goal.z - p.z) * scale, x = x0 * cos(look.yaw) - y0 * sin(look.yaw), y = x0 * sin(look.yaw) + y0 * cos(look.yaw), l = hypot(x, y) || 1;
    c.strokeStyle = c.fillStyle = LOOK.accent;
    if (l > INNER - 6) { // too far for the map: an arrow on its edge
      c.save(); c.rotate(Math.atan2(x, -y));
      c.beginPath(); c.moveTo(0, -INNER + 2); c.lineTo(11, -INNER + 22); c.lineTo(-11, -INNER + 22); c.fill();
      c.restore();
    } else { c.lineWidth = 4; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 14, y); c.lineTo(x, y + 14); c.lineTo(x - 14, y); c.closePath(); c.stroke(); }
  }
  c.rotate(look.yaw - (s.inRover ? s.rover!.heading : s.heading) + PI);
  c.fillStyle = R.home;
  c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.fill();
  c.restore();
}
