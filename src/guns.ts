// The shapes of the four weapons and of the practice drones. In a gun's own space the barrel points along +z, up is +y, and the right hand closes around 0, 0, 0.
import type { WeaponId } from './data.ts';
import { LOOK } from './look.ts';
import { around, ball, box, decal, hoop, housing, lit, model, tube, type Decal, type Model, type Part, type Spot } from './models.ts';
import { prism, strut } from './structures.ts';

const { PI } = Math, C = LOOK.model, A = LOOK.accent;
/** A side view cut out of plate. Points are [forward, up]. */
const plate = (points: [number, number][], wide: number, colour: string, x = 0, edge = 0.004): Part => prism(points, wide, edge, colour, x, 0, 0, 0, -PI / 2, 0);
const along = (r: number, from: number, to: number, y: number, colour: string, sides = 12, x = 0): Part => tube(r, r, to - from, sides, colour, x, y, (from + to) / 2, PI / 2);
/** Slots cut into both sides. */
const slots = (n: number, from: number, step: number, y: number, x: number, long = 0.03, high = 0.012): Part[] => Array.from({ length: n }, (_, i) => [-1, 1].map(s => box(0.004, high, long, C.tyre, s * x, y, from + i * step))).flat();
const grip = (z = 0): Part[] => [plate([[z - 0.038, 0.03], [z + 0.03, 0.03], [z + 0.008, -0.088], [z - 0.052, -0.08]], 0.034, C.dark), plate([[z + 0.026, 0.028], [z + 0.095, 0.028], [z + 0.095, 0.02], [z + 0.075, -0.016], [z + 0.018, -0.022], [z + 0.016, -0.014], [z + 0.068, -0.008], [z + 0.085, 0.02], [z + 0.026, 0.02]], 0.01, C.dark, 0, 0)];
const mark = (text: string, w: number, z: number, y: number, x: number, colour: string = C.dark): Decal[] => [-1, 1].map(s => decal(text, w, w * 0.24, [s * (x + 0.002), y, z], 0, s * PI / 2, colour));

