// Stores every file of one version of the game. The build fills in VERSION and FILES.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const PREFIX = 'horizon-one-';
const CACHE = PREFIX + VERSION;

// The names in assets change with their contents, so a copy the browser already has is the right one and need not be fetched twice.
async function store() {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async file => {
    const answer = await fetch(file, { cache: file.startsWith('./assets/') ? 'default' : 'reload' });
    if (!answer.ok) throw new Error('Could not fetch ' + file);
    // Safari refuses to open a page from a stored answer that was redirected, so store a clean copy.
    await cache.put(file, answer.redirected ? new Response(await answer.blob(), { headers: answer.headers }) : answer);
  }));
}
async function answer(request) {
  const cache = await caches.open(CACHE);
  return await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true, ignoreVary: true }) || fetch(request);
}

self.addEventListener('install', e => e.waitUntil(store()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(answer(e.request));
});
