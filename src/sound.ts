// The sound desk: loads the recordings, plays them once or round and round, and mixes everything. What is heard when: heard.ts and filmsound.ts. The music: music.ts.
// The recordings are made ready by tools/sounds.py, and CREDITS.md says where they come from.
import index from './sounds/index.json';
import effectsFile from './sounds/effects.bin?url';
import orchestraFile from './sounds/orchestra.bin?url';
import type { SoundName } from './game.ts';
import { clamp } from './maths.ts';

const { min, random } = Math;

/* ---------- The recordings ---------- */

/** loop: seconds between which it can go round without a seam. */
export type Clip = { data: AudioBuffer; loop?: [number, number] };
const clips = new Map<string, Clip>();
export const clip = (name: string) => clips.get(name);

/** A small decoder of its own, so the recordings can be made ready before the first touch. */
function decoder(): BaseAudioContext { try { return new OfflineAudioContext(1, 1, 32000); } catch { return new OfflineAudioContext(1, 1, 44100); } }
let loading: Promise<void> | null = null;
/** Fetch and unpack everything: first the effects, then the orchestra. Safe to call again after a failure. */
export function loadSounds(): Promise<void> {
  return loading ??= (async () => {
    const reader = decoder();
    const packs = await Promise.all([effectsFile, orchestraFile].map(async file => {
      const answer = await fetch(file);
      if (!answer.ok) throw new Error('No sounds');
      return answer.arrayBuffer();
    }));
    // Unpacked together and not waited for: one after the other, each would wait for a picture to be drawn.
    [index.effects, index.orchestra].forEach((list, i) => {
      for (const [name, [at, size, from, to]] of Object.entries(list as Record<string, number[]>)) {
        void reader.decodeAudioData(packs[i].slice(at, at + size)).then(data => clips.set(name, { data, loop: to ? [from, to] : undefined }), () => {});
      }
    });
  })().catch(() => { loading = null; });
}

/* ---------- The desk ---------- */

/** Which slider a sound belongs to. Alerts push the others down while they sound: for alarms and storm warnings. */
export type Bus = 'world' | 'near' | 'music' | 'alert';
type Desk = { on: BaseAudioContext; bus: Record<Bus, GainNode>; echo: GainNode; musicEcho: GainNode; out: GainNode; duck: GainNode };
let desk: Desk | null = null;
/** Set only to record: the moment that is being worked out, in place of the real clock. */
let written: number | null = null;
export const clock = () => written ?? desk?.on.currentTime ?? 0;
export const music = () => desk && { on: desk.on, out: desk.bus.music, echo: desk.musicEcho };

/** The sound of a wide, stony place, made from fading noise. */
function echoes(on: BaseAudioContext): AudioBuffer {
  const long = Math.floor(on.sampleRate * 3.4), b = on.createBuffer(2, long, on.sampleRate);
  for (const side of [0, 1]) {
    const d = b.getChannelData(side);
    let soft = 0;
    for (let i = 0; i < long; i++) { const t = i / long; soft += ((random() * 2 - 1) - soft) * (0.75 - 0.62 * t); d[i] = soft * (1 - t) ** 3.2 * min(1, i / 900); }
  }
  return b;
}
function makeDesk(on: BaseAudioContext): Desk {
  const gain = (to: AudioNode, v = 1) => { const g = on.createGain(); g.gain.value = v; g.connect(to); return g; };
  const limit = on.createDynamicsCompressor();
  Object.assign(limit.threshold, { value: -9 }); Object.assign(limit.ratio, { value: 8 }); Object.assign(limit.knee, { value: 8 }); Object.assign(limit.attack, { value: 0.004 }); Object.assign(limit.release, { value: 0.22 });
  limit.connect(on.destination);
  const out = gain(limit, 0.9), duck = gain(out), room = on.createConvolver(), echo = on.createGain();
  room.buffer = echoes(on);
  echo.connect(room).connect(gain(duck, 1.1));
  return { on, out, duck, echo, musicEcho: gain(echo), bus: { world: gain(duck), near: gain(duck), music: gain(duck), alert: gain(out) } };
}

let sounds = true, tunes = true;
export function setSound(on: boolean, withMusic: boolean): void { sounds = on; tunes = withMusic; mix(); }
function mix(): void {
  if (!desk) return;
  for (const [name, on] of [['world', sounds], ['near', sounds], ['alert', sounds], ['music', tunes]] as const) desk.bus[name].gain.setTargetAtTime(on ? 1 : 0, clock(), 0.15);
  desk.musicEcho.gain.setTargetAtTime(tunes ? 1 : 0, clock(), 0.15);
}