type Gun = { parts: () => Part[]; decals?: () => Decal[]; muzzle: Spot; fore: Spot };
/** muzzle: where the shot leaves. fore: where the left hand holds it. */
export const GUNS: Record<WeaponId, Gun> = {
  pistol: {
    muzzle: [0, 0.062, 0.2], fore: [0.02, -0.03, 0.005],
    parts: () => [
      ...grip(), plate([[-0.06, 0.03], [-0.068, 0.045], [0.15, 0.045], [0.15, 0.02], [0.1, 0.014], [0.03, 0.022]], 0.03, C.dark),
      plate([[-0.07, 0.046], [-0.078, 0.084], [-0.06, 0.092], [0.12, 0.092], [0.175, 0.078], [0.175, 0.046]], 0.036, C.hull), along(0.011, 0.15, 0.2, 0.064, C.metal), plate([[0.09, 0.014], [0.15, 0.014], [0.15, 0.036], [0.09, 0.036]], 0.02, C.band),
      ...slots(4, -0.055, 0.012, 0.07, 0.019, 0.005, 0.026), box(0.008, 0.012, 0.02, C.dark, 0, 0.097, -0.05), box(0.006, 0.01, 0.01, C.dark, 0, 0.09, 0.145), lit(box(0.04, 0.005, 0.05, A, 0, 0.052, 0.08), 1.6), lit(box(0.012, 0.012, 0.004, C.airGlow, 0, 0.025, 0.152), 2.5)],
    decals: () => mark('HX2', 0.05, 0.03, 0.073, 0.019),
  },
  shotgun: {
    muzzle: [0, 0.09, 0.56], fore: [0, 0.03, 0.29],
    parts: () => [
      ...grip(), plate([[-0.07, 0.035], [-0.08, 0.075], [-0.03, 0.125], [0.19, 0.125], [0.21, 0.1], [0.21, 0.03], [0.05, 0.025]], 0.052, C.hull), plate([[-0.05, 0.03], [0.2, 0.03], [0.2, 0.05], [-0.06, 0.05]], 0.058, C.dark),
      // Stock with a hollow in it.
      plate([[-0.07, 0.06], [-0.07, 0.11], [-0.27, 0.085], [-0.27, 0.05]], 0.04, C.hull), plate([[-0.06, 0.03], [-0.05, 0.05], [-0.25, -0.02], [-0.25, -0.05]], 0.032, C.dark), plate([[-0.255, 0.09], [-0.255, -0.06], [-0.285, -0.065], [-0.285, 0.085]], 0.044, C.tyre),
      along(0.0165, 0.2, 0.56, 0.09, C.frame, 14), along(0.0165, 0.2, 0.5, 0.05, C.metal, 14), along(0.021, 0.53, 0.565, 0.09, C.dark, 14), along(0.021, 0.485, 0.505, 0.05, C.dark, 14), plate([[0.42, 0.034], [0.45, 0.034], [0.45, 0.11], [0.42, 0.11]], 0.03, C.dark),
      // The pump, ribbed.
      plate([[0.215, 0.02], [0.215, 0.068], [0.375, 0.068], [0.39, 0.05], [0.375, 0.016]], 0.058, C.band), ...slots(6, 0.24, 0.022, 0.042, 0.03, 0.009, 0.034), plate([[-0.01, 0.125], [-0.01, 0.135], [0.52, 0.112], [0.52, 0.106]], 0.012, C.dark, 0, 0),
      // Shells on the side, and a cool stripe of orange.
      ...[0, 1, 2, 3].map(i => tube(0.009, 0.009, 0.05, 8, i % 2 ? C.drill : A, 0.034, 0.088, 0.03 + i * 0.026)), box(0.004, 0.026, 0.06, C.dark, -0.028, 0.095, 0.08), lit(ball(0.005, A, 0, 0.118, 0.53), 3)],
    decals: () => mark('HX12', 0.075, 0.15, 0.09, 0.026),
  },
  rifle: {
    muzzle: [0, 0.092, 0.55], fore: [0, 0.035, 0.32],
    parts: () => [
      ...grip(), plate([[-0.1, 0.055], [-0.1, 0.115], [-0.05, 0.138], [0.24, 0.138], [0.27, 0.118], [0.27, 0.055]], 0.048, C.hull), plate([[-0.09, 0.06], [-0.07, 0.025], [0.15, 0.025], [0.18, 0.06]], 0.04, C.dark),
      plate([[0.075, 0.03], [0.14, 0.03], [0.165, -0.11], [0.105, -0.125]], 0.026, C.frame), plate([[0.095, -0.07], [0.156, -0.055], [0.159, -0.072], [0.099, -0.087]], 0.03, A, 0, 0),
      plate([[-0.1, 0.07], [-0.1, 0.112], [-0.25, 0.118], [-0.25, 0.085]], 0.034, C.hull), plate([[-0.1, 0.062], [-0.17, 0.05], [-0.25, -0.01], [-0.25, 0.03], [-0.18, 0.082]], 0.024, C.dark), plate([[-0.24, 0.124], [-0.24, -0.03], [-0.275, -0.035], [-0.275, 0.118]], 0.04, C.tyre),
      // Handguard with cooling slots, barrel and brake.
      plate([[0.255, 0.05], [0.255, 0.125], [0.43, 0.118], [0.45, 0.1], [0.44, 0.055]], 0.044, C.band), ...slots(5, 0.285, 0.032, 0.102, 0.0235, 0.02, 0.011), ...slots(5, 0.285, 0.032, 0.075, 0.0235, 0.02, 0.011), along(0.0095, 0.43, 0.55, 0.092, C.metal), along(0.016, 0.5, 0.555, 0.092, C.dark, 14),
      // Rail and sight.
      box(0.018, 0.01, 0.32, C.dark, 0, 0.142, 0.1), plate([[0.02, 0.145], [0.02, 0.19], [0.035, 0.2], [0.1, 0.2], [0.115, 0.185], [0.115, 0.145]], 0.032, C.dark), lit(box(0.02, 0.026, 0.004, C.airGlow, 0, 0.176, 0.018), 1.6), lit(box(0.051, 0.006, 0.12, A, 0, 0.122, 0.1), 1.2), box(0.008, 0.022, 0.03, C.metal, -0.028, 0.105, 0)],
    decals: () => mark('HX7', 0.07, 0.17, 0.095, 0.024),
  },
  plasma: {
    muzzle: [0, 0.09, 0.64], fore: [0, -0.005, 0.3],
    parts: () => [
      ...grip(), plate([[-0.16, 0.03], [-0.19, 0.07], [-0.19, 0.15], [-0.14, 0.185], [0.2, 0.185], [0.25, 0.15], [0.25, 0.035], [0.05, 0.022]], 0.1, C.hull, 0, 0.012), plate([[-0.14, 0.022], [0.22, 0.022], [0.22, 0.05], [-0.15, 0.05]], 0.082, C.dark),
      plate([[-0.18, 0.05], [-0.18, 0.14], [-0.29, 0.13], [-0.31, 0.11], [-0.31, 0.0], [-0.27, 0.0]], 0.05, C.dark), plate([[-0.3, 0.135], [-0.3, -0.01], [-0.33, -0.01], [-0.33, 0.13]], 0.06, C.tyre),
      // Two rails with glowing coils between them.
      ...[-1, 1].map(s => plate([[0.23, 0.05], [0.23, 0.14], [0.5, 0.13], [0.64, 0.108], [0.64, 0.076], [0.5, 0.056]], 0.018, C.hull, s * 0.052)), along(0.02, 0.24, 0.6, 0.092, C.metal, 14), ...[0.28, 0.335, 0.39, 0.445, 0.5].map(z => lit(hoop(0.034, 0.0075, C.airGlow, 0, 0.092, z, 0), 2.4)), ...[0.3075, 0.3625, 0.4175, 0.4725].map(z => hoop(0.036, 0.009, C.dark, 0, 0.092, z, 0)), hoop(0.04, 0.011, C.dark, 0, 0.092, 0.6, 0),
      // The cell on top, with its light, and a handle for the left hand.
      along(0.034, -0.1, 0.1, 0.2, C.dark, 18), lit(along(0.0355, -0.06, 0.06, 0.2, C.airGlow, 18), 1.8), ...[-0.03, 0, 0.03].map(z => hoop(0.036, 0.005, C.band, 0, 0.2, z, 0)), plate([[0.24, 0.05], [0.33, 0.05], [0.31, -0.06], [0.265, -0.06]], 0.032, C.dark),
      ...slots(4, -0.1, 0.032, 0.12, 0.051, 0.018, 0.05), box(0.104, 0.014, 0.12, A, 0, 0.068, 0.15), strut([0.05, 0.16, 0.1], [0.054, 0.12, 0.3], 0.008, C.tyre), strut([-0.05, 0.16, 0.1], [-0.054, 0.12, 0.3], 0.008, C.tyre)],
    decals: () => mark('HELIX', 0.1, 0.13, 0.125, 0.05),
  },
};
export const gunModel = (id: WeaponId): Model => model(GUNS[id].parts(), GUNS[id].decals?.() ?? []);

