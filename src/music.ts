// The music. The orchestra is a handful of recorded notes, so the score is written here as notes, and it follows the film however long its shots are.
import { FILM } from './flight.ts';
import { clip, clock, music } from './sound.ts';

const { abs, floor, random, round } = Math;
type Player = 'cello' | 'violin' | 'bass' | 'horn' | 'tuba' | 'short' | 'piano' | 'drum' | 'heart' | 'timpani' | 'roll' | 'gong' | 'swell';
/** at and long in seconds. key: 60 is middle C. rise and fall: seconds to come in and to die away. */
export type Note = { at: number; who: Player; key: number; long: number; loud: number; rise: number; fall: number; pan: number };

/** The keys that were recorded. Drums have none and are always played as they are. */
const KEYS: Partial<Record<Player, number[]>> = { cello: [36, 43, 50, 57, 64], violin: [55, 62, 69, 76, 83], bass: [30, 36], horn: [43, 50, 57, 60], tuba: [34, 41], short: [48, 43, 50, 57], piano: [37, 45, 53, 61, 69, 77] };
const SEAT: Partial<Record<Player, number>> = { violin: -0.45, horn: -0.2, cello: 0.4, bass: 0.3, tuba: 0.2, short: 0.35, piano: -0.1 };

/** Notes that were started together can be faded out together. */
export type Part = { gain: GainNode; echo: GainNode };
export function newPart(wet = 0.42): Part | null {
  const m = music();
  if (!m) return null;
  const gain = m.on.createGain(), echo = m.on.createGain();
  gain.gain.setValueAtTime(1, clock());
  echo.gain.value = wet;
  gain.connect(m.out);
  gain.connect(echo).connect(m.echo);
  return { gain, echo };
}
export function fadePart(p: Part, seconds: number, to = 0): void { p.gain.gain.cancelScheduledValues(clock()); p.gain.gain.setTargetAtTime(to, clock(), seconds / 3); }

/** wait: seconds from now. */
export function sing(p: Part, n: Note, wait: number): void {
  const m = music(), own = KEYS[n.who], near = own?.reduce((a, b) => abs(b - n.key) < abs(a - n.key) ? b : a), c = clip(n.who + (near ?? ''));
  if (!m || !c) return;
  const from = m.on.createBufferSource(), level = m.on.createGain(), seat = m.on.createStereoPanner(), at = clock() + Math.max(0, wait);
  from.buffer = c.data;
  from.playbackRate.value = near ? 2 ** ((n.key - near) / 12) : 1;
  seat.pan.value = n.pan;
  if (c.loop) { from.loop = true; [from.loopStart, from.loopEnd] = c.loop; }
  level.gain.setValueAtTime(n.rise > 0.01 ? 0 : n.loud, at);
  if (n.rise > 0.01) level.gain.linearRampToValueAtTime(n.loud, at + n.rise);
  if (c.loop) {
    const end = at + Math.max(n.long, n.rise);
    level.gain.setValueAtTime(n.loud, end);
    level.gain.linearRampToValueAtTime(0, end + n.fall);
    from.start(at);
    from.stop(end + n.fall + 0.05);
  } else from.start(at);
  from.connect(level).connect(seat).connect(p.gain);
}

/* ---------- Writing ---------- */