/** Browsers only allow sound after a touch, so this is called from every press. */
export function wakeSound(): void {
  try {
    if (!desk) {
      // Play like a film or a song does, so the silent mode of an iPad does not mute the game.
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      desk = makeDesk(new AudioContext());
      mix();
    }
    const on = desk.on as AudioContext;
    if (on.state !== 'running' && !document.hidden) void on.resume().catch(() => {});
    void loadSounds();
  } catch { /* no sound here */ }
}
/** Silence while the game is in the background. */
export function restSound(): void { if (desk && desk.on instanceof AudioContext) void desk.on.suspend().catch(() => {}); }
export function carryOn(): void { if (desk && desk.on instanceof AudioContext) void desk.on.resume().catch(() => {}); }

/** For recording a film with its sound: everything goes to this place, at the times given to writeAt. */
export function recordTo(on: BaseAudioContext): void { desk = makeDesk(on); hums.clear(); written = 0; mix(); }
export const writeAt = (t: number) => { written = t; };

/* ---------- Playing something once ---------- */

/** gain: 1 is as recorded. rate: over 1 is faster and higher. pan: -1 left to 1 right. wet: how much echo. wait: seconds from now. cut: only what is deeper than this, in hertz. */
export type How = { gain?: number; rate?: number; pan?: number; wet?: number; wait?: number; cut?: number; bus?: Bus };
export function shot(name: string, { gain = 1, rate = 1, pan = 0, wet = 0.12, wait = 0, cut, bus = 'near' }: How = {}): void {
  const c = clips.get(name);
  if (!desk || !c || !sounds || gain < 0.004) return;
  const { on } = desk, from = on.createBufferSource(), level = on.createGain(), place = on.createStereoPanner();
  from.buffer = c.data;
  from.playbackRate.value = rate;
  level.gain.value = gain;
  place.pan.value = clamp(pan, -1, 1);
  let last: AudioNode = from;
  if (cut) { const f = on.createBiquadFilter(); f.frequency.value = cut; last = last.connect(f); }
  last.connect(level).connect(place).connect(desk.bus[bus]);
  if (wet > 0.01) { const w = on.createGain(); w.gain.value = wet; place.connect(w).connect(desk.echo); }
  from.start(clock() + wait);
}
/** One of several takes, never quite the same twice. */
export const anyOf = (names: string[], how: How = {}) => shot(names[Math.floor(random() * names.length)], { ...how, rate: (how.rate ?? 1) * (0.93 + random() * 0.14) });

/** A clean tone from the suit's own computer. */
function tone(from: number, to: number, time: number, gain: number, wait = 0, bus: Bus = 'near'): void {
  if (!desk || !sounds) return;
  const { on } = desk, o = on.createOscillator(), g = on.createGain(), w = on.createGain(), at = clock() + wait;
  o.type = 'sine';
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + time);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + time);
  w.gain.value = 0.9;
  o.connect(g).connect(desk.bus[bus]);
  g.connect(w).connect(desk.echo);
  o.start(at);
  o.stop(at + time + 0.05);
}

/** One turn of the sirens over the base: up, and slowly down again. gain: 0 to 1. cut: through walls only the deep part arrives. */
export const SIREN = 5.4; // seconds
export function siren(gain: number, cut: number): void {
  if (!desk || !sounds || gain < 0.01) return;
  const { on } = desk, at = clock(), level = on.createGain(), f = on.createBiquadFilter(), w = on.createGain();
  f.frequency.value = cut;
  level.gain.setValueAtTime(0.0001, at);
  level.gain.linearRampToValueAtTime(0.13 * gain, at + 0.9);
  level.gain.setValueAtTime(0.13 * gain, at + 3.4);
  level.gain.linearRampToValueAtTime(0.0001, at + SIREN + 0.3);
  w.gain.value = 1.1;
  f.connect(level).connect(desk.bus.alert);
  level.connect(w).connect(desk.echo);
  // Two horns, a fifth apart and a little out of tune, as on a harbour.
  for (const [deep, part] of [[1, 0.6], [1.497, 0.32]]) {
    const o = on.createOscillator(), own = on.createGain();
    o.type = 'sawtooth';
    own.gain.value = part;
    o.frequency.setValueAtTime(170 * deep, at);
    o.frequency.exponentialRampToValueAtTime(415 * deep, at + 1.9);
    o.frequency.setValueAtTime(415 * deep, at + 2.9);
    o.frequency.exponentialRampToValueAtTime(170 * deep, at + SIREN + 0.3);
    o.connect(own).connect(f);
    o.start(at);
    o.stop(at + SIREN + 0.35);
  }
}

