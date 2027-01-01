// The shapes of the four weapons and of the practice drones. In a gun's own space the barrel points along +z, up is +y, and the right hand closes around 0, 0, 0.
import * as T from 'three';
import type { WeaponId } from './data.ts';
import { LOOK } from './look.ts';
import { around, ball, box, decal, hoop, housing, lit, meshes, model, part, pipe, tube, turned, type Decal, type Finish, type Model, type Part, type Spot } from './models.ts';
import { prism, strut } from './structures.ts';
import { gunMaterial } from './surfaces.ts';

const { PI, max, min, round, hypot } = Math, C = LOOK.model, A = LOOK.accent, G = LOOK.guns;
type Outline = [number, number][];
/* What things are made of: painted armour, bare steel, rubbery grips and clean brass. */
const SHELL: Finish = [0.12, 0.34, 0.55, 0], STEEL: Finish = [0.95, 0.27, 0.12, 0], BLACK: Finish = [0.5, 0.4, 0.3, 0], RUBBER: Finish = [0, 0.85, 0, 0], ACCENT: Finish = [0.15, 0.38, 0.2, 0], BRASS: Finish = [0.7, 0.32, 0, 0.12];
const FEEL: Record<string, Finish> = { [C.hull]: SHELL, [C.metal]: STEEL, [G.steel]: STEEL, [C.dark]: BLACK, [C.band]: BLACK, [C.frame]: BLACK, [C.tyre]: RUBBER, [A]: ACCENT, [C.drill]: BRASS };
/** Lighter than on buildings, or the small parts would drown in black. */
const TONE: Record<string, string> = { [C.dark]: G.dark, [C.band]: G.band, [C.frame]: G.frame, [C.tyre]: G.rubber };
export const feel = (p: Part): Part => p.finish?.[3] ? p : { ...p, colour: TONE[p.colour] ?? p.colour, finish: p.finish ?? FEEL[p.colour] };

/** A side view cut out of plate. Points are [forward, up]. */
export const plate = (points: Outline, wide: number, colour: string, x = 0, edge = 0.003): Part => prism(points, wide, edge, colour, x, 0, 0, 0, -PI / 2, 0);
/** The same plate on both sides, its inner face x from the middle. */
export const skin = (points: Outline, x: number, thick: number, colour: string, edge = 0.0018): Part[] => [-1, 1].map(s => plate(points, thick, colour, s * (x + thick / 2), edge));
const both = (make: (s: number) => Part[]): Part[] => [-1, 1].flatMap(make);
export const along = (r: number, from: number, to: number, y: number, colour: string, sides = 12, x = 0): Part => tube(r, r, to - from, sides, colour, x, y, (from + to) / 2, PI / 2);
/** Something round that lies along the barrel, from [radius, forward] points. */
export const spun = (points: Outline, y: number, colour: string, sides = 18, x = 0): Part => turned(points, sides, colour, x, y, 0, PI / 2);
export const ring = (r: number, thick: number, y: number, z: number, colour: string, x = 0): Part => part(new T.TorusGeometry(r, thick, 5, 18), [colour, x, y, z]);
/** Heads of screws on both sides, with a slot across. */
export const bolts = (x: number, ...at: Outline): Part[] => at.flatMap(([z, y], i) => both(s => [tube(0.0042, 0.0042, 0.003, 8, G.steel, s * x, y, z, 0, 0, PI / 2), box(0.0032, 0.0012, 0.006, C.dark, s * (x + 0.0004), y, z, i * 0.9 + 0.4)]));
/** Slots cut into both sides, leaning a little. */
export const slots = (n: number, from: number, step: number, y: number, x: number, long = 0.03, high = 0.012, lean = 0): Part[] => Array.from({ length: n }, (_, i) => both(s => [box(0.003, high, long, C.tyre, s * x, y, from + i * step, lean)])).flat();
/** Ribs that stand out, for fingers to hold. */
export const ribs = (n: number, from: number, step: number, y: number, x: number, high: number, colour: string, lean = 0): Part[] => Array.from({ length: n }, (_, i) => both(s => [box(0.003, high, step * 0.5, colour, s * x, y, from + i * step, lean)])).flat();
/** A mounting rail with its teeth. */
const rail = (from: number, to: number, y: number, wide = 0.021): Part[] => [box(wide * 0.66, 0.006, to - from, C.dark, 0, y, (from + to) / 2), ...Array.from({ length: round((to - from) / 0.012) }, (_, i) => box(wide, 0.005, 0.0066, C.band, 0, y + 0.0045, from + 0.005 + i * 0.012))];
/** The bore: an open end one can look into. */
const mouth = (r: number, hole: number, from: number, to: number, y: number, colour: string, sides = 18): Part => spun([[0, from], [r * 0.86, from], [r, from + 0.004], [r, to - 0.003], [r * 0.88, to], [hole, to], [hole * 0.9, to - 0.03], [0, to - 0.03]], y, colour, sides);

