// The skills page of the commander menu: level and experience, one tree for each branch, and the button that learns a skill.
import { openCommander } from './commander.ts';
import { DEEDS } from './deeds.ts';
import { handTool, type Game } from './game.ts';
import { piecesOn } from './gear.ts';
import { act, facts, item, meter, openSheet } from './sheets.ts';
import { BRANCHES, SKILLS, SKILL_IDS, forget, has, learn, learnProblem, pointsAt, pointsLeft, rankOf, xpOf, type Branch, type SkillId } from './skills.ts';
import { setStage } from './stage.ts';
import type { State } from './state.ts';
import { tree, type TreeNode } from './tree.ts';
import { primaryOf, sidearmOf } from './weapons.ts';

const ICONS: Record<Branch, string> = { mining: 'tool', endurance: 'Oxygen', survival: 'Health', combat: 'Fire', engineering: 'Open' };
const points = (n: number) => `${n} skill point${n === 1 ? '' : 's'}`;
const inBranch = (b: Branch) => SKILL_IDS.filter(id => SKILLS[id].branch === b);

/** The switch between the two pages of the commander, and how far the commander is. */
export function rankPanel(s: State, page: 'gear' | 'skills'): string {
  const { level, into, of } = rankOf(s), left = pointsLeft(s);
  return `<div class="rank"><div class="pick"><button data-id="page:gear" aria-pressed="${page === 'gear'}">Equipment</button><button data-id="page:skills" aria-pressed="${page === 'skills'}">Skills${left ? `<em class="count">${left}</em>` : ''}</button></div>`
    + meter(`Level ${level}`, `${into}/${of} XP`, into / of) + '</div>';
}

const node = (s: State, id: SkillId): TreeNode => {
  const k = SKILLS[id], no = learnProblem(s, id), parent = !k.needs || has(s, k.needs), early = !!k.level && rankOf(s).level < k.level;
  return { id, name: k.name, note: has(s, id) ? 'Learned' : early ? `Level ${k.level}` : parent ? points(k.cost).replace('skill ', '') : k.note, needs: k.needs, state: has(s, id) ? 'have' : !no ? 'ready' : parent && !early ? 'open' : 'shut' };
};
/** The skill to look at first: one that can be learned now, or else the first that is missing. */
const first = (s: State, b: Branch): SkillId => inBranch(b).find(id => !learnProblem(s, id)) ?? inBranch(b).find(id => !has(s, id)) ?? inBranch(b)[0];

let last: Branch = 'mining', sure = false;
export function openSkills(g: Game, branch: Branch = last, seen: SkillId = first(g.s, branch)): void {
  const s = g.s, k = SKILLS[seen], no = learnProblem(s, seen), { level, into, of } = rankOf(s), left = pointsLeft(s), by = s.skills?.by ?? {};
  last = branch;
  const list = (Object.keys(BRANCHES) as Branch[]).map(b => { const all = inBranch(b), got = all.filter(id => has(s, id)).length, can = all.some(id => !learnProblem(s, id)); return item(b, `<i class="gem" data-is="${ICONS[b]}"></i>`, BRANCHES[b].name, `${got} of ${all.length} learned`, b === branch, can); }).join('');
  const names = [...new Set([...DEEDS.map(d => d.name), ...Object.keys(by)])].filter(n => by[n]).sort((a, b) => by[b] - by[a]);
  const next = pointsAt(level + 1) - pointsAt(level);
  const detail = `<h3>${k.name}</h3><p>${k.text}</p>` + facts(['Costs', points(k.cost)], ...(k.level ? [['Commander level', String(k.level)] as [string, string]] : []), ...(k.needs ? [['Comes after', SKILLS[k.needs].name] as [string, string]] : []), ['You have', points(left)])
    + act('learn', !no, no || `Learn for ${points(k.cost)}`)
    + `<h4>Your experience</h4><p>Everything you do out here gives XP. ${of - into} more and you reach level ${level + 1}, with ${points(next)}.</p>`
    + facts(...names.map((n): [string, string] => [n, `${Math.round(by[n])} XP`]), ['In all', `${Math.round(xpOf(s))} XP`])
    + (s.skills?.has.length ? `<button class="big again" data-id="forget">${sure ? 'Yes, forget every skill' : 'Choose again'}</button><p class="hint">${sure ? 'You get all your points back, and uranium and iridium are closed until you learn them again.' : 'Gives all your points back, as often as you like.'}</p>` : '');
  const roomy = innerWidth > 600; // a phone shows the tree without the suit, so that it and the words fit together
  if (roomy) setStage('commander', { tool: handTool(s), primary: primaryOf(g), sidearm: sidearmOf(g), armour: piecesOn(s) });
  openSheet('Commander', rankPanel(s, 'skills') + `<div class="deck grown skills"><div class="side">${rankPanel(s, 'skills')}<div class="list">${list}</div></div><div class="mid">${roomy ? '<div class="window"></div>' : ''}<p class="hint">${BRANCHES[branch].about} ${left ? `You have ${points(left)} to spend.` : 'No points to spend right now.'}</p>${tree(inBranch(branch).map(id => node(s, id)), seen)}</div><div class="side detail">${detail}</div></div>`, id => {
    const asked = sure;
    sure = false;
    if (id === 'page:gear') return openCommander(g);
    if (id === 'page:skills') return openSkills(g, branch, seen);
    if (id === 'learn') { if (!learn(g, seen)) g.events.push({ type: 'sound', name: 'craft' }, { type: 'save' }); return openSkills(g, branch, seen); }
    if (id === 'forget') { if (asked) { forget(g); g.events.push({ type: 'save' }); } else sure = true; return openSkills(g, branch, seen); }
    const to = id.slice(4);
    if (to in BRANCHES) openSkills(g, to as Branch); else openSkills(g, branch, to as SkillId);
  }, () => { sure = false; }, 'commander');
}
