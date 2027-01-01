/* Lipishala — offline support (service worker, shared by every language)
 *
 * On install, only the core shell files are downloaded into the cache. Language packs are cached
 * lazily on first use and proactively when the page sends a 'cache-languages' message with the
 * learner's chosen language ids, so unused packs aren't downloaded up front.
 * Requests are served cache-first (no background re-fetch on cache hits), keyed without query
 * strings so ?lang=… or cache-busting params never create duplicate entries.
 *
 * Version lives in languages/index.js (SCRIPT_STUDIO_VERSION). After editing a language pack or
 * core file, bump SCRIPT_STUDIO_VERSION so browsers re-install this worker and clear old caches.
 */
importScripts('./languages/index.js');

const CACHE_VERSION = self.SCRIPT_STUDIO_VERSION;
const CACHE_NAME = `script-studio-v${CACHE_VERSION}`;
const CORE_ASSETS = [
  './index.html', // every page navigation (including './') is served from this entry
  './core/styles.css',
  './core/phonemes.js',
  './core/translit.js',
  './core/loader.js',
  './core/scribble-pad.js',
  './core/app.js',
  './languages/index.js',
  './fonts/fonts.css',
  './manifest-dark.webmanifest',
  './manifest-light.webmanifest',
  './icons/dark/icon.svg',
  './icons/dark/icon-192.png',
  './icons/dark/icon-512.png',
  './icons/dark/icon-maskable-512.png',
  './icons/light/icon.svg',
  './icons/light/icon-192.png',
  './icons/light/icon-512.png',
  './icons/light/icon-maskable-512.png',
];
const LANGS = self.SCRIPT_STUDIO_LANGUAGES || [];
const LANG_BY_ID = new Map(LANGS.map((lang) => [lang.id, lang]));
// Cache names used by older builds, declared by each pack (e.g. the earlier Malayalam-only app)
const LEGACY_CACHE_PREFIXES = LANGS.flatMap((lang) => lang.legacyCaches || []);
// Resolved to full URLs and de-duplicated (addAll() rejects duplicates)
const toUrls = (paths) => [...new Set(paths.map((p) => {
  const u = new URL(p, self.location);
  u.search = '';
  return u.href;
}))];
const PRECACHE_ASSETS = toUrls(CORE_ASSETS);

function languageAssets(ids) {
  const files = ids.flatMap((id) => {
    const lang = LANG_BY_ID.get(id);
    if (!lang) return [];
    return [
      ...(lang.scripts || []),
      ...(lang.translit ? [lang.translit] : []),
      ...(lang.styles || []),
      ...(lang.assets || []),
    ].map((file) => `./languages/${lang.id}/${file}`);
  });
  return toUrls(files);
}

// Lightweight cache for transliteration-only scripts (script.js + optionally that script's own fonts)
function translitAssets(ids, includeFonts = true) {
  const files = ids.flatMap((id) => {
    const lang = LANG_BY_ID.get(id);
    if (!lang) return [];
    return [
      ...(lang.translit ? [lang.translit] : []),
      ...(includeFonts && lang.translitFonts ? lang.translitFonts : []),
    ].map((file) => `./languages/${lang.id}/${file}`);
  });
  return toUrls(files);
}

async function cacheMissing(urls) {
  if (!urls.length) return { total: 0, failed: 0 };
  const cache = await caches.open(CACHE_NAME);
  const results = await Promise.allSettled(urls.map(async (url) => {
    if (await cache.match(url)) return;
    const res = await fetch(url);
    if (!res || res.status !== 200 || res.type !== 'basic') {
      throw new Error(`Could not cache ${url}`);
    }
    await cache.put(url, res);
  }));
  const failed = results.filter((r) => r.status === 'rejected').length;
  return { total: urls.length, failed };
}

// Download the core shell up front; activate the new version without waiting for old tabs to close
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Delete this app's older caches, including those of older builds listed by the language packs
self.addEventListener('activate', (event) => {
  const ours = (k) => k.startsWith('script-studio-') || LEGACY_CACHE_PREFIXES.some((p) => k.startsWith(p));
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ours(k) && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Proactively cache the learner's chosen language pack(s) or transliteration scripts for offline use
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || !Array.isArray(data.ids)) return;
  if (data.type !== 'cache-languages' && data.type !== 'cache-translit') return;
  const port = event.ports && event.ports[0];
  const urls = data.type === 'cache-translit'
    ? translitAssets(data.ids, data.includeFonts !== false)
    : languageAssets(data.ids);
  event.waitUntil(
    cacheMissing(urls)
      .then((summary) => {
        if (port) port.postMessage({ type: `${data.type}-done`, ...summary });
      })
      .catch(() => {
        if (port) port.postMessage({ type: `${data.type}-done`, total: 0, failed: 1 });
      })
  );
});

// Cache-first for same-origin GET requests; assets are versioned via CACHE_VERSION
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // only handle the app's own files
  const isPage = req.mode === 'navigate';
  const cacheKey = isPage ? './index.html' : url.origin + url.pathname; // strip query strings

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const res = await fetch(req);
      const cacheable = res && res.status === 200 && res.type === 'basic' && !(isPage && res.redirected);
      if (cacheable) {
        try { await cache.put(cacheKey, res.clone()); } catch (_) {}
      }
      return res;
    })
  );
});