/** The grip: shaped for fingers, with ribbed rubber on both sides, a base plate, the trigger and its guard. */
export const grip = (guard = true): Part[] => [
  plate([[-0.042, 0.03], [0.032, 0.03], [0.03, 0.006], [0.022, -0.01], [0.025, -0.026], [0.015, -0.042], [0.018, -0.06], [0.006, -0.086], [-0.056, -0.078], [-0.047, -0.04], [-0.053, 0.004]], 0.03, C.dark, 0, 0.005),
  ...skin([[-0.036, 0.012], [0.016, 0.006], [0.012, -0.03], [-0.002, -0.072], [-0.046, -0.066], [-0.04, -0.03]], 0.0145, 0.0035, C.tyre), ...Array.from({ length: 8 }, (_, i) => both(s => [box(0.002, 0.0028, 0.04 - i * 0.0008, C.band, s * 0.0185, 0.001 - i * 0.0085, -0.012 - i * 0.0016, -0.16)])).flat(),
  plate([[-0.06, -0.078], [0.01, -0.087], [0.007, -0.098], [-0.062, -0.09]], 0.033, C.frame, 0, 0.002), box(0.034, 0.0032, 0.05, A, 0, -0.0835, -0.026, 0.128), ...bolts(0.0185, [-0.03, 0.018]),
  plate([[0.033, 0.024], [0.043, 0.024], [0.0465, 0.004], [0.042, -0.01], [0.036, -0.012], [0.039, 0.004]], 0.008, A, 0, 0.0014),
  ...guard ? [plate([[0.024, 0.03], [0.098, 0.03], [0.098, 0.018], [0.082, -0.017], [0.07, -0.024], [0.018, -0.022], [0.016, -0.015], [0.066, -0.0165], [0.076, -0.012], [0.088, 0.02], [0.024, 0.022]], 0.011, C.dark, 0, 0.0012)] : [],
];
export const label = (text: string, w: number, h: number, z: number, y: number, x: number, colour: string = C.dark): Decal[] => [-1, 1].map(s => decal(text, w, h, [s * (x + 0.0006), y, z], 0, s * PI / 2, colour));
/** A round of ammunition, standing across. */
const shell = (x: number, y: number, z: number): Part[] => [tube(0.0088, 0.0088, 0.036, 12, A, x, y + 0.006, z), tube(0.0094, 0.0094, 0.014, 12, C.drill, x, y - 0.018, z), tube(0.0104, 0.0104, 0.003, 12, C.drill, x, y - 0.026, z), tube(0.006, 0.0086, 0.004, 12, C.dark, x, y + 0.026, z)];

