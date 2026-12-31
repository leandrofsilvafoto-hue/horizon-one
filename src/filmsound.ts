// The sound of the opening film: engines, doors, dust. The music is in music.ts. Both follow the marks in flight.ts, so shots can change length freely.
import { FILM, WALK_FROM, descent } from './flight.ts';
import { smooth } from './maths.ts';
import { filmScore, playMood, playScore } from './music.ts';
import { anyOf, hum, shot, type How } from './sound.ts';

const { exp } = Math;
const M: Record<string, number> = FILM, D = FILM.touchdown, G = FILM.sky;
/** Somewhere between two moments: soft in and soft out. */
const during = (t: number, a: number, b: number, ease = 0.6) => smooth(a, a + ease, t) * smooth(b, b - ease, t);
const at = (t: number, when: number, wide: number) => exp(-(((t - when) / wide) ** 2));

/** Sounds that happen once: when, which, how. Marks the film does not have are left out. */
const ONCE: [when: number | undefined, name: string, how: How][] = [
  // The hangar: clamps let go and vapour bursts out as our lander lifts. The second does the same 1.7 seconds later, further away.
  [M.hangar + 0.05, 'servo', { gain: 0.3, rate: 0.7, wet: 0.6 }], [M.hangar + 0.4, 'clank', { gain: 0.6, rate: 0.7, wet: 0.8 }], [M.hangar + 0.5, 'gush0', { gain: 0.4, pan: -0.3, wet: 0.5 }], [M.hangar + 0.7, 'gush1', { gain: 0.35, pan: 0.3, wet: 0.5 }],
  [M.hangar + 2.1, 'clank', { gain: 0.25, rate: 0.65, wet: 0.9 }], [M.hangar + 2.2, 'gush1', { gain: 0.15, rate: 0.9, wet: 0.8 }],
  // Each nose breaks the force field.
  [M.hangar + 3.6, 'weld', { gain: 0.3, rate: 0.55, wet: 0.7 }], [M.hangar + 5.3, 'weld', { gain: 0.16, rate: 0.5, wet: 0.8 }],
  // Over our shoulder.
  [FILM.leave + 1.9, 'boom', { gain: 0.5, rate: 1.2 }],
  [FILM.entry + 1, 'boom', { gain: 0.5, rate: 0.7 }],
  // It breaks through, and the bang arrives after it.
  [G + 0.5, 'boom', { gain: 1, rate: 0.75, wet: 0.5 }], [G + 0.72, 'thud', { gain: 0.7, rate: 0.5, wet: 0.6 }],
  // Doors open and the legs swing down.
  [G + 4.3, 'servo', { gain: 0.5, rate: 0.75 }], [G + 4.5, 'gush1', { gain: 0.25 }], [G + 5.1, 'servo', { gain: 0.4, rate: 0.6, pan: 0.3 }], [G + 6.6, 'clank', { gain: 0.8, rate: 0.75, wet: 0.2 }], [G + 6.95, 'clank', { gain: 0.6, rate: 0.85, pan: 0.3, wet: 0.2 }],
  // Down (the thud itself comes from the rules): pressure is let out, the ramp comes down.
  [D + 0.6, 'gush0', { gain: 0.45, pan: -0.3, wet: 0.3 }], [D + 0.85, 'gush1', { gain: 0.35, pan: 0.35, wet: 0.3 }], [D + 0.8, 'servo', { gain: 0.4, rate: 0.65, wet: 0.2 }], [D + 2.35, 'thud', { gain: 0.45, rate: 0.9, wet: 0.25 }], [D + 1.6, 'clatter', { gain: 0.1, rate: 0.6, wet: 0.5 }],
];
const cues = ONCE.filter(([when]) => Number.isFinite(when)) as [number, string, How][];
const STEPS = [0, 1, 2, 3].map(i => 'step' + i);

