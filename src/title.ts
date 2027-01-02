// The title screen: the main menu, loading a game, and managing the saved ones.
import { helixEmblem } from './helix.ts';
import { el, show } from './page.ts';
import { addSaves, allBackupText, backupText, eraseSaves, newKey, readBackup, readSaves, shareBackup, writeSave, type Saved } from './save.ts';
import { button, closeSheet, facts, item, openSheet, row, story } from './sheets.ts';
import { rankOf } from './skills.ts';
import { NAME_LENGTH, SaveError, newState, type State } from './state.ts';
import { currentStep } from './story.ts';

type Start = (id: number, s: State) => void;
type Screen = 'menu' | 'load';
let saves: Saved[] = [];
let start: Start, clear: () => void, settings: () => void;
let screen: Screen = 'menu';

export function setUpTitle(onStart: Start, onClear: () => void, onSettings: () => void): void { start = onStart; clear = onClear; settings = onSettings; }

export async function showTitle(at: Screen = 'menu'): Promise<void> {
  screen = at;
  saves = await readSaves();
  clear();
  el('maker').innerHTML = helixEmblem('cut') + '<b>HELIX</b>';
  paint();
  show(el('title'), true);
}

/** A name can be anything, also from a backup somebody else made, so it never goes into the page as it is. */
const safe = (text: string) => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const plainName = (o: Saved) => o.state?.name || `Game ${o.id + 1}`;
const nameOf = (o: Saved) => safe(plainName(o));
const minutes = (s: State) => { const m = Math.floor(s.played / 60); return m < 60 ? `${m} min played` : `${Math.floor(m / 60)} h ${m % 60} min played`; };
const day = (s: State) => s.savedAt > 1 ? new Date(s.savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const last = () => saves.find(o => o.state);

function paint(): void {
  const o = last(), line = (id: string, name: string, text = '') => `<button data-id="${id}"><b>${name}</b>${text}</button>`;
  el('title').dataset.screen = screen;
  el('choices').innerHTML = {
    menu: () => (o ? line('resume', 'Continue', `${nameOf(o)}, ${minutes(o.state!)}`) : '') + line('new', 'New game') + line('load', 'Load game') + (saves.length ? line('manage', 'Manage saves') : '') + line('settings', 'Settings'),
    load: () => saves.map(o => `<button data-save="${o.id}" class="${o.state ? 'used' : ''}"><b>${nameOf(o)}</b>${o.state ? currentStep(o.state).title + '<br>' + [minutes(o.state), day(o.state)].filter(Boolean).join(', ') : 'This save is damaged. Tap for options.'}</button>`).join('') || '<p>No saved games yet.</p>',
  }[screen]();
  el('titleButtons').innerHTML = { menu: '', load: button('import', 'Load a backup') + button('back', 'Back') }[screen];
}
function go(to: Screen): void { screen = to; paint(); }

el('choices').onclick = e => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.id === 'resume') { const o = last()!; return start(o.id, o.state!); }
  if (b.dataset.id === 'new') return start(newKey(), newState('helix'));
  if (b.dataset.id === 'load') return go('load');
  if (b.dataset.id === 'manage') return manage();
  if (b.dataset.id === 'settings') return settings();
  const o = saves.find(o => o.id === Number(b.dataset.save))!;
  if (o.state) start(o.id, o.state); else manage(o.id);
};
el('titleButtons').onclick = e => {
  const id = (e.target as HTMLElement).closest('button')?.dataset.id;
  if (id === 'back') go('menu');
  if (id === 'import') openImport();
};

/* ---------- Managing the saved games ---------- */

type Asking = '' | 'rename' | 'over' | 'delete' | 'all';