/** A practice drone: a white disc with a ring of vents, two arms and one bright eye. Its middle is at 0, 0, 0 and it looks along +z. */
export const droneModel = (): Model => model([
  tube(0.3, 0.36, 0.1, 24, C.hull, 0, 0.05, 0), tube(0.36, 0.24, 0.12, 24, C.dark, 0, -0.06, 0), tube(0.16, 0.24, 0.07, 18, C.band, 0, 0.13, 0), hoop(0.35, 0.016, A, 0, 0, 0),
  ...around(4, (a, x, z) => [strut([x * 0.3, 0, z * 0.3], [x * 0.56, 0.03, z * 0.56], 0.022, C.frame, 6), hoop(0.17, 0.02, C.hull, x * 0.7, 0.04, z * 0.7), tube(0.045, 0.045, 0.07, 10, C.dark, x * 0.7, 0.04, z * 0.7), ...[0, 1].map(k => box(0.31, 0.008, 0.035, C.metal, x * 0.7, 0.05, z * 0.7, 0, a + k * PI / 2, 0)), lit(ball(0.018, C.airGlow, x * 0.88, 0.04, z * 0.88), 3)], PI / 4),
  housing(0.2, 0.15, 0.14, 0.03, C.dark, 0, -0.07, 0.29), lit(ball(0.05, LOOK.shots.eye, 0, -0.07, 0.35), 5), ...[-1, 1].map(s => box(0.02, 0.2, 0.02, C.metal, s * 0.14, -0.2, 0)), ...[-1, 1].map(s => box(0.02, 0.02, 0.34, C.metal, s * 0.14, -0.3, 0)),
], [decal('@', 0.18, 0.28, [0, 0.168, 0], -PI / 2, 0, C.dark)]);
