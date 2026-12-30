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

const SOUNDS: Record<SoundName | 'radio', () => void> = {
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
