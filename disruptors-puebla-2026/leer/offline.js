const cacheName = 'hadox-disruptors-reader-v2';
const readerUrl = new URL('./', self.location.href).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(readerUrl)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate' || new URL(event.request.url).pathname !== new URL(readerUrl).pathname) return;
  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(event.request);
    } catch {
      return (await (await caches.open(cacheName)).match(readerUrl)) ?? Response.error();
    }
    if (response.ok) {
      try {
        await (await caches.open(cacheName)).put(readerUrl, response.clone());
      } catch {}
    }
    return response;
  })());
});
