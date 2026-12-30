import type { SoundName } from './game.ts';

let audio: AudioContext | null = null;
let muted = false;
export const setMuted = (m: boolean) => { muted = m; };

/** Browsers only allow sound after a touch, so this is called from every press. */
export function wakeSound(): void {
  try { audio ??= new AudioContext(); if (audio.state !== 'running') void audio.resume(); } catch { /* no sound here */ }
}

function tone(from: number, time = 0.08, shape: OscillatorType = 'square', volume = 0.04, to = from): void {
  if (!audio || muted) return;
  const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
  o.type = shape;
  o.frequency.setValueAtTime(from, now);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + time);
  g.gain.setValueAtTime(volume, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + time);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(now + time);
}

let engine: { level: GainNode; tone: BiquadFilterNode } | null = null;
/** The roar of the engines. level 0 to 1, tone 0 (deep) to 1 (harsh). Call every frame while it should be heard. */
export function engineSound(level: number, tone: number): void {
  if (!audio || (!engine && !level)) return;
  if (!engine) {
    const long = audio.sampleRate * 3, noise = audio.createBuffer(1, long, audio.sampleRate), data = noise.getChannelData(0);
    for (let i = 0, v = 0; i < long; i++) data[i] = (v = (v + (Math.random() * 2 - 1) * 0.12) / 1.02) * 2;
    const from = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
    from.buffer = noise;
    from.loop = true;
    filter.type = 'lowpass';
    gain.gain.value = 0;
    from.connect(filter).connect(gain).connect(audio.destination);
    from.start();
    engine = { level: gain, tone: filter };
  }
  engine.level.gain.setTargetAtTime(muted ? 0 : level * 0.32, audio.currentTime, 0.12);
  engine.tone.frequency.setTargetAtTime(110 + tone * 900, audio.currentTime, 0.12);
}

const SOUNDS: Record<SoundName | 'radio', () => void> = {
  scan: () => { tone(520, 0.5, 'sine', 0.06, 1400); setTimeout(() => tone(1400, 0.6, 'sine', 0.03, 900), 420); },
  mineHand: () => tone(200 + Math.random() * 60, 0.07, 'square', 0.035),
  mineRover: () => tone(120, 0.07, 'square', 0.035),
  unload: () => tone(520, 0.12, 'triangle', 0.06, 780),
  online: () => tone(260, 0.4, 'triangle', 0.07, 780),
  place: () => tone(220, 0.3, 'sawtooth', 0.04, 440),
  refuse: () => tone(160, 0.15),
  rotate: () => tone(500, 0.04),
  craft: () => tone(330, 0.35, 'triangle', 0.06, 990),
  enter: () => tone(420, 0.12, 'sine'),
  exit: () => tone(300, 0.1, 'sine'),
  touchdown: () => tone(70, 0.6, 'sawtooth', 0.08, 30),
  radio: () => { tone(880, 0.07, 'sine', 0.05); setTimeout(() => tone(1180, 0.09, 'sine', 0.05), 90); },
};
export const play = (name: SoundName | 'radio') => SOUNDS[name]();
