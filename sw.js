// Service worker: keeps the app's own files on the phone, so the app opens
// without internet. The coffee data (the sheet's CSV) is never kept here: the
// app downloads it fresh every time and saves its own copy on the device.
//
// On every deploy, raise VERSION by one (and VERSION in js/version.js). The
// phones then download the new files the next time the app is opened, switch
// to them, and delete the old copy.

const VERSION = 1;
const PREFIX = 'coffee-app-v';
const CACHE = PREFIX + VERSION;

// Everything the app needs to start (the self-tests check that nothing is missing).
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'css/app.css',
  'js/app.js',
  'js/atlas.js',
  'js/countries.js',
  'js/csv.js',
  'js/data.js',
  'js/filters.js',
  'js/format.js',
  'js/hero.js',
  'js/router.js',
  'js/search.js',
  'js/sorting.js',
  'js/text.js',
  'js/ui.js',
  'js/ui-atlas.js',
  'js/ui-filtry.js',
  'js/ui-kawa.js',
  'js/ui-kawy.js',
  'js/ui-kraj.js',
  'js/ui-pull.js',
  'js/ui-settings.js',
  'js/ui-setup.js',
  'js/ui-sheet.js',
  'js/ui-szukaj.js',
  'js/ui-toast.js',
  'js/version.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload': straight from the server, never an older copy from the browser's own cache.
    await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
    // Take over at once; the app then reloads itself once to show the new version.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // Other sites (the sheet's CSV on docs.google.com) always go straight to the internet.
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request, { ignoreSearch: true });
    return saved || fetch(request);
  })());
});
