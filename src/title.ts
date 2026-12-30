// The title screen: the main menu, three save slots, choosing a corporation, and backups.
import { CORPS, type CorpId } from './data.ts';
import { LOOK } from './look.ts';
import { el, show } from './page.ts';
import { SLOTS, backupText, eraseSlot, readBackup, readSlots, shareBackup, writeSlot, type Slot } from './save.ts';
import { button, closeSheet, openSheet, row, story } from './sheets.ts';
import { SaveError, newState, type State } from './state.ts';
import { STEPS } from './story.ts';

type Start = (slot: number, s: State) => void;
type Screen = 'menu' | 'load' | 'corporation';
let slots: Slot[] = [];
let start: Start, preview: (corp: CorpId) => void, settings: () => void;
let corp: CorpId = 'kestrel';
let screen: Screen = 'menu';
let into = 0; // the slot a new game will go into

export function setUpTitle(onStart: Start, onPreview: (corp: CorpId) => void, onSettings: () => void): void { start = onStart; preview = onPreview; settings = onSettings; }
/** Everything but choosing a corporation happens in front of the cover. */
export const onCover = () => screen !== 'corporation';

export async function showTitle(at: Screen = 'menu'): Promise<void> {
  screen = at;
  slots = await readSlots();
  const last = latest();
  if (last >= 0) corp = slots[last].state!.corp;
  preview(corp);
  paint();
  show(el('title'), true);
}

/** The slot played most recently, or -1. */
const latest = () => slots.reduce((best, { state }, i) => state && state.savedAt > (slots[best]?.state?.savedAt ?? 0) ? i : best, -1);
const minutes = (s: State) => { const m = Math.floor(s.played / 60); return m < 60 ? `${m} min played` : `${Math.floor(m / 60)} h ${m % 60} min played`; };
const day = (s: State) => s.savedAt > 1 ? new Date(s.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const describe = (s: State) => `${CORPS[s.corp].name}. ${STEPS[s.step].title}.`;

function paint(): void {
  const last = latest(), item = (id: string, name: string, text = '') => `<button data-id="${id}"><b>${name}</b>${text}</button>`;
  el('title').dataset.screen = screen;
  el('choices').innerHTML = {
    menu: () => (last >= 0 ? item('resume', 'Continue', `${STEPS[slots[last].state!.step].title}, ${minutes(slots[last].state!)}`) : '') + item('new', 'New game') + item('load', 'Load game') + item('settings', 'Settings'),
    load: () => slots.map(({ state: s, damaged }, i) => s
      ? `<button data-slot="${i}" style="--corp:${LOOK.accent[s.corp]}"><b>0${i + 1} ${STEPS[s.step].title}</b>${CORPS[s.corp].name}<br>${[minutes(s), day(s)].filter(Boolean).join(', ')}</button>`
      : `<button data-slot="${i}"><b>0${i + 1} ${damaged ? 'Cannot be read' : 'Empty'}</b>${damaged ? 'This save is damaged. Tap for options.' : 'Start a new game here'}</button>`).join(''),
    corporation: () => (Object.keys(CORPS) as CorpId[]).map(k => `<button data-corp="${k}" style="--corp:${LOOK.accent[k]}" aria-pressed="${k === corp}"><b>${CORPS[k].name}</b>${CORPS[k].text}</button>`).join(''),
  }[screen]();
  el('titleButtons').innerHTML = { menu: '', load: button('import', 'Load a backup') + button('back', 'Back'), corporation: button('begin', 'Begin expedition', true) + button('back', 'Back') }[screen];
}
function go(to: Screen): void { screen = to; paint(); }
function choose(slot: number): void { into = slot; go('corporation'); }

el('choices').onclick = e => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.id === 'resume') { const i = latest(); return start(i, slots[i].state!); }
  if (b.dataset.id === 'new') { const free = slots.findIndex(s => !s.state && !s.damaged); return free >= 0 ? choose(free) : makeRoom(); }
  if (b.dataset.id === 'load') return go('load');
  if (b.dataset.id === 'settings') return settings();
  if (b.dataset.corp) { corp = b.dataset.corp as CorpId; preview(corp); paint(); return; }
  const i = Number(b.dataset.slot), { state, damaged } = slots[i];
  if (state) openSlot(i, state);
  else if (damaged) confirmErase(i);
  else choose(i);
};
el('titleButtons').onclick = e => {
  const id = (e.target as HTMLElement).closest('button')?.dataset.id;
  if (id === 'begin') start(into, newState(corp));
  if (id === 'back') go('menu');
  if (id === 'import') openImport();
};

