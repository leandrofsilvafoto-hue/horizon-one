// The title screen: three save slots, choosing a corporation, and backups.
import { CORPS, type CorpId } from './data.ts';
import { LOOK } from './look.ts';
import { el, show } from './page.ts';
import { SLOTS, backupText, eraseSlot, readBackup, readSlots, shareBackup, writeSlot, type Slot } from './save.ts';
import { button, closeSheet, openSheet, row, story } from './sheets.ts';
import { SaveError, newState, type State } from './state.ts';
import { STEPS } from './story.ts';

type Start = (slot: number, s: State) => void;
let slots: Slot[] = [];
let start: Start, preview: (corp: CorpId) => void;
let corp: CorpId = 'kestrel';
let choosingFor = -1; // the slot a new game will go into, or -1 when showing slots

export function setUpTitle(onStart: Start, onPreview: (corp: CorpId) => void): void { start = onStart; preview = onPreview; }

export async function showTitle(): Promise<void> {
  choosingFor = -1;
  slots = await readSlots();
  const latest = slots.reduce<State | null>((a, b) => b.state && b.state.savedAt > (a?.savedAt ?? 0) ? b.state : a, null);
  if (latest) corp = latest.corp;
  preview(corp);
  paint();
  show(el('title'), true);
}

const minutes = (s: State) => { const m = Math.floor(s.played / 60); return m < 60 ? `${m} min played` : `${Math.floor(m / 60)} h ${m % 60} min played`; };
const day = (s: State) => s.savedAt > 1 ? new Date(s.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const describe = (s: State) => `${CORPS[s.corp].name}. ${STEPS[s.step].title}.`;

function paint(): void {
  const choosing = choosingFor >= 0;
  el('choices').innerHTML = choosing
    ? (Object.keys(CORPS) as CorpId[]).map(k => `<button data-corp="${k}" style="--corp:${LOOK.accent[k]}" aria-pressed="${k === corp}"><b>${CORPS[k].name}</b>${CORPS[k].text}</button>`).join('')
    : slots.map(({ state: s, damaged }, i) => s
      ? `<button data-slot="${i}" style="--corp:${LOOK.accent[s.corp]}"><b>0${i + 1} ${STEPS[s.step].title}</b>${CORPS[s.corp].name}<br>${[minutes(s), day(s)].filter(Boolean).join(', ')}</button>`
      : `<button data-slot="${i}"><b>0${i + 1} ${damaged ? 'Cannot be read' : 'Empty'}</b>${damaged ? 'This save is damaged. Tap for options.' : 'Start a new expedition'}</button>`).join('');
  el('titleButtons').innerHTML = choosing ? button('begin', 'Begin expedition', true) + button('back', 'Back') : button('import', 'Load a backup');
}

el('choices').onclick = e => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.corp) { corp = b.dataset.corp as CorpId; preview(corp); paint(); return; }
  const i = Number(b.dataset.slot), { state, damaged } = slots[i];
  if (state) openSlot(i, state);
  else if (damaged) confirmErase(i);
  else { choosingFor = i; paint(); }
};
el('titleButtons').onclick = e => {
  const id = (e.target as HTMLElement).closest('button')?.dataset.id;
  if (id === 'begin') start(choosingFor, newState(corp));
  if (id === 'back') { choosingFor = -1; paint(); }
  if (id === 'import') openImport();
};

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
    await showTitle();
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
      await showTitle();
    } catch (e) { status.textContent = e instanceof SaveError ? e.message : 'The save could not be stored on this device.'; }
  });
  const body = el('sheetBody'), text = body.querySelector('textarea')!, file = body.querySelector('input')!, status = body.querySelector<HTMLElement>('[role=status]')!;
  file.onchange = async () => { const f = file.files?.[0]; if (f) { text.value = await f.text(); status.textContent = `${f.name} is ready. Choose a slot for it.`; } };
}
