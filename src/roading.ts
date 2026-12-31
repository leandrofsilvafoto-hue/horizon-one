// Laying roads by hand: the camera hangs over the base, one finger draws a piece, and lifting it lays it.
// With keys or a controller the cross in the middle does what the finger does.
import { me, type Game } from './game.ts';
import { onScreen } from './hud.ts';
import { distance, type Point } from './maths.ts';
import { el, show } from './page.ts';
import { roadAt, roadLength, snapRoad, type Road } from './roads.ts';
import { aimRoad, pressAction, takeUpRoad, undoRoad } from './simulation.ts';
import { groundUnder, hangOver, lookOver, slideOver } from './view.ts';

type Tool = 'curve' | 'straight' | 'remove';
let tool: Tool = 'curve', finger: Point | null = null, byKeys = false, doomed: Road | null = null;
/** The road under the finger that would be taken away. */
export const doomedRoad = () => doomed;
const say = (g: Game, text: string) => { if (text) g.events.push({ type: 'toast', text }, { type: 'sound', name: 'refuse' }); };

export function drawRoad(g: Game, stage: 'start' | 'move' | 'end' | 'cancel', x: number, y: number): void {
  const v = g.paving, p = stage === 'cancel' ? null : groundUnder(x, y);
  if (!v) return;
  byKeys = false;
  if (tool === 'remove') {
    doomed = p && stage !== 'end' ? roadAt(g, p) : null;
    if (stage === 'end' && p) say(g, takeUpRoad(g, p));
    return;
  }
  if (stage === 'start' && p) {
    // Begin at the road or ship under the finger. Anywhere else carries on from the last piece.
    if (!v.from || snapRoad(g, p, 8)) { v.from = null; aimRoad(g, p); if (v.near) pressAction(g); }
    if (!v.from) say(g, v.problem);
  }
  finger = p ?? finger;
  if (stage === 'cancel') { v.piece = null; v.problem = ''; finger = null; return; }
  if (v.from && finger && distance(finger, v.from.at) > 3) aimRoad(g, finger, tool === 'straight'); else if (v.from) { v.piece = null; v.problem = ''; }
  if (stage !== 'end') return;
  if (v.piece && !v.problem) {
    // Bring the new end towards the middle when it is near the edge or the buttons, so there is room to draw on.
    const end = v.piece.b, o = onScreen(end, 0);
    pressAction(g);
    if (Math.abs(o.x) > 0.6 || o.y > 0.55 || o.y < -0.3) hangOver(end);
  } else if (v.piece) pressAction(g);
  v.piece = null; v.problem = '';
  finger = null;
}

/** The large button, or E: start or lay at the cross. */
export function pressRoad(g: Game): void {
  const p = groundUnder(innerWidth / 2, innerHeight / 2), v = g.paving;
  if (!p || !v) return;
  byKeys = true;
  if (tool === 'remove') return say(g, takeUpRoad(g, p));
  aimRoad(g, p, tool === 'straight');
  pressAction(g);
}

/** Every frame. way: where the keys or the controller's stick point, across and down the screen. */
export function moveRoading(g: Game | null, way: { x: number; y: number }, d: number): void {
  const v = g?.paving ?? null, was = !el('roadTools').classList.contains('hide');
  if (v) lookOver(me(g!));
  if (!!v !== was) { if (!v) { lookOver(null); show(el('cross'), false); } show(el('roadTools'), !!v); el('hud').classList.toggle('laying', !!v); finger = doomed = null; byKeys = false; choose('curve'); }
  if (!g || !v) return;
  if (way.x || way.y) { byKeys = true; slideOver(-way.x * d * 420, -way.y * d * 420); }
  show(el('cross'), byKeys);
  if (byKeys) { const p = groundUnder(innerWidth / 2, innerHeight / 2); if (tool === 'remove') doomed = p && roadAt(g, p); else if (p) aimRoad(g, p, tool === 'straight'); }
  el<HTMLButtonElement>('undoRoad').disabled = !v.laid.length;
}

/** What to say beside the piece: how long it is, and what is wrong with it. */
export function roadNote(g: Game): { at: Point; up: number; name: string; text: string; bad: boolean } | null {
  const v = g.paving;
  if (doomed) return { at: doomed.b, up: 1, name: 'Road', text: byKeys ? 'Tap the button to remove it' : 'Lift to remove it', bad: true };
  if (!v?.piece) return null;
  return { at: v.piece.b, up: 1, name: `${Math.round(roadLength(v.piece))} m`, text: v.problem || (byKeys ? 'Clear to lay' : 'Lift to lay it'), bad: !!v.problem };
}

function choose(t: Tool): void { tool = t; doomed = null; for (const b of el('roadTools').querySelectorAll<HTMLElement>('[data-road]')) b.setAttribute('aria-pressed', String(b.dataset.road === t)); }
/** next goes from curve to straight to remove, for a key or controller button. */
export const nextTool = () => choose(({ curve: 'straight', straight: 'remove', remove: 'curve' } as const)[tool]);
export function setUpRoading(game: () => Game | null, finish: () => void): void {
  el('roadTools').onclick = e => {
    const b = (e.target as HTMLElement).closest('button'), g = game();
    if (!b || !g?.paving) return;
    if (b.dataset.road) choose(b.dataset.road as Tool);
    else if (b.id === 'undoRoad') say(g, undoRoad(g));
    else finish();
  };
}
