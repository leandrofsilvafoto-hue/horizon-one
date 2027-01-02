// The round map: real height lines, what is around you, and a compass ring.
import { nestCleared, nests } from './aliens.ts';
import { BLD } from './data.ts';
import { others, rovers, hasOre, me, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { el } from './page.ts';
import { HALF, ROUND, near } from './maths.ts';
import { groundAt } from './planet.ts';
import { mineAt, mines, tunnelsOf, type Mine } from './mines.ts';
import { mineFound } from './finding.ts';
import { aimNow, goalOf } from './missions.ts';
import { PLACES, isSeen } from './places.ts';
import { cacheOf, isEmpty, isOpened, isSpotted } from './salvage.ts';
import { SITES } from './sites.ts';
import { isFree, seamsKnown } from './underground.ts';
import { fields } from './vents.ts';
import { look } from './view.ts';

const { hypot, PI, sin, cos } = Math;
const R = LOOK.radar, c = el<HTMLCanvasElement>('radar').getContext('2d')!, MID = 220, INNER = 178, OUTER = 212;
const RANGES = [75, 150, 300, 1200]; // the last one shows the whole planet
let range = 0, driving = false;
/** How far the map reaches, in metres. */
export const reach = () => RANGES[range];
el('dial').onclick = () => { range = (range + 1) % RANGES.length; };

/** Which way the camera looks, in degrees from north. */
export const bearing = () => ((Math.round(-look.yaw * 180 / PI) % 360) + 360) % 360;
export const wayName = (degrees: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];

/** Height lines, drawn from the real ground in sheets, each when it is first looked at. dots: per metre. step: metres between lines. wide: metres along a sheet. */
type Lines = { dots: number; step: number; wide: number; sheets: Map<number, { sheet: HTMLCanvasElement; done: number }> };
const CLOSE: Lines = { dots: 1.5, step: 1.6, wide: 240, sheets: new Map() }, WHOLE: Lines = { dots: 0.25, step: 4, wide: ROUND, sheets: new Map() };
const [red, green, blue] = [1, 3, 5].map(i => parseInt(R.contour.slice(i, i + 2), 16));
let rows = 0; // how many rows of dots may still be worked out in this picture
function sheetAt(l: Lines, u: number, v: number): HTMLCanvasElement {
  const many = ROUND / l.wide, i = ((u % many) + many) % many, j = ((v % many) + many) % many, k = j * many + i, n = l.wide * l.dots;
  let s = l.sheets.get(k);
  if (!s) { const sheet = document.createElement('canvas'); sheet.width = sheet.height = n; l.sheets.set(k, s = { sheet, done: 0 }); }
  if (s.done === n || rows <= 0) return s.sheet;
  const many2 = Math.min(rows, n - s.done), picture = new ImageData(n, many2), row = (y: number) => Float32Array.from({ length: n + 1 }, (_, x) => groundAt(x / l.dots - HALF + i * l.wide, y / l.dots - HALF + j * l.wide) / l.step);
  let above = row(s.done);
  for (let y = 0; y < many2; y++) {
    const below = row(s.done + y + 1);
    for (let x = 0; x < n; x++) {
      const h = above[x], slope = hypot(above[x + 1] - h, below[x] - h), off = Math.abs(h - Math.round(h));
      const q = (y * n + x) * 4;
      if (l === WHOLE) { // too small for lines: high ground is lighter, and slopes that look north-west catch the light
        const lit = h * 0.035 + 0.24 + (above[x + 1] - h + below[x] - h) * 0.35;
        picture.data[q] = red; picture.data[q + 1] = green; picture.data[q + 2] = blue; picture.data[q + 3] = 255 * Math.max(0, Math.min(0.75, lit));
        continue;
      }
      if (slope < 0.004) continue;
      const strong = Math.round(h) % 5 ? 0.42 : 0.8;
      picture.data[q] = red; picture.data[q + 1] = green; picture.data[q + 2] = blue;
      picture.data[q + 3] = 255 * strong * Math.max(0, Math.min(1, 1.15 - off / slope));
    }
    above = below;
  }
  s.sheet.getContext('2d')!.putImageData(picture, 0, s.done);
  s.done += many2;
  rows -= many2;
  return s.sheet;
}
/** Every sheet that shows, around where you are. */
function drawLines(p: { x: number; z: number }, scale: number): void {
  const l = range === 3 ? WHOLE : CLOSE, far = OUTER / scale, from = (v: number) => Math.floor((v - far + HALF) / l.wide), to = (v: number) => Math.floor((v + far + HALF) / l.wide);
  rows = 16; // more at once would hold up the picture each time new ground comes onto the map
  c.save();
  c.scale(scale / l.dots, scale / l.dots);
  for (let v = from(p.z); v <= to(p.z); v++) for (let u = from(p.x); u <= to(p.x); u++) c.drawImage(sheetAt(l, u, v), (u * l.wide - HALF - p.x) * l.dots, (v * l.wide - HALF - p.z) * l.dots);
  c.restore();
}

/** The mouth of a mine: a small arch that stays upright. */
function arch(m: Mine, p: { x: number; z: number }, scale: number, size: number): void {
  const at = near(p, m), x = (at.x - p.x) * scale, y = (at.z - p.z) * scale;
  if (hypot(x, y) > INNER + 12) return;
  c.save(); c.translate(x, y); c.rotate(-look.yaw);
  c.fillStyle = '#0b1014'; c.strokeStyle = R.building; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-size, size); c.lineTo(-size, 0); c.arc(0, 0, size, PI, 0); c.lineTo(size, size); c.closePath(); c.fill(); c.stroke();
  c.restore();
}
/** Down in a mine the map shows the tunnels. */
function drawTunnels(m: Mine, p: { x: number; z: number }, scale: number): void {
  const { rooms, stretches } = tunnelsOf(m);
  // Twice: once a little wider for the outline, then the open floor over it.
  c.lineCap = 'round';
  for (const [wider, colour] of [[0.9, R.contour], [0, '#1b242c']] as const) {
    c.strokeStyle = c.fillStyle = colour;
    for (const s of stretches) { c.lineWidth = (s.ar + s.br + wider * 2) * scale; c.beginPath(); c.moveTo((s.ax - p.x) * scale, (s.az - p.z) * scale); c.lineTo((s.bx - p.x) * scale, (s.bz - p.z) * scale); c.stroke(); }
    for (const r of rooms) { c.beginPath(); c.arc((r.x - p.x) * scale, (r.z - p.z) * scale, (r.r + wider) * scale, 0, 7); c.fill(); }
  }
  c.lineCap = 'butt'; c.lineWidth = 2; c.strokeStyle = R.ring;
}

