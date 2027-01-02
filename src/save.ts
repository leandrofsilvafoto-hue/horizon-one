// The saved games and the settings, kept on the device in IndexedDB. Backups are plain JSON files.
import { readSave, type State } from './state.ts';

export type Settings = { muted: boolean; music: boolean; showFps: boolean; stores: boolean };

let db: IDBDatabase | null = null;
const finished = <R>(r: IDBRequest<R>) => new Promise<R>((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });

/** Returns false if this browser will not keep saves, for example in private browsing. */
export async function openSaves(): Promise<boolean> {
  try {
    const open = indexedDB.open('horizon-one', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('slots'); open.result.createObjectStore('settings'); };
    db = await finished(open);
    // iPadOS can drop the connection in the background. Reopen it on the next write.
    db.onclose = () => { db = null; };
    db.onversionchange = () => { db?.close(); db = null; };
    return true;
  } catch { return false; }
}

async function write(store: string, change: (s: IDBObjectStore) => void): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    if (!db && !await openSaves()) throw new Error('Saving is not available');
    try {
      const t = db!.transaction(store, 'readwrite');
      change(t.objectStore(store));
      return await new Promise((ok, fail) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => fail(t.error); });
    } catch (e) { db = null; if (attempt) throw e; }
  }
}

/** One saved game. id: its key in the store, which never changes. Damaged: state is null. */
export type Saved = { id: number; state: State | null };
/** Every saved game, the one played last first. */
export async function readSaves(): Promise<Saved[]> {
  let keys: number[] = [], raws: unknown[] = [];
  freeKey = Date.now(); // if reading fails, a new game must not land on top of one that is there
  for (let attempt = 0; ; attempt++) {
    try {
      if (!db && !await openSaves()) return [];
      const store = db!.transaction('slots').objectStore('slots');
      [keys, raws] = await Promise.all([finished(store.getAllKeys()), finished(store.getAll())]) as [number[], unknown[]];
      break;
    } catch { db = null; if (attempt) return []; }
  }
  freeKey = Math.max(-1, ...keys) + 1;
  return keys.map((id, i) => { try { return { id, state: readSave(raws[i]) }; } catch { return { id, state: null }; } })
    .sort((a, b) => (b.state?.savedAt ?? -1) - (a.state?.savedAt ?? -1) || b.id - a.id);
}
let freeKey = 0;
/** Where a new game goes: a place of its own. Ask after readSaves. */
export const newKey = (): number => freeKey;
export const writeSave = (id: number, s: State) => write('slots', store => store.put(s, id));
/** Put these beside the saves that are there: all of them, or none if it goes wrong. */
export const addSaves = (all: State[]) => write('slots', store => all.forEach((s, i) => store.put(s, freeKey + i)));
export async function eraseSaves(ids: number[]): Promise<void> {
  await write('slots', store => ids.forEach(id => store.delete(id)));
  await write('settings', store => ids.forEach(id => store.delete('tracks' + id))).catch(() => {});
}

export async function readSettings(): Promise<Settings> {
  let saved: Partial<Settings> = {};
  try { saved = (db && await finished(db.transaction('settings').objectStore('settings').get('all'))) || {}; } catch { /* use the defaults */ }
  return { muted: false, music: true, showFps: false, stores: true, ...saved };
}
export const writeSettings = (s: Settings) => write('settings', store => store.put({ ...s }, 'all')).catch(() => {});

/** Tracks on the ground, kept beside the save. played ties them to that save, so another game in the same place never gets them. */
export const writeTracks = (id: number, played: number, tracks: unknown) => write('settings', store => store.put({ played, tracks }, 'tracks' + id)).catch(() => {});
export async function readTracks(id: number, played: number): Promise<any> {
  try { const kept: any = db && await finished(db.transaction('settings').objectStore('settings').get('tracks' + id)); return kept?.played === played ? kept.tracks : null; } catch { return null; }
}

/* ---------- Backups ---------- */

export const backupText = (s: State) => JSON.stringify(s);
/** Every game in one file, to move them to another device or home screen icon. */
export const allBackupText = (all: State[]) => JSON.stringify({ horizonOne: 'saves', saves: all });
/** The games in a backup: one, or all that a file of every game holds. */
export function readBackup(text: string): State[] {
  let raw: any = null;
  try { raw = JSON.parse(text); } catch { /* readSave explains */ }
  const all = (raw?.horizonOne === 'saves' && Array.isArray(raw.saves) && raw.saves.length ? raw.saves : [raw]).map(readSave) as State[];
  for (const s of all) s.savedAt ||= 1; // never replay the landing for an imported game
  return all;
}

/** Offer the backup through the share sheet on iPad, or as a download elsewhere. */
export async function shareBackup(text: string, name: string): Promise<void> {
  const file = new File([text], `horizon-one-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'save'}.json`, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
