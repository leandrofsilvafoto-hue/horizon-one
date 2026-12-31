// The crew's night. A stand-in until the sleeping branch is merged: its file replaces this one.
import { sunHeight, type Game } from './game.ts';
import { isPowered } from './power.ts';

/** It is night, and there is somewhere to sleep. */
export const crewAsleep = (g: Game): boolean => sunHeight(g.s) < 0 && g.s.buildings.some(b => b.kind === 'habitat' && isPowered(g, b));