/* ---------- Sounds that go on ---------- */

type Hum = { from: AudioBufferSourceNode; level: GainNode; tone: BiquadFilterNode; place: StereoPannerNode; asked: boolean; quiet: number; was: number[] };
const hums = new Map<string, Hum>();
/** Keep a loop going at this level. Call it every frame; the first frame without a call lets it fade away. */
export function hum(name: string, level: number, { rate = 1, pan = 0, cut = 16000, wet = 0, bus = 'world', key = name }: Omit<How, 'gain' | 'wait'> & { key?: string } = {}): void {
  const c = clips.get(name);
  if (!desk || !c?.loop || !sounds) return;
  let h = hums.get(key);
  if (!h) {
    if (level < 0.004) return;
    const { on } = desk, from = on.createBufferSource(), tone = on.createBiquadFilter(), gain = on.createGain(), place = on.createStereoPanner(), at = clock();
    from.buffer = c.data;
    from.loop = true;
    [from.loopStart, from.loopEnd] = c.loop;
    gain.gain.setValueAtTime(0, at);
    from.playbackRate.setValueAtTime(rate, at);
    tone.frequency.setValueAtTime(cut, at);
    place.pan.setValueAtTime(clamp(pan, -1, 1), at);
    from.connect(tone).connect(gain).connect(place).connect(desk.bus[bus]);
    if (wet) { const w = on.createGain(); w.gain.value = wet; place.connect(w).connect(desk.echo); }
    from.start(at, c.loop[0] + (written === null ? random() : 0.37) * (c.loop[1] - c.loop[0]));
    hums.set(key, h = { from, level: gain, tone, place, asked: true, quiet: 0, was: [0, rate, cut, pan] });
  }
  h.asked = true;
  steer(h, [level, clamp(rate, 0.1, 4), clamp(cut, 60, 16000), clamp(pan, -1, 1)]);
}
/** Only pass on what really changed, because this runs for every loop in every frame. */
function steer(h: Hum, to: number[], slow = 0.09): void {
  const at = clock();
  [h.level.gain, h.from.playbackRate, h.tone.frequency, h.place.pan].forEach((knob, i) => {
    if (Math.abs(to[i] - h.was[i]) <= [0.004, 0.006, 40, 0.02][i] && !(i === 0 && to[0] === 0 && h.was[0] !== 0)) return;
    h.was[i] = to[i];
    knob.setTargetAtTime(to[i], at, slow);
  });
}
/** Once a frame, after all calls to hum. */
export function settleHums(d: number): void {
  for (const [key, h] of hums) {
    if (!h.asked) steer(h, [0, h.was[1], h.was[2], h.was[3]], 0.25);
    h.quiet = h.was[0] < 0.004 ? h.quiet + d : 0;
    if (h.quiet > 2) { h.from.onended = () => h.place.disconnect(); h.from.stop(clock()); hums.delete(key); }
    h.asked = false;
  }
}
/** Push everything but alerts down for a while. */
export function duckFor(seconds: number, to = 0.35): void {
  if (!desk) return;
  const at = clock();
  desk.duck.gain.cancelScheduledValues(at);
  desk.duck.gain.setTargetAtTime(to, at, 0.08);
  desk.duck.gain.setTargetAtTime(1, at + seconds, 0.6);
}

/* ---------- What the rules and the menus ask for by name ---------- */

