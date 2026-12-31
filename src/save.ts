// Three save slots and the settings, kept on the device in IndexedDB. Backups are plain JSON files.
import { readSave, type State } from './state.ts';

export const SLOTS = 3;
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

export type Slot = { state: State | null; damaged: boolean };
export async function readSlots(): Promise<Slot[]> {
  const slots: Slot[] = [];
  for (let i = 0; i < SLOTS; i++) {
    let raw: unknown = null;
    try { raw = db && await finished(db.transaction('slots').objectStore('slots').get(i)); } catch { /* shown as empty */ }
    try { slots.push({ state: raw ? readSave(raw) : null, damaged: false }); } catch { slots.push({ state: null, damaged: true }); }
  }
  return slots;
}
export const writeSlot = (slot: number, s: State) => write('slots', store => store.put(s, slot));
export const eraseSlot = (slot: number) => write('slots', store => store.delete(slot));

export async function readSettings(): Promise<Settings> {
  let saved: Partial<Settings> = {};
  try { saved = (db && await finished(db.transaction('settings').objectStore('settings').get('all'))) || {}; } catch { /* use the defaults */ }
  return { muted: false, music: true, showFps: false, stores: true, ...saved };
}
export const writeSettings = (s: Settings) => write('settings', store => store.put({ ...s }, 'all')).catch(() => {});

/** Tracks on the ground, kept beside the save. played ties them to that save, so another game in the same slot never gets them. */
export const writeTracks = (slot: number, played: number, tracks: unknown) => write('settings', store => store.put({ played, tracks }, 'tracks' + slot)).catch(() => {});
export async function readTracks(slot: number, played: number): Promise<any> {
  try { const kept: any = db && await finished(db.transaction('settings').objectStore('settings').get('tracks' + slot)); return kept?.played === played ? kept.tracks : null; } catch { return null; }
}

/* ---------- Backups ---------- */

export const backupText = (s: State) => JSON.stringify(s);
export function readBackup(text: string): State {
  let raw: unknown = null;
  try { raw = JSON.parse(text); } catch { /* readSave explains */ }
  const s = readSave(raw);
  s.savedAt ||= 1; // never replay the landing for an imported game
  return s;
}

/** Offer the backup through the share sheet on iPad, or as a download elsewhere. */
export async function shareBackup(s: State, slot: number): Promise<void> {
  const file = new File([backupText(s)], `horizon-one-slot-${slot + 1}.json`, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
