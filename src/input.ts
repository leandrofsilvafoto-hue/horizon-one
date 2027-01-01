// Touch, mouse, keyboard and game controller, turned into the same few actions.
import { clamp } from './maths.ts';
import { el, show } from './page.ts';
import { look, slideOver, turnCamera, zoomCamera } from './view.ts';

export type Controls = {
  playing: () => boolean; // in a game with no sheet open
  action: () => void; // the large button
  second: () => void; // drive, exit, cancel
  third: () => void; // build, rotate
  menu: () => void; // open or close the menu
  scan: () => void; // look for deposits
  arms: () => void; // take a weapon out, or change to the other
  gear: () => void; // open the commander menu
  missions: () => void;
  drawing: () => boolean; // one finger draws on the ground, two move the picture
  draw: (stage: 'start' | 'move' | 'end' | 'cancel', x: number, y: number) => void;
};

const { hypot, sin, cos, min } = Math;
const view = el<HTMLCanvasElement>('view'), stick = el('stick'), knob = stick.firstElementChild as HTMLElement, button = el('action');
const keys = new Set<string>();
const thumb = { id: -1, x: 0, y: 0, moveX: 0, moveY: 0, far: false };
/** Pixels from where the thumb came down: full pace, and running. */
const FULL = 50, RUN = 82;
const fingers = new Map<number, [number, number]>();
let pinch = 0;
let pen = -1; // the finger that is drawing
let held = false; // the large button, by touch or key
let padHeld = false;
const pad = { moveX: 0, moveY: 0, run: false, before: [] as boolean[] };

/** Let go of everything, for example when a sheet opens or the app goes to the background. */
export function letGo(): void {
  keys.clear();
  held = padHeld = pad.run = thumb.far = false;
  thumb.id = pen = -1;
  thumb.moveX = thumb.moveY = pinch = 0;
  fingers.clear();
  show(stick, false);
}
export const holdingAction = () => held || padHeld;

/** Run: the thumb pushed well past the ring, Shift, or the left stick of a controller pressed in. */
export const hurrying = (): boolean => thumb.far || pad.run || keys.has('ShiftLeft') || keys.has('ShiftRight');

/** Which way the thumb, keys or stick point on the screen. y: down. */
export function pointing(): { x: number; y: number } {
  const on = (...codes: string[]) => codes.some(c => keys.has(c)) ? 1 : 0;
  let x = thumb.moveX + pad.moveX + on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), y = thumb.moveY + pad.moveY + on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
  const l = hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  return { x, y };
}
/** Which way to go, as a direction in the world. */
export function direction(): { x: number; z: number } {
  const { x, y } = pointing();
  return { x: x * cos(look.yaw) + y * sin(look.yaw), z: -x * sin(look.yaw) + y * cos(look.yaw) };
}