/** The saves on one side, and what can be done with the chosen one on the other. asking: the question that stands there instead. */
function manage(id = saves[0]?.id, asking: Asking = '', problem = ''): void {
  const o = saves.find(o => o.id === id) ?? saves[0];
  if (!o) { closeSheet(); return go('menu'); }
  const s = o.state, name = nameOf(o), many = saves.length, no = button('no', 'Cancel');
  const page = {
    '': () => `<h3>${name}</h3>` + (s
      ? facts(['Objective', currentStep(s).title], ['Time played', minutes(s).replace(' played', '')], ['Commander level', String(rankOf(s).level)], ['Buildings', String(s.buildings.length)], ['Crew', String(s.crew)], ['Last saved', day(s) || 'Not yet'])
        + row(button('play', 'Play', true), button('rename', 'Rename'), button('file', 'Save a backup file'), button('copy', 'Copy backup as text')) + `<div class="row apart">${risky('over', 'Start over')}${risky('delete', 'Delete')}</div>`
      : '<p>This save is damaged and cannot be opened.</p>' + row(risky('delete', 'Delete'))),
    rename: () => `<h3>Rename ${name}</h3><input class="typed" aria-label="Name" maxlength="${NAME_LENGTH}" autocomplete="off" spellcheck="false" enterkeyhint="done">` + row(button('named', 'Save the name', true), no),
    over: () => `<h3>Start ${name} over?</h3><p>You land on the planet again with nothing built. Everything in this game is lost, and that cannot be undone. Your other games stay as they are.</p>` + row(no, button('overYes', 'Erase it and start over', true)),
    delete: () => `<h3>Delete ${name}?</h3><p>That cannot be undone. Save a backup first if you might want it back.</p>` + row(no, button('deleteYes', 'Delete it', true)),
    all: () => `<h3>Delete ${many === 1 ? 'your only save' : `all ${many} saves`}?</h3><p>Every game on this device is erased, and that cannot be undone. Your settings stay.</p>` + row(no, button('allYes', 'Delete everything', true)),
  }[asking]();
  const list = saves.map(a => item('' + a.id, '', nameOf(a), a.state ? [minutes(a.state), day(a.state)].filter(Boolean).join(', ') : 'Damaged', a === o && asking !== 'all', false)).join('');
  openSheet('Manage saves', `<div class="pair saves"><div>${list}${row(button('import', 'Load a backup'), button('fileAll', 'Back up all saves'), risky('all', 'Delete all saves'))}</div><div class="chosen">${page}<p role="status">${problem}</p></div></div>`, tap => {
    if (tap.startsWith('see:')) { manage(Number(tap.slice(4))); return reveal(); }
    if (tap === 'no') return manage(o.id);
    if (tap === 'rename' || tap === 'over' || tap === 'delete' || tap === 'all') { manage(o.id, tap); return reveal(); }
    if (tap === 'import') return openImport();
    if (tap === 'fileAll') return void shareBackup(allBackupText(saves.filter(a => a.state).sort((a, b) => a.id - b.id).map(a => ({ ...a.state!, name: plainName(a) }))), 'all saves');
    if (tap === 'deleteYes') return void change(() => eraseSaves([o.id]));
    if (tap === 'allYes') return void change(() => eraseSaves(saves.map(a => a.id)));
    if (!s) return;
    if (tap === 'play') { closeSheet(); start(o.id, s); }
    if (tap === 'named') return void change(() => writeSave(o.id, { ...s, name: typed()!.value.trim() || undefined }), o.id);
    if (tap === 'overYes') {
      // Written at once, so that the old game is gone even if the app is closed during the landing.
      const fresh: State = { ...newState('helix'), name: s.name };
      return void change(() => writeSave(o.id, fresh), o.id).then(ok => { if (ok) { closeSheet(); start(o.id, fresh); } });
    }
    if (tap === 'file') void shareBackup(backupText(s), plainName(o));
    if (tap === 'copy') navigator.clipboard.writeText(backupText(s)).then(() => say('copy', 'Copied'), () => say('copy', 'Copying is blocked here'));
  });
  const box = typed();
  if (box) { box.value = plainName(o); box.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') el('sheetBody').querySelector<HTMLElement>('[data-id=named]')!.click(); }; box.focus(); box.select(); }
}
const risky = (id: string, text: string) => `<button data-id="${id}" class="risky">${text}</button>`;
const typed = () => el('sheetBody').querySelector<HTMLInputElement>('.typed');
/** On a narrow screen the chosen save stands below the list. */
const reveal = () => el('sheetBody').querySelector('.chosen')?.scrollIntoView({ block: innerWidth < 640 ? 'start' : 'nearest', behavior: 'smooth' });
const say = (id: string, text: string) => { const b = el('sheetBody').querySelector(`[data-id=${id}]`); if (b) b.textContent = text; };

/** Change what is stored, then show what is there now. Returns false if the device would not do it. */
async function change(what: () => Promise<void>, stay?: number): Promise<boolean> {
  try { await what(); } catch { manage(stay, '', 'That did not work on this device. Nothing was changed.'); return false; }
  saves = await readSaves();
  paint();
  manage(stay);
  return true;
}

function openImport(): void {
  openSheet('Load a backup', story('Choose a backup file, or paste a save as text. One file can hold all your games. What is in it is added to your saved games and replaces nothing.')
    + '<textarea aria-label="Save as text" placeholder="Paste a save here" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><input type="file" accept=".json,application/json,text/plain" class="hide">'
    + row(button('pick', 'Choose a file'), button('add', 'Add to my saves', true)) + '<p role="status"></p>', async id => {
    if (id === 'pick') return file.click();
    if (id !== 'add') return;
    try {
      await addSaves(readBackup(text.value));
      closeSheet();
      await showTitle('load');
    } catch (e) { status.textContent = e instanceof SaveError ? e.message : 'The save could not be stored on this device.'; }
  });
  const body = el('sheetBody'), text = body.querySelector('textarea')!, file = body.querySelector('input')!, status = body.querySelector<HTMLElement>('[role=status]')!;
  file.onchange = async () => { const f = file.files?.[0]; if (f) { text.value = await f.text(); status.textContent = `${f.name} is ready. Tap Add to my saves.`; } };
}