const note = (who: Player, key: number, at: number, long: number, loud: number, rise = 0.35, fall = 0.9): Note => ({ who, key, at, long, loud, rise, fall, pan: SEAT[who] ?? 0 });
const hit = (who: Player, at: number, loud: number) => note(who, 0, at, 1, loud, 0);
/** A chord spread over the strings: low keys go to basses and cellos, high ones to violins. */
const strings = (keys: number[], at: number, long: number, loud: number, rise = 0.6, fall = 1.2) => keys.map(k => note(k < 40 ? 'bass' : k < 60 ? 'cello' : 'violin', k, at, long, loud * (k < 40 ? 1.5 : 1), rise, fall));
const brass = (keys: number[], at: number, long: number, loud: number, rise = 0.25) => keys.map(k => note(k < 45 ? 'tuba' : 'horn', k, at, long, loud, rise, 0.8));
/** The melody of Horizon One: up a fifth, a step back, and on to the octave. Each: key above the first, when it starts, both ending at 1. */
const THEME = [[0, 0], [7, 0.2], [5, 0.4], [7, 0.5], [12, 0.62]];
const theme = (who: Player, key: number, at: number, long: number, loud: number) => THEME.map(([up, when], i) => note(who, key + up, at + when * long, ((THEME[i + 1]?.[1] ?? 1) - when) * long, loud, 0.12, 0.5));
/** Short bows, over and over, fitted so that the next shot begins on the beat. */
function drive(keys: number[], from: number, to: number, beat: number, loud: number, louder = loud): Note[] {
  const n = round((to - from) / beat), step = (to - from) / n;
  return Array.from({ length: n }, (_, i) => note('short', keys[i % keys.length], from + i * step, 0.3, (loud + (louder - loud) * i / n) * (i % 4 ? 0.7 : 1), 0));
}
const beats = (who: Player, from: number, to: number, many: number, loud: number, louder = loud) => Array.from({ length: many }, (_, i) => hit(who, from + (to - from) * i / many, loud + (louder - loud) * i / many));

