// The Missions tab: the main mission, the others, what each is waiting for, and everything that has been found, to read again.
import { gearName, piecesOn } from './gear.ts';
import { me, type Game } from './game.ts';
import { distance } from './maths.ts';
import { FOUNDATION, MISSIONS, follow, followed, standing, stepOf, wordsFor, type Mission } from './missions.ts';
import { PLACES, isSeen, isStudied, placeOf, type Place, type PlaceId } from './places.ts';
import { cacheOf, isEmpty, isOpened, isSpotted, supplyWords, suppliesIn, type CacheId } from './salvage.ts';
import { SITES, siteOf } from './sites.ts';
import { act, deck, facts, item, openSheet, story } from './sheets.ts';
import { setStage } from './stage.ts';
import { STEPS, currentStep, stepNumber } from './story.ts';

const KINDS: Record<Mission['kind'], string> = { explore: 'Exploration', encounter: 'Encounters' };
const LAST = 4; // finished steps of Foundation that are shown before the present one

/** One step of a mission: behind you, or the one you are at. */
const line = (title: string, text: string, now: boolean) => `<li class="${now ? 'now' : 'past'}"><b>${title}</b>${now ? `<span>${text}</span>` : ''}</li>`;
const more = (n: number) => n > 0 ? `<li class="later">${n === 1 ? 'One more step' : `${n} more steps`} after this</li>` : '';

/** see: a mission, or 'at-' and the name of a place. Missing: what the screen follows. */
export function openMissions(g: Game, see: string = followed(g)?.id ?? FOUNDATION): void {
  const on = followed(g), show = () => openMissions(g, see), at = stepNumber(g.s);
  const note = (m: Mission) => { const now = stepOf(g, m); return now ? now.title : standing(g, m) === 'done' ? 'Finished' : 'Not open yet'; };
  const found = PLACES.filter(p => isStudied(g, p.id)), opened = SITES.filter(o => isSpotted(g, o.id));
  const list = '<h4>Main mission</h4>' + item(FOUNDATION, '', 'Foundation', currentStep(g.s).title, see === FOUNDATION, !on)
    + (Object.keys(KINDS) as Mission['kind'][]).map(k => { const some = MISSIONS.filter(m => m.kind === k); return some.length ? `<h4>${KINDS[k]}</h4>` + some.map(m => item(m.id, '', m.title, note(m), see === m.id, m === on)).join('') : ''; }).join('')
    + (opened.length ? '<h4>What HELIX left here</h4>' + opened.map(o => item('cache-' + o.id, '', o.name, isOpened(g, o.id) ? isEmpty(g, o.id) ? 'Empty' : `Still inside: ${supplyWords(suppliesIn(g, o.id))}` : 'Not opened yet', see === 'cache-' + o.id, !isEmpty(g, o.id) || !isOpened(g, o.id))).join('') : '')
    + (found.length ? '<h4>What you have found</h4>' + found.map(p => item('at-' + p.id, '', p.name, MISSIONS.find(m => m.id === p.mission)!.title, see === 'at-' + p.id, false)).join('') : '');

  const place = see.startsWith('at-') ? placeOf(see.slice(3) as PlaceId) : null, m = MISSIONS.find(o => o.id === see);
  const cache = see.startsWith('cache-') ? cacheOf(g, see.slice(6) as CacheId) : null;
  let detail: string;
  if (cache) {
    setStage(`cache-${cache.id}`);
    const gear = cache.id === 'drop' ? null : siteOf(cache.id).gear;
    detail = `<h3>${cache.name}</h3>` + (isOpened(g, cache.id) ? (gear ? `<p>The ${gearName(gear)} came from here.</p>` : '') + story(...cache.log) : `<p>${cache.note}. Go there and open it.</p>`) + facts(['From you now', `${Math.round(distance(cache, me(g)))} m`]);
  } else if (place) {
    setStage(`at-${place.id}`);
    detail = `<h3>${place.name}</h3>` + story(...place.log) + facts(['From you now', `${Math.round(distance(place, me(g)))} m`]);
  } else if (m) {
    const state = standing(g, m), now = stepOf(g, m), n = now ? m.steps.indexOf(now) : state === 'done' ? m.steps.length : 0;
    // The latest thing of it that has been seen stands in the window.
    const last = PLACES.filter((p: Place) => p.mission === m.id && isSeen(g, p.id)).at(-1);
    const sent = m.id === 'drop' ? cacheOf(g, 'drop') : m.id === 'cargo' || m.id === 'meridian' ? SITES.filter(o => (o.kind === 'lander') === (m.id === 'cargo') && isSpotted(g, o.id)).at(-1) : null;
    setStage(sent ? `cache-${sent.id}` : last ? `at-${last.id}` : 'commander', { armour: piecesOn(g.s) });
    const words = now?.progress(g) ?? '';
    detail = `<h3>${m.title}</h3><p>${m.about}</p>`
      + (state === 'closed' ? `<p class="hint">${m.after}</p>` : `<ol class="steps">${m.steps.slice(0, n).map(o => line(o.title, '', false)).join('')}${now ? line(now.title, wordsFor(g, now) + (words ? ` <em>${words}.</em>` : ''), true) : ''}${now ? more(m.steps.length - n - 1) : ''}</ol>`)
      + (state === 'done' ? `<p>${m.end}</p><h4>What it changed</h4><p>${m.reward}</p>` : '')
      + (now ? act('follow', m !== on, m === on ? 'The screen follows this' : 'Follow this mission') : '');
  } else {
    setStage('ship');
    const now = currentStep(g.s), need = now.progress(g);
    detail = `<h3>Foundation</h3><p>Build the first base on Veyra, call your crew, and find out what the signal is.</p>`
      + `<ol class="steps">${at > LAST ? `<li class="later">${at - LAST} steps done before these</li>` : ''}${STEPS.slice(Math.max(0, at - LAST), at).map(o => line(o.title, '', false)).join('')}${line(now.title, now.text + (need ? ` <em>${need}.</em>` : ''), true)}${more(STEPS.length - at - 1)}</ol>`
      + act('follow', !!on && now.id !== 'home', on ? now.id === 'home' ? 'Nothing left to follow here' : 'Follow this mission' : 'The screen follows this');
  }
  openSheet('Missions', deck(list, detail), id => {
    if (id.startsWith('see:')) return openMissions(g, id.slice(4));
    if (id === 'follow') { follow(g, see); show(); }
  }, undefined, 'missions');
}
