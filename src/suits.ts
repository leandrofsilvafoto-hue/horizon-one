// The shapes of the armour, worn over the suit in man.ts: what each piece looks like on the body. What it does is in gear.ts.
import { GEAR, type ArmourSlot, type GearId, type SetId } from './gear.ts';
import { LOOK } from './look.ts';
import type { Finish, Spot } from './models.ts';
import { brick, carve, cut, egg, limb, melt, type Solid } from './solid.ts';

/** One solid on the body. bone: the one it follows; missing for the soft suit. twin: the same again on the right side. size: metres of one patch of its skin. */
export type Layer<Joint extends string> = { solid: Solid; colour: string; finish: Finish; size: number; bone?: Joint; twin?: boolean };
type Bone = 'hips' | 'waist' | 'chest' | 'head' | 'armL' | 'armR' | 'elbowL' | 'elbowR' | 'legL' | 'legR' | 'kneeL' | 'kneeR' | 'footL' | 'footR';
type L = Layer<Bone>;

const A = LOOK.armour;
/** PLATE is painted, with fine panel lines. BARE is brushed metal, EDGE the dark frame under a plate, GOLD the coating of the Meridian suit, GLOW shines. */
const PLATE: Finish = [0.15, 0.4, 2.62, 0], BARE: Finish = [0.8, 0.36, 2.3, 0], EDGE: Finish = [0.3, 0.55, 0, 0], GOLD: Finish = [1, 0.22, 0, 0], GLOW: Finish = [0, 0.5, 0, 2.2];
const both = (make: (side: 'L' | 'R') => L): L[] => [make('L'), { ...make('R'), twin: true }];
const band = (s: Solid, low: Spot, lowWay: Spot, high: Spot, highWay: Spot): Solid => cut(0.001, cut(0.001, s, low, lowWay), high, highWay);

const visor = egg([0, 1.855, 0.145], 0.145, 0.1, 0.13);
const neck = limb([0, 1.5, 0.01], [0, 1.9, 0.01], 0.125, 0.15), pits = [egg([0.31, 1.5, 0], 0.115, 0.2, 0.25), egg([-0.31, 1.5, 0], 0.115, 0.2, 0.25)];
/** A piece of the lower arm or the shin, from where the limb starts (0) to where it ends (1). */
const sleeve = (a: Spot, b: Spot, ra: number, rb: number, from: number, to: number): Solid => {
  const at = (t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], way: Spot = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return band(limb(a, b, ra, rb), at(from), way, at(to), [-way[0], -way[1], -way[2]]);
};
const fore = (ra: number, rb: number, from: number, to: number) => sleeve([0.355, 1.305, -0.02], [0.49, 1.075, 0], ra, rb, from, to);
const shin = (ra: number, rb: number, from: number, to: number) => sleeve([0.112, 0.5, 0.008], [0.118, 0.13, -0.022], ra, rb, from, to);
const thigh = (ra: number, rb: number, from: number, to: number) => sleeve([0.103, 0.93, 0.004], [0.113, 0.58, 0.014], ra, rb, from, to);
/** A shoulder cap, cut off along the arm. */
const cap = (out: number, rx: number, ry: number, rz: number, low: number): Solid => cut(0.001, carve(0.001, egg([0.226 + out, 1.542, -0.008], rx, ry, rz), limb([0, 1.5, 0], [0, 1.9, 0], 0.165, 0.165)), [0.24, 1.53 - low, 0], [0.42, 1, 0]);

/** Flat faces cut onto a round cap, so it reads as plate and not as a ball. */
const faceted = (s: Solid, by: number): Solid => [[[0.345 - by, 1.6, 0], [-1, -0.3, 0]], [[0.255, 1.672 - by, 0], [-0.3, -1, 0]], [[0.25, 1.6, 0.128 - by], [-0.25, -0.2, -1]], [[0.25, 1.6, -0.142 + by], [-0.25, -0.2, 1]]].reduce((o, [at, way]) => cut(0.006, o, at as Spot, way as Spot), s);