/** One entry per shot of the film, by the name of its mark in flight.ts. a: its first second, b: its last. A shot without an entry keeps the music of the one before. */
const SHOTS: Record<string, (a: number, b: number, at: (k: number) => number) => Note[]> = {
  // Earth, or whatever the film opens on: a proud, cold sunrise.
  start: (a, b, at) => [...strings([38, 50, 57], a + 0.3, b - a, 0.3, 3.5), ...strings([62, 69], at(0.3), b - at(0.3), 0.2, 2.5), ...strings([55, 59, 74], at(0.55), b - at(0.55), 0.17, 2), ...theme('horn', 50, at(0.3), (b - a) * 0.66, 0.4), hit('gong', a + 0.2, 0.16), hit('swell', b - 5.4, 0.16)],
  moon: (a, b, at) => [...strings([34, 46, 53, 62, 65], a, at(0.5) - a, 0.27), ...strings([36, 48, 55, 64, 67], at(0.5), b - at(0.5), 0.29), note('violin', 77, a, at(0.5) - a, 0.17), note('violin', 79, at(0.5), b - at(0.5), 0.19), ...brass([46, 53], a, at(0.5) - a, 0.2), ...brass([48, 55], at(0.5), b - at(0.5), 0.22), hit('drum', a, 0.3)],
  // Industry: the machine starts.
  mars: (a, b, at) => [hit('drum', a, 0.6), ...drive([50, 50, 53, 50, 57, 50, 53, 48], a, b, 0.25, 0.26, 0.4), ...strings([38, 50, 53, 57], a, at(0.5) - a, 0.24), ...strings([34, 46, 53, 58], at(0.5), b - at(0.5), 0.26), ...brass([38, 45], a, at(0.5) - a, 0.32), ...brass([34, 46], at(0.5), b - at(0.5), 0.34), ...beats('drum', a, b, 8, 0.26, 0.42), ...strings([65], at(0.25), at(0.5) - at(0.25), 0.16), ...strings([70, 74], at(0.5), b - at(0.5), 0.17)],
  // Unease: two notes that rub against each other, and room between them.
  belt: (a, b, at) => [hit('gong', a, 0.3), hit('drum', a, 0.35), ...strings([38, 39], a, b - a, 0.2, 1.5), note('violin', 74, at(0.12), at(0.8) - at(0.12), 0.12, 2, 2), note('violin', 75, at(0.3), at(0.85) - at(0.3), 0.1, 2.5, 1.5), ...[[0.1, 74], [0.34, 73], [0.52, 69], [0.76, 75]].map(([k, key]) => note('piano', key, at(k), 3, 0.5, 0)), ...beats('heart', at(0.2), b, 5, 0.4, 0.6), hit('swell', b - 5.3, 0.26)],
  // The peak of the story: everybody plays, then almost nobody.
  crossing: (a, b, at) => [hit('drum', a, 0.95), hit('gong', a, 0.5), hit('timpani', a, 0.6),
    ...strings([38, 50, 57, 62, 66, 69], a, at(0.24) - a, 0.36, 0.15), ...strings([34, 46, 58, 62, 65, 70], at(0.24), at(0.46) - at(0.24), 0.36), ...strings([41, 53, 57, 60, 65, 69], at(0.46), at(0.64) - at(0.46), 0.35), ...strings([36, 48, 55, 60, 64, 67], at(0.64), at(0.76) - at(0.64), 0.32, 0.4, 2.2),
    ...theme('horn', 50, a, (b - a) * 0.46, 0.62), ...theme('violin', 74, a, (b - a) * 0.46, 0.24), ...brass([38, 45], a, at(0.24) - a, 0.36), ...brass([34, 46], at(0.24), at(0.46) - at(0.24), 0.36), ...brass([41, 53], at(0.46), at(0.72) - at(0.46), 0.32),
    ...beats('drum', at(0.12), at(0.64), 5, 0.45, 0.3), note('violin', 81, at(0.72), b - at(0.72), 0.12, 1.2, 1.8), note('violin', 74, at(0.76), b - at(0.76), 0.11, 1.2, 1.8), note('piano', 69, at(0.82), 3, 0.5, 0), note('piano', 74, at(0.9), 3, 0.45, 0)],
  // Enormous and slow.
  patience: (a, b, at) => [...strings([31, 43, 50, 58, 62, 69], a, at(0.55) - a, 0.23, 1.4, 2), ...strings([34, 46, 53, 57, 62, 65], at(0.55), b - at(0.55), 0.24, 1.2, 2), ...[[0.06, 62], [0.2, 69], [0.33, 70], [0.55, 65], [0.68, 69], [0.82, 62]].map(([k, key]) => note('piano', key, at(k), 3, 0.55, 0)), note('horn', 50, at(0.3), at(0.9) - at(0.3), 0.18, 1.5), hit('gong', a, 0.12)],
  // One person: a single cello.
  hangar: (a, b, at) => [...strings([38, 45], a, b - a, 0.17, 1.2), note('violin', 65, a, b - a, 0.09, 2), ...[[0.04, 62, 0.2], [0.24, 65, 0.15], [0.39, 64, 0.1], [0.49, 62, 0.16], [0.65, 60, 0.12], [0.77, 57, 0.2]].map(([k, key, l]) => note('cello', key, at(k), l * (b - a), 0.46, 0.14, 0.5)), ...beats('heart', at(0.3), b, 6, 0.35, 0.7), hit('swell', b - 5.3, 0.22)],
  depart: (a, b, at) => [...strings([34, 46, 53, 58, 62], a, at(0.26) - a, 0.27, 0.3), ...strings([41, 48, 53, 57, 65], at(0.26), at(0.5) - at(0.26), 0.29), ...strings([36, 48, 55, 60, 67], at(0.5), at(0.74) - at(0.5), 0.32), ...strings([38, 50, 57, 62, 69, 74], at(0.74), b - at(0.74), 0.35), ...theme('horn', 53, a, (b - a) * 0.5, 0.42), ...theme('horn', 50, at(0.5), (b - a) * 0.5, 0.56), ...theme('violin', 74, at(0.5), (b - a) * 0.5, 0.22), hit('drum', a, 0.45), ...drive([50, 57, 53, 57], at(0.5), b, 0.25, 0.14, 0.3), ...beats('drum', at(0.5), b, 4, 0.3, 0.5)],
  // The ship comes over our shoulder about two and a half seconds in.
  leave: (a, b) => [note('cello', 38, a, 2.2, 0.35, 1.4, 0.4), hit('drum', a + 2.35, 0.85), hit('timpani', a + 2.35, 0.45), ...drive([50, 50, 57, 50, 53, 50, 57, 55], a + 2.35, b, 0.25, 0.4, 0.2), ...strings([38, 50, 53, 57, 65], a + 2.35, (b - a - 2.35) / 2, 0.29, 0.12), ...strings([34, 46, 53, 58, 62, 70], a + 2.35 + (b - a - 2.35) / 2, (b - a - 2.35) / 2, 0.27), ...brass([38, 50, 57], a + 2.35, 2.4, 0.45, 0.08), ...theme('horn', 50, a + 2.8, b - a - 3, 0.36)],
  // A new world, turning below.
  alongside: (a, b, at) => [...strings([41, 48, 57, 64, 69], a, at(0.5) - a, 0.24, 1, 1.6), ...strings([43, 50, 59, 62, 69], at(0.5), b - at(0.5), 0.24, 1, 1.4), note('violin', 76, a, at(0.5) - a, 0.15, 1.4), note('violin', 78, at(0.5), b - at(0.5), 0.14, 1.2), ...[65, 72, 76, 69, 72, 77, 67, 74, 78, 71, 74, 79].map((key, i) => note('piano', key, at(0.03 + i * 0.075), 3, 0.42, 0)), hit('swell', b - 5.3, 0.2)],
  // Falling. It climbs by half steps and goes faster until the picture turns white.
  entry: (a, b, at) => [hit('drum', a, 0.7), hit('gong', a, 0.25), ...[0, 1, 3, 4].flatMap((up, i) => { const s = at(i / 4), e = at((i + 1) / 4), l = 0.24 + i * 0.05; return [...strings([38 + up, 50 + up, 57 + up, 62 + up, 69 + up], s, e - s, l, 0.15), ...brass([38 + up, 45 + up, 50 + up], s, e - s, l + 0.06, 0.1), ...drive([50 + up, 50 + up, 57 + up, 50 + up, 51 + up, 50 + up, 57 + up, 58 + up], s, e, 0.17, 0.26 + i * 0.06, 0.34 + i * 0.07), ...beats('drum', s, e, 2 + i, 0.4 + i * 0.1)]; }), note('roll', 0, at(0.35), b - at(0.35), 0.34, (b - a) * 0.6, 0.25), hit('swell', b - 5.35, 0.7)],
  // White, then silence with one line in it, and a heart that beats faster as the ground comes up.
  sky: (a, b, at) => [hit('drum', a, 0.95), hit('gong', a, 0.45), note('violin', 74, a + 0.4, at(0.5) - a, 0.17, 1.5, 2), note('violin', 81, a + 1, at(0.45) - a, 0.1, 1.5, 2), note('bass', 38, a + 0.4, at(0.4) - a, 0.3, 1), ...[...Array(9)].map((_, i) => hit('heart', at(0.34 + 0.62 * (1 - (1 - i / 9) ** 1.35)), 0.5 + i * 0.05)), ...strings([38, 50, 53], at(0.42), at(0.7) - at(0.42), 0.2, 1.5), ...strings([34, 46, 58, 62], at(0.68), at(0.86) - at(0.68), 0.25), ...strings([36, 48, 55, 64], at(0.85), b - at(0.85), 0.29, 0.4, 0.5), note('roll', 0, at(0.72), b - at(0.72), 0.26, 2.4, 0.3)],
  // Down. Home, for now.
  touchdown: (a, b) => [hit('drum', a, 0.8), hit('timpani', a, 0.35), ...strings([38, 50, 57, 62], a + 0.9, b - a + 1.5, 0.23, 1.6, 4), ...strings([66, 69], a + 1.8, b - a + 0.8, 0.13, 1.5, 4), ...theme('piano', 62, a + 2.6, 4.4, 0.8), note('horn', 50, a + 3, b - a, 0.17, 1.5, 3)],
};