export function drawRadar(g: Game): void {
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
  const below = mineAt(p);
  if (below) drawTunnels(below, p, scale);
  else drawLines(p, scale);
  for (const r of [INNER / 3, INNER * 2 / 3]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  const dot = (at: { x: number; z: number }, size: number, colour: string, square = false) => {
    const o = near(p, at);
    const x = (o.x - p.x) * scale, y = (o.z - p.z) * scale;
    if (hypot(x, y) > INNER + 12) return;
    c.fillStyle = colour;
    if (square) c.fillRect(x - size, y - size, size * 2, size * 2); else { c.beginPath(); c.arc(x, y, size, 0, 7); c.fill(); }
  };
  const small = [1, 1, 0.75, 0.6][range];
  if (g.pulse && g.pulse.t < 1.6) { // the scan spreading out
    const { t, reach } = g.pulse, { x, z } = near(p, g.pulse), k = t / 1.6;
    c.globalAlpha = 1 - k * k; c.lineWidth = 5; c.strokeStyle = LOOK.accent;
    c.beginPath(); c.arc((x - p.x) * scale, (z - p.z) * scale, reach * k * scale, 0, 7); c.stroke();
    c.globalAlpha = 1; c.lineWidth = 2; c.strokeStyle = R.ring;
  }
  for (const n of g.deposits) if (hasOre(n) && g.found.has(n.id)) dot(n, 5 * small, LOOK.mineral[n.kind]);
  for (const f of fields) if (g.found.has(f.vents[0].id)) { // a broken ring around each field
    c.strokeStyle = LOOK.mineral[f.kind === 'ice' ? 'ice' : 'organics']; c.lineWidth = 3;
    c.setLineDash([7, 6]);
    const at = near(p, f);
    c.beginPath(); c.arc((at.x - p.x) * scale, (at.z - p.z) * scale, Math.max(8, f.radius * scale), 0, 7); c.stroke();
    c.setLineDash([]);
  }
  for (const o of seamsKnown(g)) if (isFree(g, o)) { // underground: a ring around a dot
    dot(o, 3 * small, LOOK.mineral[o.kind]);
    c.strokeStyle = LOOK.mineral[o.kind]; c.lineWidth = 3;
    const at = near(p, o);
    c.beginPath(); c.arc((at.x - p.x) * scale, (at.z - p.z) * scale, 9 * small, 0, 7); c.stroke();
  }
  for (const w of s.walls ?? []) {
    const a = near(p, w.a), b = near(p, w.b);
    c.strokeStyle = w.gate ? LOOK.accent : R.building; c.lineWidth = w.built < 1 ? 2 : 2 + 1.5 * (w.level ?? 1); c.globalAlpha = w.built < 1 ? 0.55 : 1;
    c.beginPath(); c.moveTo((a.x - p.x) * scale, (a.z - p.z) * scale); c.lineTo((b.x - p.x) * scale, (b.z - p.z) * scale); c.stroke();
  }
  c.globalAlpha = 1;
  c.strokeStyle = R.ring; c.lineWidth = 2;
  for (const b of s.buildings) dot(b, Math.max(4, BLD[b.kind].radius * scale * 0.6), R.building, true);
  for (const m of mines) if (mineFound(g, m.id)) arch(m, p, scale, 9 * small);
  dot({ x: 0, z: 0 }, Math.max(5, 5 * scale), R.home, true);
  for (const o of PLACES) if (isSeen(g, o.id)) { const at = near(p, o), x = (at.x - p.x) * scale, y = (at.z - p.z) * scale, n = 8 * small; c.strokeStyle = LOOK.relic.mark; c.lineWidth = 3; c.beginPath(); c.moveTo(x - n, y); c.lineTo(x, y - n * 1.3); c.lineTo(x + n, y); c.lineTo(x, y + n * 1.3); c.closePath(); c.stroke(); }
  // What HELIX left behind: a crate, filled in while there is still something in it.
  for (const id of [...SITES.map(o => o.id), 'drop' as const]) if (isSpotted(g, id)) {
    const o = cacheOf(g, id), at = o && near(p, o), n = 7 * small, full = !isOpened(g, id) || !isEmpty(g, id);
    if (!at || (id === 'drop' && !full)) continue;
    const x = (at.x - p.x) * scale, y = (at.z - p.z) * scale;
    c.globalAlpha = full ? 1 : 0.5; c.strokeStyle = c.fillStyle = LOOK.armour.mark; c.lineWidth = 3; c.strokeRect(x - n, y - n, n * 2, n * 2);
    if (full) c.fillRect(x - n * 0.45, y - n * 0.45, n * 0.9, n * 0.9);
  }
  c.globalAlpha = 1;
  for (const o of s.people ?? []) dot(o, 4 * small, R.home);
  for (const o of s.wild?.loot ?? []) dot(o, 6 * small, LOOK.wild.glow);
  for (const a of g.wild.all) dot(a, (a.armour ? 15 : a.what === 'breaker' ? 8 : 5) * small, LOOK.wild.dot);
  for (const n of nests) if (g.wild.nests.has(n.id) || s.wild?.cleared[n.id] !== undefined) { // a nest you know: a ring with a cross through it once it is empty, and a second ring around a hive
    const at = near(p, n), x = (at.x - p.x) * scale, y = (at.z - p.z) * scale, r = { burrow: 10, little: 7, hive: 11, pod: 6 }[n.kind] * small;
    c.strokeStyle = LOOK.wild.dot; c.lineWidth = 4; c.globalAlpha = nestCleared(g, n.id) ? 0.45 : 1;
    if (n.kind === 'hive') { c.beginPath(); c.arc(x, y, r * 1.7, 0, 7); c.stroke(); }
    c.beginPath(); c.arc(x, y, r, 0, 7); if (nestCleared(g, n.id)) { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); } c.stroke();
    c.globalAlpha = 1; c.lineWidth = 2;
  }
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

  const next = g.cutscene ? null : goalOf(g), goal = next && near(p, next);
  if (goal) {
    const x0 = (goal.x - p.x) * scale, y0 = (goal.z - p.z) * scale, x = x0 * cos(look.yaw) - y0 * sin(look.yaw), y = x0 * sin(look.yaw) + y0 * cos(look.yaw), l = hypot(x, y) || 1;
    c.strokeStyle = c.fillStyle = LOOK.accent;
    const wide = aimNow(g).around;
    if (wide && !below) { // somewhere in here
      c.save(); c.globalAlpha = 0.16; c.beginPath(); c.arc(0, 0, INNER, 0, 7); c.clip(); c.beginPath(); c.arc(x, y, wide * scale, 0, 7); c.fill();
      c.globalAlpha = 0.9; c.lineWidth = 3; c.setLineDash([9, 7]); c.stroke(); c.restore();
    }
    if (l > INNER - 6) { // too far for the map: an arrow on its edge
      c.save(); c.rotate(Math.atan2(x, -y));
      c.beginPath(); c.moveTo(0, -INNER + 2); c.lineTo(11, -INNER + 22); c.lineTo(-11, -INNER + 22); c.fill();
      c.restore();
    } else if (!wide) { c.lineWidth = 4; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 14, y); c.lineTo(x, y + 14); c.lineTo(x - 14, y); c.closePath(); c.stroke(); }
  }
  c.rotate(look.yaw - (s.inRover ? s.rover!.heading : s.heading) + PI);
  c.fillStyle = R.home;
  c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.fill();
  c.restore();
}