const DRAW: Record<SetId, Record<ArmourSlot, () => L[]>> = {
  // Pressed steel, bolted on over the white. Practical, with an orange mark on the left shoulder.
  guard: {
    head: () => [
      { solid: carve(0.001, cut(0.001, egg([0, 1.856, -0.014], 0.174, 0.19, 0.194), [0, 1.875, 0.05], [0, 1, -0.28]), visor), colour: A.steel, finish: PLATE, size: 0.0125, bone: 'head' },
      { solid: brick([0, 1.955, 0.135], 0.2, 0.022, 0.085, 0.002, 0.34), colour: A.edge, finish: EDGE, size: 0.011, bone: 'head' },
      { solid: carve(0.001, band(egg([0, 1.765, 0.016], 0.155, 0.1, 0.168), [0, 1.712, 0], [0, 1, 0], [0, 1.79, 0], [0, -1, -0.12]), limb([0, 1.6, 0], [0, 1.9, 0], 0.118, 0.118)), colour: A.steel, finish: PLATE, size: 0.0125, bone: 'head' },
      { solid: cut(0.001, cut(0.001, cut(0.001, carve(0.001, egg([0, 1.856, -0.014], 0.184, 0.2, 0.204), egg([0, 1.856, -0.014], 0.17, 0.186, 0.19)), [0.022, 0, 0], [-1, 0, 0]), [-0.022, 0, 0], [1, 0, 0]), [0, 1.965, 0], [0, 1, 0]), colour: A.mark, finish: PLATE, size: 0.012, bone: 'head' },
    ],
    chest: () => [
      { solid: carve(0.001, melt(0.004, brick([0.082, 1.505, 0.128], 0.155, 0.19, 0.07, 0.004, -0.14), brick([-0.082, 1.505, 0.128], 0.155, 0.19, 0.07, 0.004, -0.14)), neck, ...pits, brick([0, 1.5, 0.165], 0.012, 0.3, 0.05, 0.001, -0.14)), colour: A.steel, finish: PLATE, size: 0.0115, bone: 'chest' },
      { solid: brick([0, 1.378, 0.125], 0.24, 0.05, 0.062, 0.003, 0.16), colour: A.edge, finish: EDGE, size: 0.012, bone: 'chest' },
      { solid: carve(0.001, band(egg([0, 1.3, 0.008], 0.172, 0.16, 0.148), [0, 1.262, 0], [0, 1, 0], [0, 1.34, 0], [0, -1, 0]), brick([0, 1.3, -0.2], 0.5, 0.3, 0.3, 0.002)), colour: A.steel, finish: PLATE, size: 0.013, bone: 'waist' },
      { solid: brick([0.108, 1.56, 0.158], 0.06, 0.018, 0.012, 0.001, -0.14), colour: A.mark, finish: PLATE, size: 0.0085, bone: 'chest' },
    ],
    arms: () => [
      ...both(s => ({ solid: faceted(cap(0.016, 0.106, 0.118, 0.118, 0), 0.016), colour: A.steel, finish: PLATE, size: 0.014, bone: `arm${s}` })),
      ...both(s => ({ solid: carve(0.001, cap(0.022, 0.108, 0.121, 0.121, 0.012), cap(0.022, 0.2, 0.2, 0.2, -0.012)), colour: A.edge, finish: EDGE, size: 0.0125, bone: `arm${s}` })),
      { solid: cut(0.001, carve(0.001, faceted(cap(0.0185, 0.1075, 0.1195, 0.1195, 0), 0.0135), brick([0.3, 1.6, -0.105], 0.4, 0.4, 0.17, 0.001), brick([0.3, 1.6, 0.115], 0.4, 0.4, 0.17, 0.001)), [0.2, 1.6, 0], [1, 0, 0]), colour: A.mark, finish: PLATE, size: 0.011, bone: 'armL' },
      ...both(s => ({ solid: fore(0.074, 0.061, 0.2, 0.82), colour: A.steel, finish: PLATE, size: 0.0125, bone: `elbow${s}` })),
      ...both(s => ({ solid: fore(0.077, 0.064, 0.66, 0.74), colour: A.edge, finish: EDGE, size: 0.011, bone: `elbow${s}` })),
    ],
    legs: () => [
      ...both(s => ({ solid: carve(0.001, brick([0.124, 0.765, 0.105], 0.13, 0.215, 0.05, 0.006, 0.09), brick([0.124, 0.765, 0.135], 0.014, 0.16, 0.02, 0.001, 0.09)), colour: A.steel, finish: PLATE, size: 0.0125, bone: `leg${s}` })),
      ...both(s => ({ solid: brick([0.218, 0.84, 0.0], 0.03, 0.17, 0.14, 0.004), colour: A.steel, finish: PLATE, size: 0.0125, bone: `leg${s}` })),
      ...both(s => ({ solid: brick([0.113, 0.545, 0.108], 0.1, 0.12, 0.034, 0.008, 0.05), colour: A.steel, finish: PLATE, size: 0.0115, bone: `knee${s}` })),
      ...both(s => ({ solid: brick([0.117, 0.325, 0.082], 0.098, 0.25, 0.046, 0.006, 0.11), colour: A.steel, finish: PLATE, size: 0.0125, bone: `knee${s}` })),
      ...both(s => ({ solid: shin(0.084, 0.073, 0.24, 0.32), colour: A.edge, finish: EDGE, size: 0.012, bone: `knee${s}` })),
    ],
  },
  // Thick white titanium over a dark frame: a high collar, great shoulders and a slit to look through.
  bulwark: {
    head: () => [
      { solid: carve(0.001, melt(0.02, egg([0, 1.858, -0.012], 0.184, 0.196, 0.202), egg([0, 1.765, 0.03], 0.16, 0.085, 0.165)), brick([0, 1.868, 0.17], 0.25, 0.062, 0.2, 0.004, -0.04), limb([0, 1.55, 0], [0, 1.8, 0], 0.122, 0.1)), colour: A.plate, finish: PLATE, size: 0.0115, bone: 'head' },
      { solid: carve(0.001, brick([0, 1.79, 0.18], 0.13, 0.085, 0.06, 0.006, 0.3), ...[-0.03, 0, 0.03].map(x => brick([x, 1.785, 0.212], 0.01, 0.06, 0.03, 0.001, 0.3))), colour: A.edge, finish: EDGE, size: 0.01, bone: 'head' },
      { solid: brick([0, 1.918, 0.165], 0.235, 0.03, 0.07, 0.003, 0.3), colour: A.edge, finish: EDGE, size: 0.011, bone: 'head' },
      ...both(() => ({ solid: brick([0.18, 1.845, -0.03], 0.034, 0.12, 0.12, 0.006), colour: A.edge, finish: EDGE, size: 0.012, bone: 'head' })),
      ...both(() => ({ solid: brick([0.199, 1.845, -0.03], 0.01, 0.018, 0.07, 0.001), colour: A.mark, finish: PLATE, size: 0.0085, bone: 'head' })),
    ],
    chest: () => [
      { solid: carve(0.001, melt(0.012, brick([0, 1.505, 0.122], 0.39, 0.235, 0.115, 0.016, -0.14), brick([0, 1.4, 0.135], 0.27, 0.1, 0.085, 0.01, 0.2)), neck, ...pits, brick([0, 1.47, 0.2], 0.05, 0.24, 0.05, 0.002, -0.1)), colour: A.plate, finish: PLATE, size: 0.013, bone: 'chest' },
      { solid: brick([0, 1.475, 0.165], 0.06, 0.2, 0.03, 0.002, -0.1), colour: A.edge, finish: EDGE, size: 0.011, bone: 'chest' },
      { solid: brick([0, 1.52, 0.184], 0.022, 0.05, 0.014, 0.001, -0.1), colour: A.glow, finish: GLOW, size: 0.008, bone: 'chest' },
      // The collar, open at the front.
      { solid: carve(0.003, band(limb([0, 1.5, -0.01], [0, 1.9, -0.01], 0.235, 0.225, 0.92), [0, 1.615, 0], [0, 1, 0], [0, 1.735, 0], [0, -1, 0.34]), limb([0, 1.5, -0.01], [0, 1.95, -0.01], 0.205, 0.212, 0.92), { from: [-1, 1, -1], to: [1, 2, 1], away: (_, y, z) => 0.07 - z - (y - 1.6) * 0.5 }), colour: A.plate, finish: PLATE, size: 0.0125, bone: 'chest' },
      { solid: carve(0.001, band(egg([0, 1.3, 0.008], 0.184, 0.18, 0.162), [0, 1.285, 0], [0, 1, 0], [0, 1.345, 0], [0, -1, 0]), brick([0, 1.3, -0.2], 0.5, 0.3, 0.28, 0.002)), colour: A.plate, finish: PLATE, size: 0.013, bone: 'waist' },
      { solid: carve(0.001, band(egg([0, 1.26, 0.008], 0.178, 0.18, 0.156), [0, 1.2, 0], [0, 1, 0], [0, 1.275, 0], [0, -1, 0]), brick([0, 1.25, -0.2], 0.5, 0.3, 0.28, 0.002)), colour: A.steel, finish: PLATE, size: 0.013, bone: 'waist' },
      { solid: carve(0.001, brick([0, 0.955, 0.125], 0.13, 0.2, 0.045, 0.008, -0.1), brick([0, 0.955, 0.155], 0.05, 0.14, 0.03, 0.001, -0.1)), colour: A.plate, finish: PLATE, size: 0.0125, bone: 'hips' },
    ],
    arms: () => [
      ...both(s => ({ solid: carve(0.001, faceted(cap(0.034, 0.142, 0.15, 0.165, -0.02), 0), brick([0.3, 1.69, 0], 0.014, 0.09, 0.3, 0.001), brick([0.346, 1.6, 0], 0.012, 0.075, 0.1, 0.001)), colour: A.plate, finish: PLATE, size: 0.0145, bone: `arm${s}` })),
      ...both(s => ({ solid: carve(0.001, cap(0.03, 0.124, 0.145, 0.138, 0.045), cap(0.03, 0.3, 0.3, 0.3, -0.03)), colour: A.steel, finish: PLATE, size: 0.013, bone: `arm${s}` })),
      ...both(s => ({ solid: carve(0.001, cap(0.032, 0.126, 0.137, 0.144, -0.004), cap(0.032, 0.3, 0.3, 0.3, -0.03)), colour: A.edge, finish: EDGE, size: 0.0125, bone: `arm${s}` })),
      ...both(s => ({ solid: brick([0.3, 1.6, 0], 0.076, 0.03, 0.07, 0.002), colour: A.mark, finish: PLATE, size: 0.0115, bone: `arm${s}` })),
      ...both(s => ({ solid: fore(0.086, 0.076, 0.14, 0.86), colour: A.plate, finish: PLATE, size: 0.013, bone: `elbow${s}` })),
      ...both(s => ({ solid: fore(0.089, 0.079, 0.3, 0.4), colour: A.edge, finish: EDGE, size: 0.0115, bone: `elbow${s}` })),
      ...both(s => ({ solid: egg([0.36, 1.3, -0.072], 0.05, 0.055, 0.035), colour: A.steel, finish: PLATE, size: 0.0125, bone: `elbow${s}` })),
    ],
    legs: () => [
      ...both(s => ({ solid: carve(0.001, thigh(0.134, 0.112, 0.16, 0.82), egg([-0.02, 0.86, 0], 0.075, 0.4, 0.3)), colour: A.plate, finish: PLATE, size: 0.0145, bone: `leg${s}` })),
      ...both(s => ({ solid: carve(0.001, thigh(0.137, 0.115, 0.5, 0.58), egg([-0.02, 0.86, 0], 0.08, 0.4, 0.3)), colour: A.edge, finish: EDGE, size: 0.0125, bone: `leg${s}` })),
      ...both(s => ({ solid: melt(0.006, brick([0.235, 0.975, 0], 0.045, 0.15, 0.19, 0.008), brick([0.248, 0.9, 0], 0.04, 0.09, 0.15, 0.008)), colour: A.plate, finish: PLATE, size: 0.0135, bone: `leg${s}` })),
      ...both(s => ({ solid: limb([0.262, 0.955, 0], [0.275, 0.955, 0], 0.038, 0.034), colour: A.steel, finish: BARE, size: 0.011, bone: `leg${s}` })),
      ...both(s => ({ solid: melt(0.01, brick([0.113, 0.552, 0.112], 0.125, 0.13, 0.05, 0.012, 0.04), brick([0.113, 0.62, 0.118], 0.1, 0.05, 0.04, 0.006, -0.3)), colour: A.plate, finish: PLATE, size: 0.0125, bone: `knee${s}` })),
      ...both(s => ({ solid: brick([0.113, 0.55, 0.14], 0.05, 0.07, 0.014, 0.002, 0.04), colour: A.mark, finish: PLATE, size: 0.0095, bone: `knee${s}` })),
      ...both(s => ({ solid: shin(0.1, 0.09, 0.16, 0.92), colour: A.plate, finish: PLATE, size: 0.014, bone: `knee${s}` })),
      ...both(s => ({ solid: shin(0.103, 0.093, 0.62, 0.7), colour: A.edge, finish: EDGE, size: 0.0125, bone: `knee${s}` })),
      ...both(s => ({ solid: cut(0.001, egg([0.133, 0.055, 0.135], 0.072, 0.066, 0.085), [0, 0.032, 0], [0, 1, 0]), colour: A.plate, finish: PLATE, size: 0.0125, bone: `foot${s}` })),
    ],
  },
  // White shells with gold edges and a gold mirror for a visor. Slim, and nothing on it is straight.
  meridian: {
    head: () => [
      { solid: egg([0, 1.853, 0.027], 0.1435, 0.135, 0.159), colour: A.gold, finish: [1, 0.07, 0, 0], size: 0.0145, bone: 'head' },
      { solid: carve(0.001, melt(0.03, egg([0, 1.857, -0.02], 0.168, 0.182, 0.184), egg([0, 1.745, 0.03], 0.136, 0.08, 0.14)), egg([0, 1.862, 0.15], 0.15, 0.1, 0.125), limb([0, 1.55, 0], [0, 1.78, 0], 0.118, 0.1)), colour: A.pearl, finish: PLATE, size: 0.0115, bone: 'head' },
      { solid: cut(0.001, cut(0.001, cut(0.001, carve(0.001, egg([0, 1.857, -0.02], 0.176, 0.191, 0.193), egg([0, 1.857, -0.02], 0.165, 0.179, 0.181)), [0.011, 0, 0], [-1, 0, 0]), [-0.011, 0, 0], [1, 0, 0]), [0, 1.9, 0], [0, 1, -0.4]), colour: A.gold, finish: GOLD, size: 0.0095, bone: 'head' },
    ],
    chest: () => [
      { solid: carve(0.001, melt(0.05, egg([0.085, 1.515, 0.085], 0.125, 0.115, 0.085), egg([-0.085, 1.515, 0.085], 0.125, 0.115, 0.085), egg([0, 1.4, 0.085], 0.115, 0.085, 0.07)), neck, ...pits, limb([0, 1.475, 0.1], [0, 1.475, 0.3], 0.036, 0.036)), colour: A.pearl, finish: PLATE, size: 0.0115, bone: 'chest' },
      { solid: carve(0.001, limb([0, 1.475, 0.12], [0, 1.475, 0.152], 0.04, 0.04), limb([0, 1.475, 0.1], [0, 1.475, 0.3], 0.028, 0.028)), colour: A.gold, finish: GOLD, size: 0.0085, bone: 'chest' },
      { solid: egg([0, 1.475, 0.14], 0.029, 0.029, 0.022), colour: A.glow, finish: GLOW, size: 0.0085, bone: 'chest' },
      { solid: carve(0.003, band(limb([0, 1.5, 0], [0, 1.9, 0], 0.195, 0.17, 0.92), [0, 1.615, 0], [0, 1, 0], [0, 1.65, 0], [0, -1, 0.2]), limb([0, 1.5, 0], [0, 1.95, 0], 0.172, 0.158, 0.92)), colour: A.gold, finish: GOLD, size: 0.0115, bone: 'chest' },
      ...[1.335, 1.29].map((y, i): L => ({ solid: carve(0.001, band(egg([0, 1.3, 0.008], 0.17 - i * 0.004, 0.19, 0.15 - i * 0.003), [0, y - 0.018, 0], [0, 1, 0], [0, y + 0.018, 0], [0, -1, 0]), brick([0, 1.3, -0.2], 0.5, 0.3, 0.29, 0.002)), colour: i ? A.gold : A.pearl, finish: i ? GOLD : PLATE, size: 0.0115, bone: 'waist' })),
    ],
    arms: () => [
      ...both(s => ({ solid: melt(0.03, cap(0.018, 0.108, 0.12, 0.124, 0.006), cut(0.001, egg([0.27, 1.6, -0.02], 0.055, 0.075, 0.1, -0.5), [0.2, 1.53, 0], [0.42, 1, 0])), colour: A.pearl, finish: PLATE, size: 0.0125, bone: `arm${s}` })),
      ...both(s => ({ solid: carve(0.001, cap(0.022, 0.111, 0.123, 0.128, 0.02), cap(0.022, 0.3, 0.3, 0.3, -0.002)), colour: A.gold, finish: GOLD, size: 0.0105, bone: `arm${s}` })),
      ...both(s => ({ solid: fore(0.073, 0.058, 0.16, 0.84), colour: A.pearl, finish: PLATE, size: 0.0125, bone: `elbow${s}` })),
      ...both(s => ({ solid: fore(0.071, 0.064, 0.82, 0.9), colour: A.gold, finish: GOLD, size: 0.0105, bone: `elbow${s}` })),
      ...both(s => ({ solid: fore(0.0765, 0.062, 0.3, 0.335), colour: A.glow, finish: GLOW, size: 0.0095, bone: `elbow${s}` })),
    ],
    legs: () => [
      ...both(s => ({ solid: carve(0.001, thigh(0.138, 0.113, 0.2, 0.86), egg([-0.02, 0.86, 0], 0.08, 0.4, 0.3)), colour: A.pearl, finish: PLATE, size: 0.014, bone: `leg${s}` })),
      ...both(s => ({ solid: carve(0.001, thigh(0.133, 0.115, 0.84, 0.9), egg([-0.02, 0.86, 0], 0.05, 0.4, 0.3)), colour: A.gold, finish: GOLD, size: 0.011, bone: `leg${s}` })),
      ...both(s => ({ solid: egg([0.113, 0.548, 0.075], 0.062, 0.075, 0.052), colour: A.gold, finish: GOLD, size: 0.0115, bone: `knee${s}` })),
      ...both(s => ({ solid: melt(0.02, shin(0.092, 0.08, 0.2, 0.9), limb([0.114, 0.42, 0.074], [0.118, 0.19, 0.05], 0.034, 0.024)), colour: A.pearl, finish: PLATE, size: 0.0125, bone: `knee${s}` })),
      ...both(s => ({ solid: limb([0.114, 0.47, -0.095], [0.118, 0.2, -0.1], 0.016, 0.012), colour: A.gold, finish: GOLD, size: 0.0095, bone: `knee${s}` })),
    ],
  },
};
/** The solids of one piece of armour. */
export const armourLayers = (id: GearId): L[] => { const o = GEAR[id]; return o.slot && o.set ? DRAW[o.set][o.slot]() : []; };
