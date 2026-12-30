// Installs the service worker, which stores every file so the game opens without a connection.
import { el } from './page.ts';
import { button } from './sheets.ts';

const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const appleTouch = () => /iPad|iPhone/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export async function setUpOffline(canSave: boolean): Promise<void> {
  const state = el('appState');
  if (!canSave) state.textContent = 'This browser is not keeping saves. Private browsing may be on.';
  void navigator.storage?.persist?.().catch(() => {});
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const say = (text: string) => { if (canSave) state.textContent = text; };
  try {
    const had = !!(await navigator.serviceWorker.getRegistration('./'))?.active; // stored by an earlier visit
    if (!had) say('Storing the game on this device...');
    const r = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    const offerUpdate = () => {
      if (!r.waiting || !had || !canSave) return;
      state.innerHTML = 'A new version is ready. ' + button('update', 'Update now');
      state.querySelector('button')!.onclick = () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        r.waiting?.postMessage('update');
      };
    };
    const watch = () => r.installing?.addEventListener('statechange', offerUpdate);
    r.addEventListener('updatefound', watch);
    watch(); // it may have been found before we started listening
    if (had) r.update().catch(() => {}); // offline, or nothing new
    // An app left open for days still hears about new versions when it comes back.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
    await navigator.serviceWorker.ready;
    say(appleTouch() && !installed()
      ? 'To install: tap Share, then Add to Home Screen. Play from that icon, because saves made here in Safari stay in Safari.'
      : 'Ready to play offline.');
    offerUpdate();
  } catch { say('The game could not be stored for offline play. Check your connection and open it again.'); }
}