type Gun = { parts: () => Part[]; decals: () => Decal[]; muzzle: Spot; fore: Spot };
/** muzzle: where the shot leaves. fore: where the left hand holds it. */
export const GUNS: Record<WeaponId, Gun> = {
  pistol: {
    muzzle: [0, 0.066, 0.215], fore: [0.02, -0.03, 0.005],
    parts: () => [
      ...grip(),
      // The frame, with a rail underneath, a catch, a lever and a button.
      plate([[-0.062, 0.028], [-0.074, 0.046], [0.156, 0.046], [0.156, 0.026], [0.104, 0.022], [0.03, 0.022]], 0.028, C.dark), ...skin([[-0.05, 0.03], [0.02, 0.03], [0.034, 0.043], [-0.056, 0.043]], 0.0135, 0.0025, C.frame), ...bolts(0.0165, [0.008, 0.036], [0.094, 0.036]),
      ...both(s => [box(0.004, 0.005, 0.03, G.steel, s * 0.017, 0.042, 0.052), box(0.005, 0.009, 0.007, G.steel, s * 0.0175, 0.043, 0.066)]), tube(0.0045, 0.0045, 0.036, 10, A, 0, 0.012, 0.022, 0, 0, PI / 2),
      // The slide: a dark core under two white shells with a gap between them.
      plate([[-0.074, 0.048], [-0.08, 0.086], [-0.066, 0.094], [0.15, 0.094], [0.168, 0.084], [0.168, 0.048]], 0.026, C.band),
      ...skin([[-0.071, 0.05], [-0.077, 0.084], [-0.066, 0.0915], [0.02, 0.0915], [0.012, 0.05]], 0.0125, 0.006, C.hull), ...skin([[0.018, 0.05], [0.026, 0.0915], [0.142, 0.0915], [0.17, 0.08], [0.172, 0.062], [0.152, 0.05]], 0.0125, 0.006, C.hull),
      plate([[-0.066, 0.092], [-0.06, 0.099], [0.024, 0.099], [0.028, 0.092]], 0.022, C.hull, 0, 0.002), plate([[0.068, 0.092], [0.072, 0.099], [0.138, 0.099], [0.15, 0.092]], 0.022, C.hull, 0, 0.002),
      ...ribs(7, -0.066, 0.0078, 0.07, 0.0188, 0.03, C.frame, -0.18), ...slots(4, 0.112, 0.0095, 0.074, 0.0186, 0.0045, 0.022, -0.18),
      // The barrel shows through the port on top.
      along(0.0105, 0.024, 0.074, 0.088, G.steel, 14), box(0.02, 0.004, 0.044, C.dark, 0, 0.0945, 0.048), box(0.012, 0.004, 0.03, C.drill, -0.002, 0.0972, 0.048),
      ...both(s => [lit(box(0.0022, 0.0032, 0.062, A, s * 0.0186, 0.0545, 0.075), 2)]),
      // Barrel and brake, open at the end and vented at the sides.
      along(0.0085, 0.16, 0.19, 0.066, G.steel, 14), mouth(0.0145, 0.0062, 0.18, 0.217, 0.066, C.dark), ...slots(2, 0.193, 0.011, 0.068, 0.0142, 0.0055, 0.014), along(0.0045, 0.15, 0.174, 0.051, G.steel, 10),
      // Sights with three bright dots, and the hammer.
      box(0.0045, 0.009, 0.011, C.dark, 0, 0.102, 0.13), lit(box(0.0024, 0.0024, 0.001, C.airGlow, 0, 0.1035, 0.124), 3), ...both(s => [box(0.007, 0.01, 0.013, C.dark, s * 0.0068, 0.103, -0.055), lit(box(0.0024, 0.0024, 0.001, C.airGlow, s * 0.0068, 0.1045, -0.062), 3)]), plate([[-0.07, 0.07], [-0.088, 0.078], [-0.09, 0.088], [-0.082, 0.09], [-0.07, 0.084]], 0.008, G.steel, 0, 0.0012),
      // A lamp clamped under the barrel.
      plate([[0.092, -0.002], [0.088, 0.02], [0.152, 0.023], [0.158, 0.014], [0.154, -0.002]], 0.024, C.band), ...skin([[0.1, 0.002], [0.098, 0.016], [0.138, 0.018], [0.14, 0.002]], 0.0115, 0.002, C.frame), spun([[0, 0.144], [0.0105, 0.144], [0.0125, 0.152], [0.0125, 0.164], [0.0095, 0.164], [0.008, 0.158], [0, 0.158]], 0.0085, C.dark), lit(along(0.0078, 0.156, 0.1605, 0.0085, C.airGlow, 14), 3), ...bolts(0.0138, [0.106, 0.009])],
    decals: () => [...label('HX-2', 0.036, 0.011, 0.066, 0.0745, 0.0185), ...label('HELIX ARMS', 0.034, 0.005, 0.062, 0.0635, 0.0185), ...label('@', 0.011, 0.016, -0.003, 0.074, 0.0185)],
  },
  shotgun: {
    muzzle: [0, 0.092, 0.575], fore: [0, 0.03, 0.29],
    parts: () => [
      ...grip(),
      // The receiver: steel inside, white shells outside, joined by a dark spine.
      plate([[-0.074, 0.03], [-0.084, 0.072], [-0.036, 0.122], [0.2, 0.122], [0.212, 0.1], [0.212, 0.03]], 0.036, C.band), ...skin([[-0.066, 0.056], [-0.07, 0.076], [-0.032, 0.114], [0.052, 0.114], [0.04, 0.056]], 0.0175, 0.009, C.hull, 0.003), ...skin([[0.048, 0.056], [0.06, 0.114], [0.192, 0.114], [0.206, 0.1], [0.206, 0.056]], 0.0175, 0.007, C.hull, 0.003),
      ...skin([[-0.056, 0.032], [-0.062, 0.05], [0.206, 0.05], [0.206, 0.032]], 0.0175, 0.008, C.dark), plate([[-0.03, 0.12], [-0.024, 0.128], [0.19, 0.128], [0.2, 0.12]], 0.02, C.dark, 0, 0.002), ...bolts(0.0268, [-0.048, 0.07], [0.03, 0.104], [-0.03, 0.04], [0.19, 0.04]),
      // The port with the bolt in it on the right, and spare shells in clips on the left.
      box(0.004, 0.028, 0.072, C.dark, -0.0248, 0.092, 0.122), box(0.004, 0.02, 0.05, G.steel, -0.0258, 0.092, 0.114), ...[0, 1, 2].map(i => box(0.002, 0.02, 0.003, C.dark, -0.028, 0.092, 0.098 + i * 0.008)), tube(0.005, 0.005, 0.03, 10, G.steel, -0.036, 0.092, 0.136, 0, 0, PI / 2), ball(0.0068, C.dark, -0.052, 0.092, 0.136),
      box(0.004, 0.05, 0.124, C.dark, 0.0265, 0.086, 0.127), ...[0, 1, 2, 3, 4].flatMap(i => shell(0.036, 0.09, 0.079 + i * 0.024)), box(0.018, 0.007, 0.126, C.frame, 0.034, 0.08, 0.127), ...[0.064, 0.19].map(z => box(0.012, 0.034, 0.004, C.frame, 0.032, 0.086, z)),
      ...both(s => [lit(box(0.002, 0.0035, 0.094, A, s * 0.0262, 0.0535, 0.0), 1.8)]), box(0.022, 0.004, 0.07, C.tyre, 0, 0.029, 0.15), box(0.014, 0.004, 0.056, G.steel, 0, 0.027, 0.15),
      // The stock: a spring around a steel rod, a white cheek rest and a thick pad.
      spun([[0, -0.262], [0.009, -0.262], [0.009, -0.07], [0, -0.07]], 0.082, G.steel, 14), ...Array.from({ length: 9 }, (_, i) => ring(0.0125, 0.0024, 0.082, -0.09 - i * 0.0095, C.frame)), plate([[-0.125, 0.092], [-0.12, 0.112], [-0.24, 0.106], [-0.256, 0.092]], 0.032, C.hull, 0, 0.004), plate([[-0.18, 0.066], [-0.176, 0.096], [-0.258, 0.096], [-0.258, 0.06]], 0.026, C.dark),
      plate([[-0.05, 0.012], [-0.04, 0.044], [-0.07, 0.056], [-0.25, -0.022], [-0.25, -0.052]], 0.02, C.dark), ...skin([[-0.078, 0.022], [-0.08, 0.036], [-0.225, -0.026], [-0.225, -0.036]], 0.0095, 0.003, C.frame), plate([[-0.25, 0.1], [-0.25, -0.058], [-0.268, -0.062], [-0.272, 0.098]], 0.034, C.frame), plate([[-0.27, 0.1], [-0.266, -0.064], [-0.284, -0.06], [-0.292, 0.02], [-0.288, 0.092]], 0.038, C.tyre, 0, 0.005), ...Array.from({ length: 8 }, (_, i) => box(0.03, 0.0035, 0.004, C.band, 0, 0.08 - i * 0.017, -0.2875)),
      // Barrel under a vented heat shield, with a rib on posts along the top.
      along(0.0135, 0.2, 0.545, 0.092, G.steel, 18), ...[0.225, 0.29, 0.355, 0.42].map(z => along(0.0195, z, z + 0.012, 0.092, C.dark, 18)), ...[-0.9, -0.3, 0.3, 0.9].map(a => box(0.008, 0.0035, 0.205, C.dark, Math.sin(a) * 0.0185, 0.092 + Math.cos(a) * 0.0185, 0.328, 0, 0, -a)),
      box(0.008, 0.0035, 0.33, C.dark, 0, 0.1215, 0.365), ...Array.from({ length: 10 }, (_, i) => box(0.005, 0.012, 0.006, C.dark, 0, 0.114, 0.215 + i * 0.034)), lit(ball(0.0042, A, 0, 0.127, 0.524), 3), box(0.0035, 0.01, 0.008, C.dark, 0, 0.121, 0.524),
      // The tube for shells underneath, with its cap, and the clamp that joins the two.
      along(0.0135, 0.2, 0.5, 0.052, C.frame, 18), spun([[0, 0.486], [0.0165, 0.486], [0.0165, 0.505], [0.012, 0.515], [0, 0.515]], 0.052, C.dark), ...around(8, (_, x, y) => [box(0.003, 0.003, 0.016, C.frame, x * 0.0165, 0.052 + y * 0.0165, 0.495)]), plate([[0.44, 0.036], [0.44, 0.108], [0.462, 0.108], [0.462, 0.036]], 0.012, C.frame), ...both(s => [plate([[0.442, 0.04], [0.442, 0.104], [0.46, 0.104], [0.46, 0.04]], 0.006, C.frame, s * 0.0165), tube(0.0045, 0.0045, 0.006, 8, G.steel, s * 0.021, 0.072, 0.451, 0, 0, PI / 2)]),
      // A toothed end that breaks doors.
      mouth(0.021, 0.0115, 0.528, 0.568, 0.092, C.dark, 20), ...around(8, (a, x, y) => [box(0.007, 0.007, 0.014, G.steel, x * 0.0175, 0.092 + y * 0.0175, 0.572, 0, 0, -a)]), ...around(4, (a, x, y) => [box(0.006, 0.003, 0.016, C.tyre, x * 0.0208, 0.092 + y * 0.0208, 0.546, 0, 0, -a)], PI / 4), ring(0.0212, 0.0022, 0.092, 0.531, A),
      // The pump: ribbed rubber between two white cuffs, on steel bars.
      plate([[0.226, 0.022], [0.226, 0.07], [0.372, 0.07], [0.384, 0.056], [0.372, 0.018]], 0.046, C.tyre, 0, 0.006), ...ribs(9, 0.247, 0.0125, 0.044, 0.0235, 0.036, C.band), ...[[0.22, 0.24], [0.36, 0.38]].map(([a, b]) => plate([[a, 0.018], [a, 0.074], [b, 0.074], [b, 0.018]], 0.052, C.hull, 0, 0.004)), ...both(s => [box(0.004, 0.006, 0.11, G.steel, s * 0.021, 0.058, 0.19)]), ...bolts(0.0265, [0.23, 0.046], [0.37, 0.046]),
      // Ghost ring sight at the back, and a loop for a sling.
      ring(0.008, 0.0018, 0.142, 0.0, C.dark), box(0.018, 0.008, 0.016, C.dark, 0, 0.132, 0.0), ring(0.009, 0.002, 0.002, -0.215, G.steel)],
    decals: () => [...label('HX-12', 0.05, 0.0145, -0.008, 0.088, 0.0268), ...label('HELIX ARMS', 0.05, 0.0062, -0.004, 0.0725, 0.0268), ...label('12 GAUGE  SEALED CHAMBER', 0.085, 0.006, 0.09, 0.041, 0.0258, C.paint)],
  },
  rifle: {
    muzzle: [0, 0.092, 0.575], fore: [0, 0.035, 0.32],
    parts: () => [
      ...grip(),
      // Upper and lower halves over a dark core. The white shells leave seams, and a strip of light runs in the longest one.
      plate([[-0.1, 0.058], [-0.1, 0.116], [-0.06, 0.134], [0.25, 0.134], [0.266, 0.118], [0.266, 0.058]], 0.032, C.band), ...skin([[-0.098, 0.086], [-0.098, 0.114], [-0.058, 0.131], [0.03, 0.131], [0.016, 0.086]], 0.0155, 0.0085, C.hull, 0.003), ...skin([[0.022, 0.086], [0.036, 0.131], [0.246, 0.131], [0.263, 0.116], [0.263, 0.098], [0.25, 0.086]], 0.0155, 0.0085, C.hull, 0.003), ...skin([[-0.094, 0.062], [-0.094, 0.08], [0.07, 0.08], [0.082, 0.062]], 0.0155, 0.007, C.hull), ...skin([[0.09, 0.062], [0.078, 0.08], [0.262, 0.08], [0.262, 0.062]], 0.0155, 0.007, C.frame), ...both(s => [lit(box(0.002, 0.0028, 0.2, A, s * 0.0218, 0.083, 0.13), 2.2)]),
      plate([[-0.09, 0.06], [-0.07, 0.026], [0.16, 0.026], [0.182, 0.06]], 0.03, C.dark), ...skin([[0.074, 0.028], [0.064, 0.056], [0.17, 0.056], [0.156, 0.028]], 0.0145, 0.0055, C.frame), ...bolts(0.0245, [-0.084, 0.098], [0.044, 0.122], [0.236, 0.122], [-0.08, 0.071], [0.248, 0.071]),
      // The port on the right with the bolt behind it, a cover, and the cocking handle on the left.
      box(0.003, 0.024, 0.07, C.dark, -0.0246, 0.11, 0.118), box(0.003, 0.015, 0.052, G.steel, -0.0255, 0.111, 0.112), ...[0, 1, 2, 3].map(i => box(0.002, 0.015, 0.002, C.dark, -0.0272, 0.111, 0.094 + i * 0.006)), box(0.003, 0.02, 0.066, C.frame, -0.029, 0.0905, 0.118, 0, 0, -0.5), box(0.003, 0.008, 0.11, C.tyre, 0.0246, 0.117, 0.15), box(0.02, 0.009, 0.013, C.dark, 0.034, 0.117, 0.184), box(0.008, 0.016, 0.018, C.tyre, 0.046, 0.117, 0.184),
      // Selector, magazine catch.
      tube(0.0075, 0.0075, 0.046, 14, C.frame, 0, 0.047, -0.03, 0, 0, PI / 2), ...both(s => [box(0.004, 0.005, 0.022, A, s * 0.0235, 0.05, -0.022, -0.5)]), tube(0.006, 0.006, 0.042, 12, G.steel, 0, 0.042, 0.088, 0, 0, PI / 2),
      // A curved magazine, ribbed, with a window on the rounds inside.
      plate([[0.084, 0.034], [0.144, 0.034], [0.15, -0.02], [0.164, -0.072], [0.182, -0.118], [0.126, -0.136], [0.106, -0.08], [0.09, -0.024]], 0.022, C.band, 0, 0.0035), ...skin([[0.092, 0.02], [0.1, 0.02], [0.107, -0.026], [0.121, -0.078], [0.139, -0.124], [0.131, -0.127], [0.113, -0.08], [0.098, -0.026]], 0.0105, 0.003, C.frame, 0.001), ...skin([[0.134, 0.02], [0.142, 0.02], [0.148, -0.02], [0.161, -0.07], [0.178, -0.113], [0.17, -0.116], [0.154, -0.072], [0.14, -0.022]], 0.0105, 0.003, C.frame, 0.001),
      ...[0, 1, 2, 3, 4, 5, 6].map(i => tube(0.0055, 0.0055, 0.0245, 8, C.drill, 0, 0.004 - i * 0.0155, 0.119 + i * 0.0027 + i * i * 0.00055, 0, 0, PI / 2)), plate([[0.118, -0.128], [0.186, -0.108], [0.192, -0.12], [0.186, -0.13], [0.128, -0.148], [0.118, -0.142]], 0.03, A, 0, 0.003),
      // The stock slides on two steel rods.
      ...[0.107, 0.076].map(y => along(0.0062, -0.236, -0.095, y, G.steel, 12)), plate([[-0.148, 0.1], [-0.142, 0.122], [-0.236, 0.126], [-0.252, 0.116], [-0.252, 0.1]], 0.034, C.hull, 0, 0.005), plate([[-0.16, 0.064], [-0.156, 0.1], [-0.254, 0.1], [-0.254, 0.004], [-0.236, 0.0], [-0.21, 0.046]], 0.022, C.dark), ...skin([[-0.176, 0.07], [-0.174, 0.092], [-0.24, 0.092], [-0.24, 0.036], [-0.22, 0.058]], 0.0105, 0.003, C.frame), box(0.012, 0.012, 0.03, A, 0, 0.0585, -0.178, 0.1), ...bolts(0.0142, [-0.232, 0.082], [-0.186, 0.082]),
      plate([[-0.252, 0.126], [-0.25, -0.012], [-0.264, -0.016], [-0.268, 0.122]], 0.032, C.frame), plate([[-0.265, 0.124], [-0.261, -0.018], [-0.278, -0.012], [-0.287, 0.05], [-0.282, 0.116]], 0.035, C.tyre, 0, 0.005), ...Array.from({ length: 7 }, (_, i) => box(0.027, 0.0034, 0.004, C.band, 0, 0.1 - i * 0.015, -0.2815)), plate([[-0.104, 0.062], [-0.104, 0.12], [-0.094, 0.12], [-0.094, 0.062]], 0.036, C.dark),
      // An open handguard: two beams and slanting struts around the barrel and the gas tube.
      plate([[0.262, 0.116], [0.262, 0.134], [0.444, 0.134], [0.456, 0.122], [0.45, 0.114]], 0.036, C.hull, 0, 0.004), plate([[0.262, 0.05], [0.262, 0.068], [0.44, 0.068], [0.45, 0.06], [0.436, 0.05]], 0.034, C.dark, 0, 0.003), ...both(s => [0, 1, 2, 3, 4, 5].map(i => strut([s * 0.0155, i % 2 ? 0.064 : 0.118, 0.268 + i * 0.03], [s * 0.0155, i % 2 ? 0.118 : 0.064, 0.298 + i * 0.03], 0.0038, C.frame, 6))), ...[0.262, 0.44].map(z => plate([[z, 0.054], [z, 0.128], [z + 0.01, 0.128], [z + 0.01, 0.054]], 0.038, C.dark)), ...bolts(0.0195, [0.267, 0.092], [0.445, 0.092]),
      along(0.0088, 0.25, 0.54, 0.092, G.steel, 16), ...Array.from({ length: 11 }, (_, i) => along(0.0118, 0.285 + i * 0.0125, 0.2905 + i * 0.0125, 0.092, C.frame, 14)), along(0.0042, 0.26, 0.476, 0.11, G.steel, 8), box(0.018, 0.03, 0.02, C.dark, 0, 0.098, 0.474), ...bolts(0.0095, [0.474, 0.104]),
      // The brake at the end, slotted and open.
      mouth(0.0155, 0.0068, 0.512, 0.578, 0.092, C.dark), ...slots(3, 0.53, 0.0135, 0.094, 0.0148, 0.0065, 0.017, 0.2), ring(0.0158, 0.0017, 0.092, 0.517, A), ...[0, 1, 2].map(i => box(0.012, 0.003, 0.0065, C.tyre, 0, 0.107, 0.53 + i * 0.0135)),
      // An angled hold for the left hand.
      plate([[0.278, 0.05], [0.4, 0.05], [0.394, 0.036], [0.352, 0.03], [0.316, 0.004], [0.3, 0.002], [0.292, 0.016]], 0.026, C.tyre, 0, 0.004), ...ribs(5, 0.31, 0.01, 0.031, 0.0135, 0.014, C.band, -0.5),
      // Rail, sight with a lens at each end, its knobs, and a laser with a cable.
      ...rail(-0.055, 0.444, 0.137), box(0.027, 0.012, 0.074, C.dark, 0, 0.15, 0.066), ...both(s => [box(0.005, 0.014, 0.018, G.steel, s * 0.0145, 0.149, 0.044), box(0.005, 0.014, 0.018, G.steel, s * 0.0145, 0.149, 0.088)]), plate([[0.014, 0.156], [0.01, 0.188], [0.024, 0.2], [0.106, 0.2], [0.122, 0.188], [0.118, 0.156]], 0.034, C.band, 0, 0.004), ...skin([[0.03, 0.163], [0.028, 0.186], [0.036, 0.193], [0.096, 0.193], [0.106, 0.184], [0.104, 0.163]], 0.0168, 0.0035, C.hull),
      spun([[0, 0.112], [0.0155, 0.112], [0.0165, 0.12], [0.0165, 0.142], [0.0132, 0.142], [0.0118, 0.13], [0, 0.13]], 0.178, C.dark), lit(along(0.0116, 0.128, 0.1325, 0.178, G.lens, 18), 0.9), spun([[0, -0.006], [0.0118, 0.0], [0.0135, -0.012], [0.0155, -0.012], [0.016, 0.016], [0, 0.016]], 0.178, C.dark), lit(along(0.0112, -0.004, 0.0, 0.178, C.airGlow, 18), 1.5), tube(0.009, 0.009, 0.012, 14, C.dark, 0, 0.206, 0.064), tube(0.0092, 0.0092, 0.003, 14, G.steel, 0, 0.2125, 0.064), tube(0.008, 0.008, 0.012, 14, C.dark, -0.025, 0.18, 0.064, 0, 0, PI / 2),
      housing(0.02, 0.02, 0.062, 0.002, C.dark, 0.029, 0.118, 0.395), lit(along(0.0045, 0.4255, 0.428, 0.121, G.laser, 10, 0.031), 4), box(0.002, 0.007, 0.022, A, 0.0396, 0.12, 0.39), pipe(0.0022, C.tyre, [0.031, 0.119, 0.364], [0.03, 0.124, 0.32], [0.025, 0.14, 0.26], [0.02, 0.142, 0.2], [0.016, 0.15, 0.13]), ring(0.009, 0.002, 0.05, -0.248, G.steel)],
    decals: () => [...label('HX-7', 0.05, 0.0155, -0.036, 0.107, 0.0242), ...label('HELIX ARMS', 0.05, 0.0065, 0.192, 0.099, 0.0242), ...label('6.5 CASELESS', 0.05, 0.0056, 0.12, 0.043, 0.0202, C.paint), ...label('01', 0.013, 0.012, 0.36, 0.125, 0.018), ...label('@', 0.011, 0.016, 0.234, 0.107, 0.0242)],
  },
  plasma: {
    muzzle: [0, 0.09, 0.655], fore: [0, -0.005, 0.3],
    parts: () => [
      ...grip(),
      // The body: heavy armour in four pieces over a dark machine.
      plate([[-0.17, 0.032], [-0.19, 0.07], [-0.19, 0.148], [-0.15, 0.176], [0.2, 0.176], [0.246, 0.148], [0.246, 0.032]], 0.07, C.band, 0, 0.005),
      ...skin([[-0.182, 0.076], [-0.182, 0.144], [-0.146, 0.172], [-0.03, 0.172], [-0.046, 0.128], [-0.046, 0.076]], 0.0345, 0.014, C.hull, 0.004), ...skin([[-0.02, 0.146], [-0.012, 0.172], [0.196, 0.172], [0.238, 0.146], [0.238, 0.128], [0.21, 0.128], [0.19, 0.146]], 0.0345, 0.014, C.hull, 0.004), ...skin([[0.06, 0.066], [0.052, 0.084], [0.104, 0.134], [0.182, 0.134], [0.2, 0.116], [0.238, 0.116], [0.238, 0.066]], 0.0345, 0.017, C.hull, 0.004), ...skin([[-0.16, 0.036], [-0.176, 0.066], [0.046, 0.066], [0.056, 0.056], [0.238, 0.056], [0.238, 0.036]], 0.0345, 0.01, C.dark, 0.003),
      ...bolts(0.049, [-0.17, 0.088], [-0.142, 0.16], [-0.058, 0.088], [0.0, 0.16], [0.226, 0.138]), ...bolts(0.052, [0.228, 0.076], [0.074, 0.076]), ...bolts(0.045, [-0.146, 0.046], [0.224, 0.046]),
      // Behind the gap in the armour: capacitors that glow.
      ...[-0.03, -0.008, 0.014, 0.036].flatMap(z => both(s => [tube(0.0085, 0.0085, 0.05, 12, C.metal, s * 0.0375, 0.1, z), lit(tube(0.0088, 0.0088, 0.012, 12, C.airGlow, s * 0.0375, 0.108, z), 2), tube(0.0092, 0.0092, 0.005, 12, C.drill, s * 0.0375, 0.078, z)])),
      ...slots(5, -0.158, 0.02, 0.118, 0.0488, 0.009, 0.05, -0.25), ...Array.from({ length: 5 }, (_, i) => both(s => [box(0.003, 0.05, 0.0035, C.frame, s * 0.0492, 0.118, -0.151 + i * 0.02, -0.25)])).flat(),
      ...both(s => [lit(box(0.002, 0.004, 0.17, A, s * 0.0452, 0.0608, 0.148), 2), ...[0, 1, 2, 3, 4].map(i => box(0.0022, 0.012, 0.007, A, s * 0.0516, 0.076, 0.128 + i * 0.015, 0.6))]),
      // A screen that shows the charge, tilted to whoever holds it.
      housing(0.05, 0.034, 0.008, 0.002, C.dark, 0, 0.196, -0.146, -0.5), lit(box(0.042, 0.026, 0.002, C.screen, 0, 0.198, -0.1505, -0.5), 0.9), ...[0, 1, 2, 3, 4].map(i => lit(box(0.005, 0.006 + i * 0.0028, 0.0012, C.airGlow, 0.014 - i * 0.007, 0.194 + i * 0.0012, -0.1515, -0.5), 2.4)),
      // Shoulder rest with cooling fins above it.
      plate([[-0.18, 0.05], [-0.18, 0.136], [-0.25, 0.13], [-0.25, 0.064], [-0.215, 0.05]], 0.05, C.dark, 0, 0.004), ...Array.from({ length: 7 }, (_, i) => plate([[-0.192 - i * 0.0085, 0.12], [-0.192 - i * 0.0085, 0.162 - i * 0.002], [-0.197 - i * 0.0085, 0.162 - i * 0.002], [-0.197 - i * 0.0085, 0.12]], 0.062, G.steel, 0, 0)), plate([[-0.25, 0.12], [-0.25, 0.0], [-0.27, -0.012], [-0.306, -0.012], [-0.306, 0.126]], 0.042, C.dark, 0, 0.004), ...skin([[-0.262, 0.112], [-0.262, 0.012], [-0.296, 0.004], [-0.296, 0.112]], 0.0205, 0.005, C.hull), ...bolts(0.026, [-0.278, 0.1], [-0.282, 0.018]), plate([[-0.304, 0.136], [-0.302, -0.022], [-0.32, -0.018], [-0.332, 0.05], [-0.324, 0.126]], 0.052, C.tyre, 0, 0.006), ...Array.from({ length: 8 }, (_, i) => box(0.042, 0.004, 0.004, C.band, 0, 0.112 - i * 0.016, -0.3255)), plate([[-0.25, 0.034], [-0.17, 0.05], [-0.17, 0.034], [-0.25, 0.012]], 0.02, C.frame),
      // Rails: white armour outside, steel inside, and windings of copper between coils that shine.
      ...both(s => [plate([[0.242, 0.05], [0.242, 0.136], [0.4, 0.132], [0.43, 0.118], [0.43, 0.066], [0.4, 0.052]], 0.015, C.hull, s * 0.053, 0.004), plate([[0.436, 0.066], [0.436, 0.118], [0.53, 0.122], [0.64, 0.106], [0.64, 0.078], [0.53, 0.062]], 0.013, C.hull, s * 0.052, 0.004), plate([[0.24, 0.072], [0.24, 0.112], [0.65, 0.1], [0.65, 0.084]], 0.008, G.steel, s * 0.043, 0.001), box(0.003, 0.014, 0.12, C.tyre, s * 0.0602, 0.104, 0.315), ...[0, 1, 2, 3].map(i => lit(box(0.003, 0.007, 0.02, C.airGlow, s * 0.061, 0.104, 0.27 + i * 0.03), 1.8)), box(0.003, 0.012, 0.07, C.tyre, s * 0.0582, 0.092, 0.49), box(0.004, 0.006, 0.05, A, s * 0.0588, 0.0725, 0.5)]), ...bolts(0.0612, [0.256, 0.124], [0.256, 0.062], [0.4, 0.064]), ...bolts(0.0592, [0.45, 0.108], [0.56, 0.092]),
      along(0.017, 0.24, 0.6, 0.092, G.steel, 18), ...Array.from({ length: 6 }, (_, i) => [lit(ring(0.029, 0.0062, 0.092, 0.268 + i * 0.056, C.airGlow), 2.6), spun([[0.016, 0.277 + i * 0.056], [0.0285, 0.279 + i * 0.056], [0.0285, 0.314 + i * 0.056], [0.016, 0.316 + i * 0.056]], 0.092, i % 2 ? C.dark : C.drill, 16), ring(0.0295, 0.0022, 0.092, 0.2875 + i * 0.056, C.dark), ring(0.0295, 0.0022, 0.092, 0.3055 + i * 0.056, C.dark)]).flat(),
      // Three claws hold the ball before it leaves.
      ring(0.036, 0.0085, 0.092, 0.602, C.dark), ring(0.036, 0.0025, 0.092, 0.6115, A), ...around(3, (a, x, y) => [strut([x * 0.037, 0.092 + y * 0.037, 0.6], [x * 0.03, 0.092 + y * 0.03, 0.645], 0.0062, G.steel, 6), strut([x * 0.03, 0.092 + y * 0.03, 0.643], [x * 0.017, 0.092 + y * 0.017, 0.658], 0.0045, G.steel, 6)]), lit(ball(0.0105, C.airGlow, 0, 0.092, 0.612), 3.4),
      // The cell on top, held by two clamps, under a carrying handle.
      spun([[0, -0.112], [0.022, -0.112], [0.03, -0.104], [0.03, 0.098], [0.022, 0.106], [0, 0.106]], 0.206, C.band, 20), lit(along(0.0312, -0.07, 0.064, 0.206, C.airGlow, 20), 1.7), ...[-0.052, -0.028, -0.004, 0.02, 0.044].map(z => ring(0.0315, 0.0028, 0.206, z, C.dark)), ...[-0.092, 0.084].flatMap(z => [ring(0.0318, 0.0052, 0.206, z, C.hull), box(0.03, 0.022, 0.018, C.dark, 0, 0.177, z), box(0.016, 0.009, 0.02, A, 0.0, 0.2425, z)]), ...[-0.55, 0.55].map(a => box(0.006, 0.0035, 0.156, C.frame, Math.sin(a) * 0.0345, 0.206 + Math.cos(a) * 0.0345, -0.004, 0, 0, -a)),
      // Hoses from the cell to the coils, a valve, and the handle for the left hand.
      ...both(s => [pipe(0.006, C.tyre, [s * 0.018, 0.204, 0.1], [s * 0.034, 0.2, 0.15], [s * 0.047, 0.172, 0.215], [s * 0.05, 0.142, 0.275]), tube(0.0085, 0.0085, 0.012, 10, G.steel, s * 0.05, 0.14, 0.276), pipe(0.0035, A, [s * 0.01, 0.216, 0.1], [s * 0.022, 0.206, 0.17], [s * 0.026, 0.17, 0.23], [s * 0.026, 0.12, 0.262])]),
      plate([[0.246, 0.054], [0.36, 0.054], [0.35, 0.036], [0.262, 0.036]], 0.05, C.dark, 0, 0.004), plate([[0.272, 0.04], [0.33, 0.04], [0.324, 0.012], [0.33, -0.012], [0.318, -0.062], [0.276, -0.062], [0.284, -0.012], [0.276, 0.012]], 0.028, C.tyre, 0, 0.005), ...ribs(1, 0.302, 0.05, 0.016, 0.0142, 0.0035, C.band), ...[0, 1, 2, 3].map(i => box(0.03, 0.0035, 0.032, C.band, 0, 0.002 - i * 0.014, 0.303)), plate([[0.27, -0.06], [0.326, -0.06], [0.322, -0.072], [0.274, -0.072]], 0.032, A, 0, 0.002)],
    decals: () => [...label('HX-90', 0.075, 0.021, 0.082, 0.159, 0.0486), ...label('@', 0.024, 0.034, 0.155, 0.103, 0.0516), ...label('HIGH ENERGY\nKEEP CLEAR OF MUZZLE', 0.076, 0.017, 0.352, 0.079, 0.0606), ...label('90', 0.022, 0.018, -0.113, 0.16, 0.0486)],
  },
};

