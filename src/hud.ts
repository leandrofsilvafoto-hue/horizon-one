// The overlay in play: stores, goal, bars, radar, marker, buttons, radio and toasts.
import * as T from 'three';
import { BLD, MINERALS, RES } from './data.ts';
import { bag, bagSize, hasOre, me, powerSize, total, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, distance } from './maths.ts';
import { el, show } from './page.ts';
import { groundAt } from './planet.ts';
import { play } from './sound.ts';
import { STEPS } from './story.ts';
import { camera, look } from './view.ts';

const { hypot, round } = Math;
el('stores').innerHTML = MINERALS.map(k => `<div style="--mineral:${LOOK.mineral[k]}">0<span>${RES[k].name}</span></div>`).join('');
el('bars').innerHTML = ['Oxygen', 'Power', 'Cargo', 'Rover'].map(n => `<div class="bar"><i></i><span data-is="${n}">${n}</span><span></span></div>`).join('');

let radioLeft = 0, toastLeft = 0, wait = 0;
export function radio(text: string): void {
  el('radio').children[1].textContent = text;
  show(el('radio'), true);
  radioLeft = 11;
  play('radio');
}
export function toast(text: string, time = 2.6): void {
  el('toast').textContent = text;
  show(el('toast'), true);
  toastLeft = time;
}
export function resetHud(): void { radioLeft = toastLeft = wait = 0; show(el('radio'), false); show(el('toast'), false); el('fade').style.opacity = '0'; }

const write = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
function bar(i: number, amount: number, text: string, low: boolean): void {
  const b = el('bars').children[i];
  (b.children[0] as HTMLElement).style.transform = `scaleX(${clamp(amount, 0, 1)})`;
  write(b.children[2], text);
  b.classList.toggle('low', low);
}
function label(id: string, text: string): void { show(el(id), !!text); if (text) { write(el(id), text); el(id).dataset.is = text; } }

const spot = new T.Vector3();
export function showHud(g: Game, d: number): void {
  if (radioLeft > 0 && (radioLeft -= d) <= 0) show(el('radio'), false);
  if (toastLeft > 0 && (toastLeft -= d) <= 0) show(el('toast'), false);
  el('fade').style.opacity = g.cutscene?.kind === 'blackout' ? '1' : '0';

  const step = STEPS[g.s.step], goal = g.cutscene ? null : step.where(g), marker = el('marker');
  marker.style.visibility = goal ? '' : 'hidden';
  if (goal) {
    spot.set(goal.x, groundAt(goal.x, goal.z) + 4, goal.z).project(camera);
    const behind = spot.z > 1, x = clamp(behind ? -spot.x : spot.x, -0.86, 0.86), y = clamp(behind ? -1 : spot.y, -0.45, 0.55);
    marker.style.transform = `translate(${(x + 1) / 2 * innerWidth}px, ${(1 - y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  }

  if ((wait -= d) > 0) return; // the rest only needs a few updates a second
  wait = 0.12;
  const s = g.s, p = me(g), load = total(bag(g)), progress = step.progress(g);
  MINERALS.forEach((k, i) => { el('stores').children[i].firstChild!.nodeValue = String(s.stores[k]); });
  write(el('goal').children[0], step.title);
  write(el('goal').children[1], step.text + (progress ? ' ' + progress : ''));
  if (goal) write(marker.children[1], round(distance(goal, p)) + ' m');
  bar(0, s.oxygen, round(s.oxygen * 100) + '%', s.oxygen < 0.3);
  bar(1, s.power / powerSize(g), (g.net >= 0 ? '+' : '') + g.net.toFixed(1), s.power < 8);
  bar(2, load / bagSize(g), `${load}/${bagSize(g)}`, load >= bagSize(g));
  show(el('bars').children[3], !!s.rover);
  if (s.rover) bar(3, s.rover.charge, round(s.rover.charge * 100) + '%', s.rover.charge < 0.2);

  if (g.cutscene) for (const id of ['action', 'second', 'third']) label(id, '');
  else if (g.placing) { label('action', 'Place'); label('second', 'Cancel'); label('third', 'Rotate'); }
  else {
    label('action', g.use ? (g.use.kind === 'zero' ? 'Listen' : 'Open') : g.target ? 'Mine' : '');
    label('second', s.inRover ? 'Exit' : g.canBoard ? 'Drive' : '');
    label('third', s.inRover ? '' : 'Build');
  }
  radar(g);
}
/** Refresh everything on the next frame. */
export const refreshHud = () => { wait = 0; };

const c = el<HTMLCanvasElement>('radar').getContext('2d')!;
function radar(g: Game): void {
  const p = me(g), s = g.s, scale = 140 / (s.inRover ? 150 : 75), R = LOOK.radar;
  c.clearRect(0, 0, 312, 312);
  c.save();
  c.translate(156, 156);
  c.fillStyle = R.back;
  c.beginPath(); c.arc(0, 0, 154, 0, 7); c.fill(); c.clip();
  c.strokeStyle = R.ring;
  c.lineWidth = 2;
  for (const r of [50, 100, 150]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  c.save();
  c.rotate(look.yaw);
  const dot = (o: { x: number; z: number }, size: number, colour: string, square = false) => {
    const x = (o.x - p.x) * scale, y = (o.z - p.z) * scale;
    if (hypot(x, y) > 160) return;
    c.fillStyle = colour;
    if (square) c.fillRect(x - size, y - size, size * 2, size * 2); else { c.beginPath(); c.arc(x, y, size, 0, 7); c.fill(); }
  };
  for (const n of g.deposits) if (hasOre(n)) dot(n, 5, LOOK.mineral[n.kind]);
  for (const b of s.buildings) dot(b, BLD[b.kind].radius > 7 ? 9 : 7, R.building, true);
  dot({ x: 0, z: 0 }, 10, R.home, true);
  if (s.rover && !s.inRover) dot(s.rover, 8, LOOK.accent[s.corp], true);
  const goal = STEPS[s.step].where(g);
  if (goal) {
    let x = (goal.x - p.x) * scale, y = (goal.z - p.z) * scale;
    const l = hypot(x, y);
    if (l > 140) { x *= 140 / l; y *= 140 / l; }
    c.strokeStyle = R.home;
    c.lineWidth = 4;
    c.beginPath(); c.arc(x, y, 12, 0, 7); c.stroke();
  }
  c.restore();
  c.rotate(look.yaw - (s.inRover ? s.rover!.heading : s.heading) + Math.PI);
  c.fillStyle = R.home;
  c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.fill();
  c.restore();
}
