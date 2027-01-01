// Every colour, light and sky setting in the game lives here.
// To restyle the game, change this file (shapes are in models.ts, surface detail in surfaces.ts, page layout in style.css).
import type { DepositKind, ItemKind } from './data.ts';

export const LOOK = {
  // Interface. These become the CSS variables --panel, --text and so on.
  ui: {
    page: '#05070a',
    panel: '#0b0f13',
    raised: '#151b21',
    line: '#2f3a43',
    text: '#e8eef1',
    muted: '#9babb5',
    action: '#ff5630',
    actionText: '#140603',
    barFill: '#34566b',
    warnText: '#ff8a6b',
    shade: '#020305',
    dose: '#c6f04a',
  },

  // HELIX is white and graphite. This orange is only for small touches.
  accent: '#ff5a24',

  mineral: { iron: '#ff6a3d', silica: '#f0d890', ice: '#74dcf2', titan: '#a493ff', copper: '#4fd6a0', lithium: '#ff8fc0', uranium: '#c6f04a', iridium: '#dfe9ff', stone: '#b3a898', sand: '#dbb277', ironBar: '#aab6bf', glass: '#cfe6ee', cable: '#e0a06a', titanBar: '#9fa8d8', circuit: '#7dffc4', powerCell: '#ffd35c', water: '#5aa9ff', organics: '#9be36a', meals: '#ffcf9a', ammo: '#d9b26a' } as Record<ItemKind, string>,

  model: {
    hull: '#c2c7ca',
    dark: '#15181c',
    band: '#2b3036',
    frame: '#3a4148',
    metal: '#6d7880',
    window: '#ffc470',
    signal: '#ff4a22',
    statusOk: '#6dffa4',
    airGlow: '#7de9ff',
    lamp: '#fff0cf',
    cutter: '#ff8a5c',
    visor: '#2a2f36',
    suit: '#14171a',
    cloth: '#b9bec1',
    tyre: '#121518',
    drill: '#d7a23a',
    solarCell: '#10233f',
    wreck: '#6b7073',
    wreckDark: '#23282b',
    ice: '#5fc3dc',
    paint: '#eef3f5',
    glass: '#cfe8f2',
    grow: '#ffe9f4',
    hot: '#ff7a2c',
    screen: '#0f3a4c',
    leaf: ['#3f8f3a', '#5cab45', '#2f7a3c', '#86b84a'],
    fruit: '#ff5a24',
  },

  // The HELIX transporter. flame: [core, edge]
  ship: { worn: '#9aa3a9', gold: '#c98f2e', bronze: '#8a6a4a', pale: '#c3cace', grey: '#7d868d', black: '#0d0f12', letters: '#14181c', port: '#ff3b2f', starboard: '#46ff9a', flame: ['#eaf6ff', '#4f9dff'] },

  // The opening film.
  film: { ground: '#a9b0b6', air: '#6fa9e6', sun: 4.6, rim: '#8fbcff', workLight: 85, dust: '#8b939b', grit: '#a39a8c', asteroid: '#d8c6b0', mars: ['#a5674b', '#c98d6c'], fill: ['#6f93c0', '#20242a'], fire: ['#fff3df', '#ff9440', '#d8341a'], blaze: '#ffe3c4',
    earthAir: '#5b9dff', city: '#ffb765', moon: ['#8f9194', '#0b0c0e'], jupiter: ['#d9bd98', '#8a5f45', '#b5623c'], galaxy: ['#ffd9a6', '#8fb4ff', '#ff6f8e'],
    companies: [{ name: 'VANTA', main: '#33373c', second: '#c8962a' }, { name: 'KESTREL', main: '#8d3128', second: '#c3cace' }, { name: 'SOLACE', main: '#2f5f73', second: '#c3cace' }] },

  // What others left behind on Veyra. stone: the builders' black stone, and the light in its lines. mark: its sign on the map.
  relic: { stone: '#0c0e11', line: '#7fd8ff', mark: '#9fe3ff', mat: ['#17101a', '#341a2c'], stalk: '#6a6762', alive: '#3a1f3f', glow: '#59ffd0', tent: '#8d9296' },
  ground: { low: '#23282e', mid: '#434a52', high: '#6d757d', cliff: '#171b20' },
  road: { slab: '#262b30', seam: '#0d0f11', worn: '#343a40', line: '#dfe4e6', dash: '#ff6a35', lamp: '#ffd9a0' },
  // Mist that drifts low over the ground: colour by day, by night, and how thick.
  // near: how much of it is left right around what you look at, so the base stays easy to read. shade: how dark the slow shadows are that pass over the ground. lit: how far lamps glow into it.
  mist: { day: '#68747f', night: '#2c4053', thick: [1, 0.72], near: 0.2, shade: [0.15, 0.42], lit: 3 }, // thick, shade: night, day
  air: { dust: 0.2, day: 2.7, night: 2.4, crack: '#6b5f58' }, // dust on the wind and steam, brighter than the mist by this much
  crag: '#474c55', // bare rock: boulders, cliffs and pillars
  // Mineral outcrops: [ore, its paler or purer form]
  deposit: {
    iron: ['#5c392c', '#7d4a35'],
    silica: ['#a09888', '#cbc8c0'],
    ice: ['#93aebb', '#d6e2e6'],
    titan: ['#6a628f', '#a59be0'],
    copper: ['#426458', '#9a6242'],
    lithium: ['#a8718c', '#e0bccb'],
    uranium: ['#6f7a2a', '#c9e04e'],
    iridium: ['#8b95a6', '#e4ecf7'],
  } as Record<DepositKind, [string, string]>,
  // Thermal fields and frozen springs. The vapour is this much of the mist's colour, for red, green and blue.
  field: { burnt: '#2b2523', rust: '#4a3830', crust: '#7f7a68', ice: '#4a6675', frost: '#8ca3b0', deep: '#142a37', lava: '#ff5a14', hottest: '#ffc46a', rimHot: '#8a7a68', rimCold: '#b8c8d0', bank: '#4a4341', steam: [1.12, 1, 0.88], cold: [0.8, 1, 1.15], smoke: [1.5, 0.75, 0.42] },
  uraniumRock: '#1c1b1f',
  // What time, damage and storms leave on buildings and vehicles.
  wear: { rust: '#5d4030', bare: '#8b8f92', soot: '#0b0a0a', sand: '#8f8a81', smoke: '#1b1a1a', spark: '#ffb060' },
  // Down in the mines. day: what falls in through the mouth. dark: what the far end of a tunnel fades to. seam: how strongly veins show in the walls.
  mine: { lamp: '#ffab66', cold: '#8fc4ff', day: '#b9cfe6', dark: '#04070a', mist: '#1c2a33', mistThick: 0.5, fill: ['#3c4d5e', '#120f0d'], fillStrength: 0.85, torch: 150, seam: 1.5 },
  // on and off: the lights at both ends of a cable. shine: how far they glow.
  cable: { skin: '#0c0e10', on: '#2bff7a', off: '#ff2a1c', shine: 3.2 },
  dust: '#6d757d',
  flame: ['#ffd58a', '#ff5630'],

  // A dust storm: the colour of the air by day and night, how far you see in the thick of it (times the distance of the camera), and how thick the drifts are. A solar storm: the colours of the lights in the sky, and the light that falls on everything.
  storm: { dust: ['#8d6f52', '#1d1a1a'], sees: [0.55, 2.1], drifts: 2.4, sun: '#ffb27a', curtains: ['#2dffa0', '#ff2f6a'], burn: '#ffd0b0', glow: ['#39e6a0', '#e23a68'] },

  // Meteorites: the fire [hot, outside], the ring where one comes down, and the crater from its bottom to the soot around it. Metal rain: the drops, the sky by day and night, and the glow on everything.
  meteor: { fire: ['#ffe2b0', '#ff5a1c'], ring: '#ff4a1e', pit: '#0b0b0c', wall: '#17181a', rim: '#5c5f62', soot: '#0a0909', rubble: '#3b3d41' },
  metal: { drop: ['#fff0c8', '#ff6a1e'], sky: ['#3a2622', '#140b0c'], glow: '#ff7a3a' },

  // The air is thin, so the sky stays near black even at noon. Colours are [top, horizon]. Fog takes the horizon colour.
  sky: { day: ['#050b15', '#55636f'], dusk: ['#080c1a', '#705e5e'], night: ['#02040b', '#1a2f44'] },
  fogShade: 0.88, // distant ground is darker than the sky behind it, so ridges stand out
  fog: { near: 62, far: 330 },
  nebula: { cool: '#175488', warm: '#26486e', strengthNight: 1, strengthDay: 0.45 },
  giant: { light: '#b4c3cd', dark: '#24405e', storm: '#e6cfae', rim: '#8fd0f5', ring: '#b9bfc4' },

  light: {
    sunDay: '#ffeacd',
    sunDusk: '#ff8f5e',
    moon: '#7fa9d6',
    sunStrength: [1.3, 6.4], // night, day
    skyFill: '#8ba3c0',
    groundFill: '#2b2622',
    fillStrength: [0.62, 0.36], // night, day
    reflections: [0.35, 0.5], // night, day
    lamp: '#ffe2b8',
    lampStrength: 9,
    torch: '#e9f2ff',
    torchStrength: [170, 0], // night, day
    pool: '#ffb765',
    poolGlow: 0.17, // the warm haze around lit things at night
    lampOnGround: 15, // how strongly lamps light the ground they stand on
    flood: '#ffcf9c', // over doors
    search: '#dbe8ff', // searchlights
    verge: '#ffab68', // along the roads
    beam: '#a9a69c',
    shadowMap: 2048,
  },
  // The cover behind the main menu: night, with a star rising behind the giant.
  cover: { sky: ['#01040a', '#1b4f74'], star: '#cfe6ff', key: '#bfdcff', keyStrength: 5.5, fill: 0.9, gas: 1.15 },
  // The finished picture. contrast: how much darker the darks and brighter the brights get. glow: how much lights bleed into the dark. contact: how dark it gets where things meet. grain also hides banding in the dark sky.
  picture: { exposure: 1.25, contrast: 0.32, glow: 0.34, glowFrom: 1.1, vignette: 0.38, grain: 0.018, contact: 0.85 },

  // Weapons fire. round: tracers. plasma: [core, edge]. eye: the lamp of a practice drone.
  // The creatures: graphite shells, bone, and a glow like acid. light: what a burrow throws on the ground. hurt: the edge of the screen when one bites.
  wild: { shell: '#353c46', ridge: '#1d2127', flesh: '#5a302c', bone: '#aaa496', glow: '#a8ff2e', eye: '#dcff5a', sac: '#93b52c', rock: '#474d57', light: '#86d420', dot: '#ff4a2a',
    tiers: [{}, { shell: '#4d3327', ridge: '#35231e', bone: '#ad9b7c', glow: '#ffad38', eye: '#ffce6c', sac: '#da8b30' }, { shell: '#9b958e', ridge: '#3f2227', flesh: '#7c2730', bone: '#cec7bc', glow: '#ff3045', eye: '#ff6159', sac: '#c4273f' }] }, // what the second and third tier change
  shots: { round: '#ffd9a0', flash: '#ffb45e', plasma: ['#eafcff', '#3fb6ff'], eye: '#ff5a24', spark: '#ffc27a' },
  caches: { fall: '#ffb27a' }, // a care package burning its way down
  // Armour: pressed steel, white titanium, and the pearl and gold of the Meridian suit. mark: HELIX orange.
  armour: { steel: '#4d565f', plate: '#d3d7d9', pearl: '#dcd8cf', gold: '#c58f3c', edge: '#1c2126', mark: '#d2561f', glow: '#9fe0ff' },
  guns: { dark: '#2a2f36', band: '#3b434b', frame: '#56606a', rubber: '#1f2429', steel: '#8b959d', lens: '#5a78c8', laser: '#ff3a24' }, // bare steel, coated glass and the pointer

  commanderRing: '#ff7a45',
  placing: { ok: '#bfe9ff', bad: '#ff5630' },
  radar: { back: '#080c10b8', ring: '#e8eef126', contour: '#a9bccb', tick: '#e8eef1', building: '#c3ced5', home: '#ffffff', sweep: '#e8eef114' },
  // The dark room where the menus show the commander, buildings and vehicles.
  stage: { back: '#07090c', haze: '#3a4f61', floor: '#181c20', lines: '#b9ccd8', key: '#fff1de', keyStrength: 4.8, rim: '#bcd8f2', rimStrength: 7, fill: ['#8fa6bb', '#15181c'], fillStrength: 0.55 },
  thumb: { back: '#1a2128', ground: '#20262c' },
};

/** Copy the interface colours into the page, so style.css never names a colour. */
export function applyPageColours(): void {
  for (const [name, colour] of Object.entries(LOOK.ui))
    document.documentElement.style.setProperty('--' + name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), colour);
}