/** Guns are small and held in the hand: their own panel lines, and no dust from the ground on them. */
const metal = gunMaterial();
export const gunMetal = (): T.Material => metal;
/** One gun, ready to show. */
export function makeGun(id: WeaponId): T.Group {
  const m = model(GUNS[id].parts().map(feel), GUNS[id].decals()), group = meshes(m);
  (group.children[0] as T.Mesh).material = metal;
  return group;
}
/** For a gun on a rack: without the small things nobody can see from there. */
export const plainParts = (id: WeaponId): Part[] => GUNS[id].parts().filter(p => {
  p.shape.computeBoundingBox();
  const s = p.shape.boundingBox!.getSize(new T.Vector3()), long = max(s.x, s.y, s.z), thin = min(max(s.x, s.y), max(s.y, s.z), max(s.x, s.z));
  return long > 0.045 && thin > 0.012 && hypot(s.x, s.y, s.z) > 0.05;
}).map(feel);

/** A practice drone: a white disc with a ring of vents, two arms and one bright eye. Its middle is at 0, 0, 0 and it looks along +z. */
export const droneModel = (): Model => model([
  tube(0.3, 0.36, 0.1, 24, C.hull, 0, 0.05, 0), tube(0.36, 0.24, 0.12, 24, C.dark, 0, -0.06, 0), tube(0.16, 0.24, 0.07, 18, C.band, 0, 0.13, 0), hoop(0.35, 0.016, A, 0, 0, 0),
  ...around(4, (a, x, z) => [strut([x * 0.3, 0, z * 0.3], [x * 0.56, 0.03, z * 0.56], 0.022, C.frame, 6), hoop(0.17, 0.02, C.hull, x * 0.7, 0.04, z * 0.7), tube(0.045, 0.045, 0.07, 10, C.dark, x * 0.7, 0.04, z * 0.7), ...[0, 1].map(k => box(0.31, 0.008, 0.035, C.metal, x * 0.7, 0.05, z * 0.7, 0, a + k * PI / 2, 0)), lit(ball(0.018, C.airGlow, x * 0.88, 0.04, z * 0.88), 3)], PI / 4),
  housing(0.2, 0.15, 0.14, 0.03, C.dark, 0, -0.07, 0.29), lit(ball(0.05, LOOK.shots.eye, 0, -0.07, 0.35), 5), ...[-1, 1].map(s => box(0.02, 0.2, 0.02, C.metal, s * 0.14, -0.2, 0)), ...[-1, 1].map(s => box(0.02, 0.02, 0.34, C.metal, s * 0.14, -0.3, 0)),
], [decal('@', 0.18, 0.28, [0, 0.168, 0], -PI / 2, 0, C.dark)]);