export function listen(c: Controls): void {
  view.addEventListener('pointerdown', e => {
    if (!c.playing()) return;
    try { view.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    if (c.drawing()) {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 1) { pen = e.pointerId; c.draw('start', e.clientX, e.clientY); } else if (pen >= 0) { pen = -1; c.draw('cancel', 0, 0); } // a second finger means moving the picture
      return;
    }
    if (e.pointerType !== 'mouse' && thumb.id < 0 && e.clientX < innerWidth * 0.45) {
      Object.assign(thumb, { id: e.pointerId, x: e.clientX, y: e.clientY });
      knob.style.transform = '';
      show(stick, true);
      stick.style.left = e.clientX + 'px';
      stick.style.top = e.clientY + 'px';
    } else fingers.set(e.pointerId, [e.clientX, e.clientY]);
  });
  view.addEventListener('pointermove', e => {
    if (e.pointerId === thumb.id) {
      const x = e.clientX - thumb.x, y = e.clientY - thumb.y, l = hypot(x, y) || 1, k = min(1, l / FULL);
      thumb.far = l > (thumb.far ? RUN - 14 : RUN);
      stick.classList.toggle('hurry', thumb.far);
      thumb.moveX = x / l * k;
      thumb.moveY = y / l * k;
      knob.style.transform = `translate(${thumb.moveX * (thumb.far ? 64 : 42)}px, ${thumb.moveY * (thumb.far ? 64 : 42)}px)`;
      return;
    }
    const was = fingers.get(e.pointerId);
    if (!was) return;
    if (c.drawing()) {
      if (e.pointerId === pen) c.draw('move', e.clientX, e.clientY);
      else slideOver((e.clientX - was[0]) / fingers.size, (e.clientY - was[1]) / fingers.size);
    } else if (fingers.size === 1) turnCamera((e.clientX - was[0]) * 0.0055, (e.clientY - was[1]) * 0.004);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], apart = hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomCamera(pinch / apart);
      pinch = apart;
    }
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId === thumb.id) { thumb.id = -1; thumb.moveX = thumb.moveY = 0; thumb.far = false; stick.classList.remove('hurry'); show(stick, false); }
    if (e.pointerId === pen) { pen = -1; c.draw(e.type === 'pointerup' ? 'end' : 'cancel', e.clientX, e.clientY); }
    fingers.delete(e.pointerId);
    pinch = 0;
  };
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  view.addEventListener('wheel', e => { e.preventDefault(); zoomCamera(1 + clamp(e.deltaY, -400, 400) * 0.001); }, { passive: false });
  addEventListener('contextmenu', e => { if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault(); });
  document.addEventListener('gesturestart', e => e.preventDefault()); // Safari's own page zoom

  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    held = true;
    try { button.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    c.action();
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(t, () => { held = false; });
  // Buttons come and go under a finger. When one hides, its neighbour slides over, so a tap only counts for the button it began on.
  let began: Element | null = null;
  addEventListener('pointerdown', e => { began = (e.target as Element).closest('button'); }, true);
  for (const id of ['second', 'third', 'scan', 'arms'] as const) el(id).onclick = e => { if (!e.detail || began === el(id)) c[id](); };
  el('menu').onclick = c.menu;
  el('commander').onclick = c.gear;

  addEventListener('keydown', e => {
    if (e.target instanceof HTMLTextAreaElement) return;
    if (e.repeat) return;
    if (e.code === 'Escape') return c.menu();
    if (!c.playing()) return;
    keys.add(e.code);
    if (e.code === 'KeyE') { held = true; c.action(); }
    if (e.code === 'KeyF') c.second();
    if (e.code === 'KeyQ') c.scan();
    if (e.code === 'KeyX') c.arms();
    if (e.code === 'KeyC') c.gear();
    if (e.code === 'KeyM') c.missions();
    if (e.code === 'KeyB' || e.code === 'KeyR') c.third();
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyE') held = false; });
  addEventListener('blur', letGo);
}

/** Read the game controller. Call once a frame. */
export function readController(c: Controls, d: number): void {
  const p = navigator.getGamepads?.().find(Boolean);
  pad.moveX = pad.moveY = 0;
  if (!p) { padHeld = false; return; }
  const dead = (v = 0) => Math.abs(v) < 0.15 ? 0 : v, down = p.buttons.map(b => b.pressed), pressed = (i: number) => down[i] && !pad.before[i];
  if (c.playing()) {
    pad.moveX = dead(p.axes[0]);
    pad.moveY = dead(p.axes[1]);
    // Pressed once, it lasts until the stick is let go.
    if (pressed(10)) pad.run = true;
    if (hypot(pad.moveX, pad.moveY) < 0.5) pad.run = false;
    const x = dead(p.axes[2]), y = dead(p.axes[3]);
    if (x || y) turnCamera(x * d * 2.6, y * d * 1.6);
    const zoom = (p.buttons[6]?.value ?? 0) - (p.buttons[7]?.value ?? 0);
    if (zoom) zoomCamera(1 + zoom * d);
    padHeld = padHeld && down[0];
    if (pressed(0)) { padHeld = true; c.action(); }
    if (pressed(1) || pressed(2)) c.second();
    if (pressed(3)) c.third();
    if (pressed(12)) c.scan();
    if (pressed(5)) c.arms();
    if (pressed(8)) c.gear();
    if (pressed(9)) c.menu();
  } else {
    padHeld = false;
    if (pressed(12) || pressed(14)) moveFocus(-1);
    if (pressed(13) || pressed(15)) moveFocus(1);
    if (pressed(0)) (document.activeElement as HTMLElement | null)?.click();
    if (pressed(1) || pressed(9)) c.menu();
  }
  pad.before = down;
}

function moveFocus(by: number): void {
  const sheet = el('sheet'), tour = el('tour'), root = !tour.classList.contains('hide') ? tour : sheet.classList.contains('hide') ? el('title') : sheet;
  const all = [...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLButtonElement);
  all[i < 0 ? 0 : (i + by + all.length) % all.length]?.focus({ focusVisible: true } as FocusOptions);
}