let last = -1;
/** t: seconds into the film. Call every frame while it plays. held: a menu is open. */
export function filmSound(t: number, held: boolean): void {
  playMood(null);
  playScore('film', filmScore, t, held);
  if (held) return;
  if (t < last || t - last > 1) last = t - 0.02; // begun again, or skipped
  for (const [when, name, how] of cues) if (when > last && when <= t) shot(name, how);
  for (let s = D + WALK_FROM; s < FILM.end; s += 0.52) if (s > last && s <= t) anyOf(STEPS, { gain: 0.16, wet: 0.1 });
  last = t;

  const { leave, alongside, entry } = FILM;
  if (t < leave) {
    // Space is nearly silent: only what the hull carries.
    const burn = Number.isFinite(M.crossing) ? during(t, M.crossing, M.patience, 1.2) : 0, launch = smooth(M.hangar + 0.4, M.hangar + 2.4, t) * smooth(leave + 0.3, leave - 1.5, t);
    hum('hull', 0.22 * smooth(0, 2, t), { rate: 0.9, bus: 'near' });
    hum('deep', 0.2 * smooth(0, 3, t) + 0.5 * burn, { rate: 0.85 + 0.25 * burn, bus: 'near' });
    hum('rocket', 0.55 * burn + 0.3 * launch, { rate: 0.75, cut: 500 + 500 * launch, bus: 'near' });
    hum('jet', 0.22 * launch, { rate: 0.7, cut: 2500, wet: 0.3, bus: 'near' });
    if (t > M.hangar && t < M.depart) {
      // The force field hums, and shimmers while a ship is in it.
      const seen = during(t, M.hangar, M.depart, 0.4), touched = during(t, M.hangar + 3.5, M.hangar + 6.2, 0.5) + 0.5 * during(t, M.hangar + 5.2, M.depart, 0.5);
      hum('hum', (0.3 + 0.25 * touched) * seen, { rate: 1.25 + 0.1 * Math.sin(t * 2.6) * touched, wet: 0.4, bus: 'near' });
      hum('pulse', 0.16 * touched * seen, { rate: 0.5, cut: 2600, wet: 0.6, bus: 'near' });
    }
  } else if (t < entry) {
    // It passes close over the camera, then we ride alongside.
    const pass = at(t, leave + 2.4, 0.75), away = 0.3 * smooth(leave, leave + 1, t) * (t < alongside ? 1 : 0.75);
    hum('rocket', away + 0.75 * pass, { rate: 0.9 - 0.12 * smooth(leave + 2, leave + 3, t), cut: 900 + 9000 * pass, bus: 'near' });
    hum('roar', 0.06 + 0.75 * pass, { rate: 1.05 - 0.25 * smooth(leave + 1.9, leave + 2.9, t), pan: 0.5 * smooth(leave + 2, leave + 4, t) * smooth(alongside, alongside - 1, t), cut: 1200 + 9000 * pass, bus: 'near' });
    hum('deep', 0.25, { bus: 'near' });
  } else if (t < G) {
    // Air: first a whisper, then a wall.
    const k = (t - entry) / (G - entry), heat = smooth(0.08, 0.65, k), shudder = 0.9 + 0.1 * Math.sin(t * 27);
    hum('wind', 0.5 * smooth(0, 0.25, k), { rate: 1.2 + 0.8 * k, cut: 800 + 6000 * k, bus: 'near' });
    hum('roar', (0.08 + 0.75 * heat) * shudder, { rate: 0.7 + 0.45 * heat, cut: 900 + 8000 * heat, bus: 'near' });
    hum('furnace', 0.7 * heat, { rate: 0.8, bus: 'near' });
    hum('rocket', 0.25 + 0.6 * heat * shudder, { rate: 0.7 + 0.2 * heat, bus: 'near' });
  } else {
    const beside = during(t, G + 4.1, G + 7.6, 0.08), far = t < G + 4.1, { height, main, boosters } = descent(t - D), on = 1 - smooth(D, D + 1.1, t), close = smooth(200, 4, height);
    const level = far ? 0.45 * smooth(G + 0.3, G + 1.6, t) : beside > 0.5 ? 0.8 : 0.35 + 0.6 * close;
    hum('wind', far ? 0.32 : beside > 0.5 ? 0.45 : 0.2, { rate: beside > 0.5 ? 1.5 : 1, cut: 2500, bus: 'near' });
    hum('rocket', level * on, { rate: 0.8 + 0.2 * boosters, cut: far ? 700 : 6000, bus: 'near' });
    hum('roar', level * 0.6 * on, { rate: 0.75 + 0.3 * main, cut: far ? 900 : 3000 + 7000 * close, bus: 'near' });
    hum('jet', 0.45 * boosters * on * (far ? 0.3 : 1), { rate: 0.65, bus: 'near' });
    hum('gravel', 0.7 * smooth(26, 4, height) * (1 - smooth(D + 0.2, D + 3.5, t)), { rate: 1.1, cut: 5000, wet: 0.1, bus: 'near' }); // grit flying everywhere
  }
}
