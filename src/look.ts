// Every colour, light and sky setting in the game lives here.
// To restyle the game, change this file (shapes are in models.ts, page layout in style.css).
import type { DepositKind } from './data.ts';

export const LOOK = {
  // Interface. These become the CSS variables --ground, --ink and so on.
  ui: {
    ground: '#b9d0b8',
    groundDark: '#a3bfa5',
    ink: '#1b1f1e',
    action: '#ff5630',
    actionText: '#1b0d08',
    pale: '#eef3e8',
    page: '#9fbaa3',
    barFill: '#4d6b5a',
    warnText: '#b02a0c',
    shade: '#101514',
  },

  // Your own machines, by corporation.
  accent: { kestrel: '#ff5630', vanta: '#f2b632', solace: '#3aa6b9' },
  crewShip: '#3aa6b9',

  mineral: { iron: '#ff5630', silica: '#f0d890', ice: '#7fd6e6', titan: '#9a8cff' } as Record<DepositKind, string>,

  model: {
    hull: '#eef0e6',
    dark: '#232827',
    frame: '#59635f',
    metal: '#8d9892',
    window: '#ffd58a',
    signal: '#ff5630',
    statusOk: '#a8ffb8',
    airGlow: '#a9f0ff',
    lamp: '#fff2c8',
    cutter: '#ffb199',
    visor: '#20302f',
    tyre: '#333a38',
    drill: '#ffd24a',
    panelA: '#2d5f73',
    panelB: '#366f86',
    wreck: '#6d7671',
    wreckDark: '#4a524e',
    ice: '#7fd6e6',
  },

  ground: { low: '#86a68f', mid: '#a5c0a6', high: '#c9d8c0', cliff: '#39433f' },
  rock: ['#46514c', '#39433f'],
  deposit: {
    iron: ['#2f3835', '#3c4743', '#ff5630', '#ff7a4d'],
    silica: ['#f7e9b8', '#f0d890', '#fff6d6', '#e8cc7a'],
    ice: ['#c9f1f7', '#7fd6e6', '#a9e8f2', '#e6fbff'],
    titan: ['#2a2c3a', '#34364a', '#9a8cff', '#b9afff'],
  },
  dust: '#d5e0cb',
  buildDust: '#eef3e8',
  flame: ['#ffd58a', '#ff5630'],

  // Sky colours are [top, horizon]. Fog takes the horizon colour.
  sky: { day: ['#7fb3ac', '#cfdcc6'], dusk: ['#5d6f78', '#ff9a73'], night: ['#0b1318', '#1f3236'] },
  fog: { near: 90, far: 430 },
  stars: '#ffffff',
  giant: { night: '#d9532f', day: '#f2a583', ring: '#ffd9c2', opacityNight: 1, opacityDay: 0.75, ringNight: 0.6, ringDay: 0.45 },

  light: {
    sunDay: '#fff1d8',
    sunDusk: '#ff8a5c',
    moon: '#8fb6c9',
    sunStrength: [0.55, 3.1], // night, day
    skyFill: '#f2fbf0',
    groundFill: '#6d8574',
    fillStrength: [0.75, 1.7], // night, day
    lamp: '#fff0cc',
    lampStrength: 16,
    shadowMap: 2048,
  },

  placing: { ok: '#eef3e8', bad: '#ff5630' },
  radar: { back: '#1b1f1eee', ring: '#b9d0b855', building: '#b9d0b8', home: '#ffffff' },
  thumb: { back: '#a3bfa5', ground: '#7a9482' },
};

/** Copy the interface colours into the page, so style.css never names a colour. */
export function applyPageColours(): void {
  for (const [name, colour] of Object.entries(LOOK.ui))
    document.documentElement.style.setProperty('--' + name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), colour);
}