/** How strongly each shot is played, so the great moments have something to rise above. */
const WEIGHT: Record<string, number> = { start: 0.62, moon: 0.8, mars: 0.85, belt: 0.6, crossing: 1.1, patience: 0.72, hangar: 0.7, depart: 0.9, alongside: 0.72, entry: 0.85, sky: 0.85 };
/** The whole score of the opening, in order. */
export function filmScore(): Note[] {
  const marks = [['start', 0], ...Object.entries(FILM)] as [string, number][], known = marks.filter(([name]) => name in SHOTS || name === 'end');
  return known.slice(0, -1).flatMap(([name, a], i) => { const b = known[i + 1][1]; return SHOTS[name](a, b, k => a + (b - a) * k).map(n => ({ ...n, loud: n.loud * (WEIGHT[name] ?? 1) })); }).sort((p, q) => p.at - q.at);
}
/** The crew comes down: the end of the film again, over a shorter fall. */
export const crewScore = (down: number, end: number): Note[] => [...SHOTS.depart(0.2, down, k => 0.2 + (down - 0.2) * k).map(n => ({ ...n, loud: n.loud * 0.7 })), ...SHOTS.touchdown(down, end, k => k)].sort((p, q) => p.at - q.at);

const AHEAD = 0.3; // seconds. Notes are handed over early, so a slow frame does not make them stumble
let part: Part | null = null, score: Note[] = [], next = 0, playing = '';
/** Keep a score in step with a scene that is t seconds in. Call every frame. held: the scene is paused. */
export function playScore(name: string, write: () => Note[], t: number, held: boolean): void {
  if (playing !== name) {
    stopScore(0.5);
    part = newPart();
    if (!part) return;
    playing = name; score = write(); next = 0;
    while (next < score.length && score[next].at < t - 0.5) next++;
  }
  if (!part) return;
  if (held !== wasHeld) { fadePart(part, 0.5, held ? 0 : 1); wasHeld = held; }
  while (next < score.length && score[next].at < t + AHEAD) { const n = score[next++]; sing(part, n, n.at - t); }
}
let wasHeld = false;
export function stopScore(seconds: number): void {
  if (part) fadePart(part, seconds);
  part = null; playing = ''; wasHeld = false;
}
export const scorePlaying = () => playing !== '';

