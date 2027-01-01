// Small signs that float above the buildings: what each is busy with and how long it still takes, what a site waits for, and what is ready to collect.
import { BLD, ITEMS, RES, type ItemKind } from './data.ts';
import { buildLeft, me, pace, total, type Game } from './game.ts';
import { isUpgrade, workOf } from './jobs.ts';
import { distance } from './maths.ts';
import { el, show } from './page.ts';
import { onScreen } from './hud.ts';
import { covered } from './layout.ts';
import { usedAt } from './hands.ts';
import { stock, isSite, levelOf, type Building } from './state.ts';
import { clock } from './story.ts';
import { WEAR, broken, dustOf, harmOf, mendPace } from './wear.ts';
import { symbol } from './symbols.ts';
import { LEVELS } from './data.ts';
import { binShare, inBin, isMachine, rigProblem, seamOf } from './underground.ts';

const MANY = 14, FAR = 170, NEAR = 60; // signs at once, metres a running clock shows from, and metres for what only waits
type Sign = { text: string; share?: number; item?: ItemKind; bad?: boolean; far: number };

function signOf(g: Game, b: Building): Sign | null {
  if (isSite(b)) return { text: 'Needs materials', share: total(b.fed!) / total(stock(BLD[b.kind].cost)), far: FAR };
  if (b.built < 1) return { text: clock(Math.ceil(buildLeft(g, b))), share: b.built, far: FAR };
  if (b.improving !== undefined) return { text: `Level ${levelOf(b) + 1}, ${clock(Math.ceil(b.improving / pace(g, b)))}`, share: 1 - b.improving / LEVELS[b.kind]![levelOf(b) - 1].time, far: FAR };
  if (b.mending !== undefined) return { text: `Repair, ${clock(Math.ceil(b.mending / mendPace(g, b)))}`, share: 1 - harmOf(b), far: FAR };
  if (broken(b)) return { text: 'Broken', bad: true, share: 0, far: FAR };
  const w = workOf(g, b);
  if (w.job && w.making) {
    const item = Object.keys(w.making.gives)[0] as ItemKind | undefined, more = b.jobs.length - 1;
    return w.problem ? { text: w.problem, bad: true, item, share: w.share, far: FAR } : { text: clock(Math.ceil(w.left)) + (more ? `, ${more} more` : ''), share: w.share, item: isUpgrade(w.job.make) ? undefined : item, far: FAR };
  }
  if (isMachine(b.kind)) { const kind = seamOf(b)!.kind, no = rigProblem(g, b); return inBin(b) > 0 || w.problem ? { text: no || w.problem || `${inBin(b)}`, item: kind, share: binShare(b), bad: !!w.problem && !no, far: w.problem ? FAR : NEAR } : null; }
  if (harmOf(b) >= WEAR.slow) return { text: 'Damaged', bad: true, share: 1 - harmOf(b), far: NEAR };
  if (b.kind === 'solar' && dustOf(b) > 0.5) return { text: 'Covered in sand', bad: true, far: NEAR };
  if (b.jobs.length) return { text: w.problem, bad: true, far: FAR };
  const ready = b.tray && ITEMS.filter(k => b.tray![k] > 0 && !usedAt(b.kind, k)).sort((p, q) => b.tray![q] - b.tray![p])[0];
  return ready ? { text: `${b.tray![ready]} ready`, item: ready, far: NEAR } : null;
}

type Shown = { box: HTMLElement; wide: number; b: Building | null; key: string };
const signs: Shown[] = [];
let wait = 0;
/** Call every frame. What the signs say changes a few times a second; where they hang, every frame. on: false hides them all. */
export function showTimers(g: Game | null, on: boolean, d: number): void {
  const home = el('timers');
  show(home, on && !!g);
  if (!g || !on) return;
  if ((wait -= d) <= 0) {
    wait = 0.25;
    const p = me(g), skip = g.use?.building ?? -1; // the line in the world already says it
    const all = g.s.buildings.filter(b => b.id !== skip && distance(b, p) < FAR).map(b => ({ b, far: distance(b, p), sign: signOf(g, b) })).filter(o => o.sign && o.far < o.sign.far).sort((a, b) => a.far - b.far).slice(0, MANY);
    while (signs.length < all.length) { const box = document.createElement('div'); box.innerHTML = '<em></em><b></b><i></i>'; home.append(box); signs.push({ box, wide: 0, b: null, key: '' }); }
    signs.forEach((s, i) => {
      const o = all[i];
      s.b = o?.b ?? null;
      show(s.box, !!o);
      if (!o) return;
      const { text, share, item, bad } = o.sign!, key = `${item}|${bad}|${share === undefined}`;
      if (key !== s.key) { s.key = key; s.wide = 0; s.box.children[0].innerHTML = item ? symbol(item) : ''; s.box.className = [bad ? 'bad' : '', share === undefined ? 'plain' : '', item ? '' : 'bare'].join(' '); if (item) s.box.title = RES[item].name; }
      if (s.box.children[1].textContent !== text) { s.box.children[1].textContent = text; s.wide = 0; }
      s.wide ||= s.box.offsetWidth;
      if (share !== undefined) (s.box.children[2] as HTMLElement).style.setProperty('--share', share.toFixed(3));
    });
  }
  for (const { box, b, wide } of signs) if (b) {
    const at = onScreen(b, Math.max(2.5, BLD[b.kind].height * Math.max(0.2, b.built)) + 1.6), x = (at.x + 1) / 2 * innerWidth, y = (1 - at.y) / 2 * innerHeight, seen = at.ahead && Math.abs(at.x) < 1.05 && at.y > -1.05 && !covered(x - wide / 2, y - 38, x + wide / 2, y);
    box.style.opacity = seen ? '1' : '0';
    if (seen) box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}
