// 網頁外殼離線快取。試算表與天氣請求不經手（由程式存在 localStorage）。
const CACHE = 'okinawa-shell-v3';
const SHELL = ['./', './index.html', './style.css', './app.js', './config.js', './data.js', './views.js',
  './map.js', './weather.js', './print.html', './print.css', './print.js', './print-view.js', './manifest.json', './icon.svg', './tests/fixtures.js'];
const LIBS = ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await cache.addAll(LIBS).catch(() => {}); // 地圖抓不到不影響其他功能
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('okinawa-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// 先抓網路讓更新能生效；4 秒沒回應或失敗就用快取
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const controller = new AbortController(); // 舊手機沒有 AbortSignal.timeout
    setTimeout(() => controller.abort(), 4000);
    const res = await fetch(request.url, { cache: 'no-cache', signal: controller.signal });
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (error) {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request.url, res.clone()); // 安裝時沒抓到的，之後補存
  return res;
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  if (LIBS.includes(request.url)) e.respondWith(cacheFirst(request));
  else if (new URL(request.url).origin === location.origin) e.respondWith(networkFirst(request));
});