/* ---------- While you play ---------- */
// Slow chords that never come round the same way twice, now and then a few notes on the piano, and long stretches with only the wind.

export type Mood = 'title' | 'day' | 'night' | 'below';
const CHORDS: Record<Mood, number[][]> = {
  title: [[38, 50, 57, 62, 66], [34, 46, 53, 62, 65], [41, 53, 57, 60, 65], [36, 48, 55, 60, 64]],
  day: [[38, 50, 57, 64], [43, 50, 59, 62], [41, 48, 57, 64], [45, 52, 60, 64], [36, 48, 55, 62]],
  night: [[38, 45, 53, 57], [34, 46, 53, 60], [31, 43, 50, 58], [36, 43, 51, 58], [38, 50, 53, 64]],
  below: [[38, 39, 45], [36, 43, 44], [34, 41, 52], [38, 44, 50]],
};
const PIANO: Record<Mood, number[]> = { title: [62, 69, 67, 69, 74], day: [62, 64, 69, 71, 74, 76], night: [62, 65, 69, 70, 72], below: [61, 62, 68] };
let drift: Part | null = null, due = 0, phrase = 0, was: Mood = 'title';
/** Call every frame. null: no music now. */
export function playMood(mood: Mood | null): void {
  if (!mood) { if (drift) { fadePart(drift, 2.5); drift = null; } return; }
  if (!clip('piano69')) return; // still loading
  const now = clock();
  if (!drift) { drift = newPart(0.7); due = now + (mood === 'title' ? 0.4 : 9); phrase = 0; was = mood; }
  if (!drift) return;
  if (mood !== was) { was = mood; due = Math.min(due, now + 5); }
  if (now < due - 0.5) return;
  const list = CHORDS[mood], loud = { title: 1, day: 0.62, night: 0.62, below: 0.55 }[mood], long = mood === 'title' ? 7.5 : 9 + random() * 5, wait = Math.max(0, due - now);
  const chord = mood === 'title' ? list[phrase % list.length] : list[floor(random() * list.length)];
  for (const n of strings(chord, 0, long - 1, 0.17 * loud, 3, 4)) sing(drift, n, wait + random() * 0.8);
  if (mood === 'title' && phrase % 4 === 0) for (const n of theme('horn', 50, 1, long * 1.5, 0.24)) sing(drift, n, wait + n.at);
  else if (random() < (mood === 'below' ? 0.3 : 0.6)) {
    const keys = PIANO[mood], many = 2 + floor(random() * 3);
    let i = floor(random() * keys.length), at = 1.2 + random() * 2;
    for (let k = 0; k < many; k++) { sing(drift, note('piano', keys[i], 0, 3, (0.45 + random() * 0.2) * loud, 0), wait + at); at += 0.9 + floor(random() * 3) * 0.55; i = Math.max(0, Math.min(keys.length - 1, i + (random() < 0.5 ? 1 : -1) * (1 + floor(random() * 2)))); }
  }
  phrase++;
  due = Math.max(due, now) + long + (mood !== 'title' && phrase % 9 === 0 ? 45 + random() * 50 : 0);
}
