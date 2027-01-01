// The missions: several can be open at once, and the player follows one of them on the screen. No drawing here.
// Foundation, the main one, is the list of steps in story.ts. The others are lists of chapters in files of their own: add one to MISSIONS and it works everywhere.
import type { Game } from './game.ts';
import { me } from './game.ts';
import { mineAt } from './mines.ts';
import type { Point } from './maths.ts';
import { STEPS, currentStep, lookingFor, stepNumber, stepWait } from './story.ts';
import { ENCOUNTERS } from './encounters.ts';
import { EXPLORATION } from './exploration.ts';

/** One thing to do. Much like a step of the story, and only its own file needs to know what it is about. */
export type MissionStep = {
  /** Kept in saves, so never rename it. */
  id: string;
  title: string;
  text: string;
  /** What Control says when this step begins. */
  radio?: string;
  done: (g: Game) => boolean;
  /** Where the marker points, or null for no marker. */
  where: (g: Game) => Point | null;
  /** 'Iron 3/10, Glass 1/4' becomes bars. Anything else is shown as words, and '' is nothing. */
  progress: (g: Game) => string;
  /** Metres around where() in which to look, when the exact place is not known. The map shows it as a circle. */
  around?: (g: Game) => number;
  /** Seconds left when there is nothing to do but wait, or null. */
  wait?: (g: Game) => number | null;
};
export type Mission = {
  /** Kept in saves, so never rename it. */
  id: string;
  /** Missions of one kind stand together on the missions page. */
  kind: 'explore' | 'encounter';
  title: string;
  about: string;
  /** It starts by itself as soon as this is true, and never closes again. */
  opens: (g: Game) => boolean;
  /** What has to happen first, for the page, while it is closed. */
  after: string;
  steps: MissionStep[];
  /** What Control says at the end. */
  end: string;
  /** What finishing it changed for the player, in a sentence. finished(s, id) is how the rules ask for it. */
  reward: string;
  /** Called once, when it is finished. */
  finish?: (g: Game) => void;
};

/** In the order they stand on the page. */
export const MISSIONS: Mission[] = [...EXPLORATION, ...ENCOUNTERS];
export const FOUNDATION = 'foundation';

const DONE = 'done';
const missionOf = (id: string | undefined): Mission | null => MISSIONS.find(m => m.id === id) ?? null;
export type Standing = 'closed' | 'open' | 'done';
export function standing(g: Game, m: Mission): Standing { const at = g.s.missions?.at[m.id]; return at === undefined ? 'closed' : at === DONE ? 'done' : 'open'; }
/** The step a mission is at, or null when it is closed or done. */
export const stepOf = (g: Game, m: Mission): MissionStep | null => m.steps.find(o => o.id === g.s.missions?.at[m.id]) ?? null;
/** Is this exact step what an open mission is waiting for? */
export const isAt = (g: Game, mission: string, step: string): boolean => g.s.missions?.at[mission] === step;
/** The mission on the screen, or null for Foundation. Once Foundation has nothing left to do, the first open one takes its place. */
export function followed(g: Game): Mission | null {
  const m = missionOf(g.s.missions?.follow);
  return m && stepOf(g, m) ? m : g.s.step === 'home' ? MISSIONS.find(o => stepOf(g, o)) ?? null : null;
}
/** Show this mission on the screen. */
export function follow(g: Game, id: string): void {
  const all = g.s.missions ??= { at: {} };
  if (id === FOUNDATION) delete all.follow; else all.follow = id;
  g.events.push({ type: 'save' });
}

/** Everything the screen needs about what to do next, whichever mission that is from. */
export type Aim = { key: string; label: string; title: string; text: string; progress: string; missing: ReturnType<typeof lookingFor>; around: number };
/** What to do at a step, and where to look while the exact place is not known. */
export const wordsFor = (g: Game, o: MissionStep): string => o.text + (o.around?.(g) ? ' It is somewhere inside the circle on the map. Scan tells you which way.' : '');
export function aimNow(g: Game): Aim {
  const m = followed(g), step = m && stepOf(g, m);
  if (m && step) return { key: `${m.id}.${step.id}${step.around?.(g) ? '?' : ''}`, label: `${m.title} ${m.steps.indexOf(step) + 1}/${m.steps.length}`, title: step.title, text: wordsFor(g, step), progress: step.progress(g), missing: null, around: step.around?.(g) ?? 0 };
  const o = currentStep(g.s);
  return { key: o.id, label: `Foundation ${stepNumber(g.s) + 1}/${STEPS.length}`, title: o.title, text: o.text, progress: o.progress(g), missing: lookingFor(g), around: 0 };
}
/** Where to go next, or null. Down in a mine that is the way out. */
export function goalOf(g: Game): Point | null {
  const below = mineAt(me(g)), m = followed(g);
  if (below) return { x: below.middle, z: 1 };
  return (m ? stepOf(g, m)! : currentStep(g.s)).where(g);
}
/** Seconds left on what is followed when there is nothing to do but wait, or null. */
export const waitOf = (g: Game): number | null => { const m = followed(g); return m ? stepOf(g, m)!.wait?.(g) ?? null : stepWait(g); };

/** Open what can be opened, and move on whatever is done. */
export function runMissions(g: Game): void {
  for (const m of MISSIONS) {
    const now = standing(g, m);
    if (now === 'done' || (now === 'closed' && !m.opens(g))) continue;
    if (now === 'closed') {
      (g.s.missions ??= { at: {} }).at[m.id] = m.steps[0].id;
      g.events.push({ type: 'toast', text: `New mission: ${m.title}`, time: 6 }, { type: 'sound', name: 'online' });
      say(g, m.steps[0].radio);
      continue; // one thing at a time, so that nothing it says is lost
    }
    const step = stepOf(g, m);
    if (step && !step.done(g)) continue;
    let i = m.steps.indexOf(step!) + 1; // 0 for a step that is no longer in the list
    while (i < m.steps.length && m.steps[i].done(g)) i++;
    const all = g.s.missions!, next = m.steps[i];
    all.at[m.id] = next?.id ?? DONE;
    if (next) { say(g, next.radio); continue; }
    if (all.follow === m.id) delete all.follow;
    m.finish?.(g);
    say(g, m.end);
    g.events.push({ type: 'toast', text: `Mission complete: ${m.title}. ${m.reward}`, time: 9 }, { type: 'sound', name: 'online' });
  }
}
function say(g: Game, text: string | undefined): void { if (text) g.events.push({ type: 'radio', text }); g.events.push({ type: 'save' }); }
