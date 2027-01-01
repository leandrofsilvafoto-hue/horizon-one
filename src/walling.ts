// Drawing fences by hand, like roads: the camera hangs over the base, one finger draws a stretch, and lifting it marks it out.
// With keys or a controller the cross in the middle does what the finger does.
import { me, type Game } from './game.ts';
import { onScreen } from './hud.ts';
import { distance, type Point } from './maths.ts';
import { el, show } from './page.ts';
import { aimWall, makeGate, pressAction, takeDownWall, undoWall, wallFrom } from './simulation.ts';
import type { Wall } from './state.ts';
import { groundUnder, hangOver, lookOver, slideOver } from './view.ts';
import { nearestWall, wallLength, wallMiddle, wallName, stepCost } from './walls.ts';
import { costText } from './sheets.ts';

type Tool = 'fence' | 'gate' | 'remove';
let tool: Tool = 'fence', finger: Point | null = null, byKeys = false, picked: Wall | null = null;
/** The piece under the finger that would be taken away or turned into a gate. */
export const pickedWall = (): { wall: Wall; bad: boolean } | null => picked && { wall: picked, bad: tool === 'remove' };
const say = (g: Game, text: string) => { if (text) g.events.push({ type: 'toast', text }, { type: 'sound', name: 'refuse' }); };
const use = (g: Game, p: Point) => say(g, tool === 'gate' ? makeGate(g, p) : takeDownWall(g, p));

export function drawWall(g: Game, stage: 'start' | 'move' | 'end' | 'cancel', x: number, y: number): void {
  const v = g.walling, p = stage === 'cancel' ? null : groundUnder(x, y);
  if (!v) return;
  byKeys = false;
  if (tool !== 'fence') {
    picked = p && stage !== 'end' ? nearestWall(g.s, p, 3.5) : null;
    if (stage === 'end' && p) use(g, p);
    return;
  }
  if (stage === 'start' && p) wallFrom(g, p);
  finger = p ?? finger;
  if (stage === 'cancel') { v.pieces = []; v.problem = ''; v.from = finger = null; return; }
  if (v.from && finger && distance(finger, v.from) > 2) aimWall(g, finger); else { v.pieces = []; v.problem = ''; }
  if (stage !== 'end') return;
  if (v.pieces.length) {
    const end = v.pieces.at(-1)!.b, good = !v.problem, o = onScreen(end, 0);
    pressAction(g);
    // Bring the new end towards the middle when it is near the edge or the buttons, so there is room to draw on.
    if (good && (Math.abs(o.x) > 0.6 || o.y > 0.55 || o.y < -0.3)) hangOver(end);
  }
  v.pieces = []; v.problem = '';
  finger = null;
}

/** The large button, or E: start or mark out at the cross. */
export function pressWall(g: Game): void {
  const p = groundUnder(innerWidth / 2, innerHeight / 2), v = g.walling;
  if (!p || !v) return;
  byKeys = true;
  if (tool !== 'fence') return use(g, p);
  if (!v.from) return wallFrom(g, p);
  aimWall(g, p);
  pressAction(g);
}

/** Every frame. way: where the keys or the controller's stick point, across and down the screen. */
export function moveWalling(g: Game | null, way: { x: number; y: number }, d: number): void {
  const v = g?.walling ?? null, was = !el('wallTools').classList.contains('hide');
  if (!!v !== was) { show(el('wallTools'), !!v); el('hud').classList.toggle('laying', !!v); finger = picked = null; byKeys = false; choose('fence'); if (!v) { show(el('cross'), false); lookOver(null); } }
  if (!g || !v) return;
  lookOver(me(g));
  if (way.x || way.y) { byKeys = true; slideOver(-way.x * d * 420, -way.y * d * 420); }
  show(el('cross'), byKeys);
  if (byKeys) { const p = groundUnder(innerWidth / 2, innerHeight / 2); if (tool !== 'fence') picked = p && nearestWall(g.s, p, 3.5); else if (p) aimWall(g, p); }
  el<HTMLButtonElement>('undoWall').disabled = !v.laid.length;
}

type Note = { at: Point; up: number; name: string; text: string; bad: boolean };
/** What to say beside the stretch: how long it is, what it takes, and what is wrong with it. */
export function wallNote(g: Game): Note | null {
  const v = g.walling, hand = byKeys ? 'Tap the button' : 'Lift';
  if (picked) return { at: wallMiddle(picked), up: 3, name: wallName(picked), text: tool === 'gate' ? picked.gate ? 'This is a gate already' : `${hand} to put a gate here` : `${hand} to remove it. Its materials go back to the ship`, bad: tool === 'remove' || !!picked.gate };
  if (!v?.pieces.length) return null;
  const long = v.pieces.reduce((n, p) => n + wallLength(p), 0), gates = v.pieces.filter(p => p.gate).length, cost: Record<string, number> = {};
  for (const p of v.pieces) for (const [k, n] of Object.entries(stepCost({ id: 0, built: 0, ...p }, 1))) cost[k] = (cost[k] ?? 0) + n;
  return { at: v.pieces.at(-1)!.b, up: 1, name: `${Math.round(long)} m${gates ? gates > 1 ? `, ${gates} gates` : ', 1 gate' : ''}`, text: v.problem || `Takes ${costText(cost)}`, bad: !!v.problem };
}

function choose(t: Tool): void { tool = t; picked = null; for (const b of el('wallTools').querySelectorAll<HTMLElement>('[data-wall]')) b.setAttribute('aria-pressed', String(b.dataset.wall === t)); }
/** next goes from fence to gate to remove, for a key or controller button. */
export const nextWallTool = () => choose(({ fence: 'gate', gate: 'remove', remove: 'fence' } as const)[tool]);
export function setUpWalling(game: () => Game | null, finish: () => void): void {
  el('wallTools').onclick = e => {
    const b = (e.target as HTMLElement).closest('button'), g = game();
    if (!b || !g?.walling) return;
    if (b.dataset.wall) choose(b.dataset.wall as Tool);
    else if (b.id === 'undoWall') say(g, undoWall(g));
    else finish();
  };
}
