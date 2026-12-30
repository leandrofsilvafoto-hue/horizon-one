// The title screen: the main menu, three save slots, and backups.
import { helixEmblem } from './helix.ts';
import { el, show } from './page.ts';
import { SLOTS, backupText, eraseSlot, readBackup, readSlots, shareBackup, writeSlot, type Slot } from './save.ts';
import { button, closeSheet, openSheet, row, story } from './sheets.ts';
import { SaveError, newState, type State } from './state.ts';
import { currentStep } from './story.ts';

type Start = (slot: number, s: State) => void;
type Screen = 'menu' | 'load';
let slots: Slot[] = [];
let start: Start, clear: () => void, settings: () => void;
let screen: Screen = 'menu';

export function setUpTitle(onStart: Start, onClear: () => void, onSettings: () => void): void { start = onStart; clear = onClear; settings = onSettings; }

export async function showTitle(at: Screen = 'menu'): Promise<void> {
  screen = at;
  slots = await readSlots();
  clear();
  el('maker').innerHTML = helixEmblem('cut') + '<b>HELIX</b>';
  paint();
  show(el('title'), true);
}

/** The slot played most recently, or -1. */
const latest = () => slots.reduce((best, { state }, i) => state && state.savedAt > (slots[best]?.state?.savedAt ?? 0) ? i : best, -1);
const minutes = (s: State) => { const m = Math.floor(s.played / 60); return m < 60 ? `${m} min played` : `${Math.floor(m / 60)} h ${m % 60} min played`; };
const day = (s: State) => s.savedAt > 1 ? new Date(s.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';

function paint(): void {
  const last = latest(), item = (id: string, name: string, text = '') => `<button data-id="${id}"><b>${name}</b>${text}</button>`;
  el('title').dataset.screen = screen;
  el('choices').innerHTML = {
    menu: () => (last >= 0 ? item('resume', 'Continue', `${currentStep(slots[last].state!).title}, ${minutes(slots[last].state!)}`) : '') + item('new', 'New game') + item('load', 'Load game') + item('settings', 'Settings'),
    load: () => slots.map(({ state: s, damaged }, i) => s
      ? `<button data-slot="${i}" class="used"><b>0${i + 1} ${currentStep(s).title}</b>${[minutes(s), day(s)].filter(Boolean).join(', ')}</button>`
      : `<button data-slot="${i}"><b>0${i + 1} ${damaged ? 'Cannot be read' : 'Empty'}</b>${damaged ? 'This save is damaged. Tap for options.' : 'Start a new game here'}</button>`).join(''),
  }[screen]();
  el('titleButtons').innerHTML = { menu: '', load: button('import', 'Load a backup') + button('back', 'Back') }[screen];
}
function go(to: Screen): void { screen = to; paint(); }
const begin = (slot: number) => start(slot, newState('helix'));

el('choices').onclick = e => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.id === 'resume') { const i = latest(); return start(i, slots[i].state!); }
  if (b.dataset.id === 'new') { const free = slots.findIndex(s => !s.state && !s.damaged); return free >= 0 ? begin(free) : makeRoom(); }
  if (b.dataset.id === 'load') return go('load');
  if (b.dataset.id === 'settings') return settings();
  const i = Number(b.dataset.slot), { state, damaged } = slots[i];
  if (state) openSlot(i, state);
  else if (damaged) confirmErase(i);
  else begin(i);
};
el('titleButtons').onclick = e => {
  const id = (e.target as HTMLElement).closest('button')?.dataset.id;
  if (id === 'back') go('menu');
  if (id === 'import') openImport();
};

/** All three slots are taken, so a new game has to replace one. It takes two taps. */
function makeRoom(): void {
  openSheet('Which game should make room?', story('All three slots are full, so a new game replaces one of them. That cannot be undone. To keep a copy, open it under Load game and save a backup first.')
    + row(...slots.map(({ state: s }, i) => button('over' + i, `Replace 0${i + 1}, ${s ? `${currentStep(s).title}, ${minutes(s)}` : 'damaged'}`)), button('no', 'Keep them all', true)), id => {
    if (id === 'no') return closeSheet();
    const i = Number(id.replace('over', '')), sure = `Yes, erase 0${i + 1} and start`;
    if (el('sheetBody').querySelector(`[data-id=${id}]`)!.textContent !== sure) return say(id, sure);
    closeSheet();
    begin(i);
  });
}

function openSlot(i: number, s: State): void {
  openSheet(`Slot 0${i + 1}`, story(currentStep(s).title + '.', [minutes(s), day(s) && 'last saved ' + day(s)].filter(Boolean).join(', ') + '.')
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