const SOUNDS: Record<SoundName | 'radio' | 'tap', () => void> = {
  scan: () => { tone(620, 540, 1.5, 0.16); tone(930, 810, 1.1, 0.05); tone(620, 540, 1.3, 0.05, 0.62); tone(620, 540, 1.1, 0.02, 1.24); shot('servo', { gain: 0.12, rate: 1.6 }); },
  mineHand: () => {}, // each mineral has its own, in heard.ts
  mineRover: () => {},
  unload: () => { shot('drop', { gain: 0.4 }); shot('clatter', { gain: 0.28, rate: 0.9, wait: 0.12 }); shot('thud', { gain: 0.25, rate: 1.3, wait: 0.3 }); },
  online: () => { shot('powerUp', { gain: 0.3, rate: 0.8, wet: 0.3 }); shot('clank', { gain: 0.35, wet: 0.25 }); tone(392, 392, 0.7, 0.05, 0.35); tone(587, 587, 1, 0.05, 0.5); },
  place: () => { shot('clank', { gain: 0.6, rate: 0.9, wet: 0.2 }); shot('ratchet', { gain: 0.3, wait: 0.18 }); },
  refuse: () => shot('refuse', { gain: 0.4, rate: 0.85 }),
  rotate: () => shot('tap', { gain: 0.6, rate: 1.1 }),
  craft: () => { shot('screw', { gain: 0.25 }); shot('hammer1', { gain: 0.3, wait: 0.5 }); shot('drop', { gain: 0.3, wait: 0.95 }); },
  enter: () => { shot('air', { gain: 0.28, rate: 0.8 }); shot('door', { gain: 0.45, wait: 0.12 }); },
  exit: () => { shot('door', { gain: 0.4, rate: 1.1 }); shot('air', { gain: 0.22, wait: 0.08 }); },
  rampDown: () => { shot('servo', { gain: 0.3, rate: 0.75 }); shot('air', { gain: 0.2 }); shot('clank', { gain: 0.35, rate: 0.7, wait: 1.35 }); },
  rampUp: () => { shot('servo', { gain: 0.24, rate: 0.85 }); shot('door', { gain: 0.3, wait: 1.3 }); },
  touchdown: () => { shot('thud', { gain: 0.9, rate: 0.7, wet: 0.35 }); shot('boom', { gain: 0.8, wet: 0.2 }); shot('clank', { gain: 0.35, rate: 0.6, wait: 0.12, wet: 0.3 }); },
  crash: () => { tone(120, 38, 0.32, 0.34, 0); tone(420, 90, 0.16, 0.14, 0.02); tone(1300, 500, 0.09, 0.07, 0.05); },
  alarm: () => { duckFor(2.4); for (const k of [0, 1, 2]) { tone(880, 660, 0.42, 0.2, k * 0.62, 'alert'); tone(440, 330, 0.42, 0.12, k * 0.62, 'alert'); } },
  // A solar storm: three hard calls, higher than any other alarm. A dust storm: two low ones.
  warning: () => { duckFor(4); for (const k of [0, 1, 2]) { tone(1180, 1180, 0.2, 0.17, k * 1.1, 'alert'); tone(830, 830, 0.5, 0.2, k * 1.1 + 0.24, 'alert'); tone(415, 415, 0.5, 0.1, k * 1.1 + 0.24, 'alert'); } },
  caution: () => { duckFor(2.6); for (const k of [0, 1]) { tone(440, 440, 0.6, 0.2, k * 0.9, 'alert'); tone(330, 330, 0.7, 0.14, k * 0.9 + 0.2, 'alert'); } },
  pip: () => { tone(1320, 1320, 0.12, 0.12, 0, 'alert'); },
  lever: () => { shot('clank', { gain: 0.7, rate: 0.7, wet: 0.3 }); shot('servo', { gain: 0.3, rate: 0.7, wait: 0.1 }); },
  allClear: () => { shot('clank', { gain: 0.35, rate: 0.9 }); tone(523, 523, 0.9, 0.12, 0.2, 'alert'); tone(784, 784, 1.3, 0.12, 0.65, 'alert'); },
  draw: () => shot('gunRack', { gain: 0.45 }),
  stow: () => { shot('drop', { gain: 0.22, rate: 1.1 }); shot('tap', { gain: 0.4, rate: 0.8, wait: 0.1 }); },
  reload: () => shot('gunReload', { gain: 0.7 }),
  shells: () => { shot('gunShells', { gain: 0.7 }); shot('gunPump', { gain: 0.4, wait: 1.75 }); },
  cell: () => { shot('gunReload', { gain: 0.55, rate: 0.75 }); shot('powerUp', { gain: 0.25, rate: 1.3, wait: 1.6 }); },
  empty: () => shot('tap', { gain: 0.7, rate: 0.8 }),
  radio: () => { shot('call', { gain: 0.3, rate: 1.05 }); },
  tap: () => shot('tap', { gain: 0.35, rate: 1.25 + random() * 0.1, wet: 0 }),
};
export const play = (name: SoundName | 'radio' | 'tap') => SOUNDS[name]();
