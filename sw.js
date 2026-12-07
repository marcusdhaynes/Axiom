const SCOPE = new URL(self.registration.scope);
const PREFIX = 'axiom-web-v3:' + encodeURIComponent(SCOPE.href) + ':';
const key = PREFIX + 'AXIOM_BUILD_ID';
const files = ['./', './index.html', './app.js', './codec.mjs', './jpeg-engine.mjs',
  './manifest.webmanifest', './icon.svg'].map(path => new URL(path, SCOPE).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(key).then(cache => cache.addAll(files)));
  // Activate normally so an open compression session is not taken over.
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(name => name.startsWith(PREFIX) && name !== key)
    .map(name => caches.delete(name)))));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !files.includes(request.url)) return;
  event.respondWith(fetch(request, { cache: 'no-cache' }).catch(async error => {
    const stored = await (await caches.open(key)).match(request);
    if (stored) return stored;
    throw error;
  }));
});