/** All three slots are taken, so a new game has to replace one. Nothing is erased until the expedition begins. */
function makeRoom(): void {
  openSheet('Which game should make room?', story('All three slots are full. The one you pick is replaced when the new expedition begins, and that cannot be undone. To keep a copy, open it under Load game and save a backup first.')
    + row(...slots.map(({ state: s }, i) => button('over' + i, `Replace 0${i + 1}, ${s ? `${STEPS[s.step].title}, ${minutes(s)}` : 'damaged'}`)), button('no', 'Keep them all', true)), id => { closeSheet(); if (id !== 'no') choose(Number(id.replace('over', ''))); });
}

function openSlot(i: number, s: State): void {
  openSheet(`Slot 0${i + 1}`, story(describe(s), [minutes(s), day(s) && 'last saved ' + day(s)].filter(Boolean).join(', ') + '.')
    + row(button('continue', 'Continue', true), button('file', 'Save a backup file'), button('copy', 'Copy backup as text'), button('erase', 'Erase')), id => {
    if (id === 'continue') { closeSheet(); start(i, s); }
    if (id === 'file') void shareBackup(s, i);
    if (id === 'copy') navigator.clipboard.writeText(backupText(s)).then(() => say('copy', 'Copied'), () => say('copy', 'Copying is blocked here'));
    if (id === 'erase') confirmErase(i);
  });
}
const say = (id: string, text: string) => { const b = el('sheetBody').querySelector(`[data-id=${id}]`); if (b) b.textContent = text; };

function confirmErase(i: number): void {
  openSheet(`Erase slot 0${i + 1}?`, story('This cannot be undone. Save a backup first if you might want it back.') + row(button('yes', 'Erase it', true), button('no', 'Keep it')), async id => {
    if (id === 'yes') await eraseSlot(i).catch(() => {});
    closeSheet();
    await showTitle('load');
  });
}

function openImport(): void {
  const places = slots.map(({ state, damaged }, i) => button('put' + i, state || damaged ? `Replace slot 0${i + 1}` : `Put in slot 0${i + 1}`, !state && !damaged));
  openSheet('Load a backup', story('Choose a backup file, or paste a save as text. Saves from the first prototype work too.')
    + '<textarea aria-label="Save as text" placeholder="Paste a save here" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><input type="file" accept=".json,application/json,text/plain" class="hide">'
    + row(button('pick', 'Choose a file'), ...places) + '<p role="status"></p>', async id => {
    if (id === 'pick') return file.click();
    const i = Number(id.replace('put', ''));
    if (!(i >= 0 && i < SLOTS)) return;
    try {
      const s = readBackup(text.value), label = `Yes, replace slot 0${i + 1}`;
      const b = el('sheetBody').querySelector(`[data-id=${id}]`)!;
      if ((slots[i].state || slots[i].damaged) && b.textContent !== label) { b.textContent = label; status.textContent = `This will erase what is in slot 0${i + 1}. Tap again to go ahead.`; return; }
      await writeSlot(i, s);
      closeSheet();
      await showTitle('load');
    } catch (e) { status.textContent = e instanceof SaveError ? e.message : 'The save could not be stored on this device.'; }
  });
  const body = el('sheetBody'), text = body.querySelector('textarea')!, file = body.querySelector('input')!, status = body.querySelector<HTMLElement>('[role=status]')!;
  file.onchange = async () => { const f = file.files?.[0]; if (f) { text.value = await f.text(); status.textContent = `${f.name} is ready. Choose a slot for it.`; } };
}
