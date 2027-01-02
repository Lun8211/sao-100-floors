// Cache only the assets needed by the local single-player floor.
const shellCacheName = 'floor-084-v1.6.0';
const dependencyCacheName = 'floor-084-dependencies-v1';
const legacyCacheName = 'floor-084-v1.0.0';
const local = new URL('./', self.location.href);
const sharedLogin = new URL('../../shared/link-start-login.js', local);
const shell = [
  './', './index.html', './floor.css', './runtime/index.js',
  './runtime/floor.config.js', './runtime/topology.js', './runtime/environment.js',
  './runtime/kitbash-zones.js', './runtime/combat-ai.js', './runtime/controls-camera.js',
  './runtime/hud-audio.js', './runtime/ring-city.js', './runtime/guidance.js', './runtime/vfx.js', './runtime/city-life.js', './runtime/props.js', './runtime/crown-hall.js', './runtime/sky-weather.js', './runtime/cast.js',
  './models/props/wooden_crate_02.glb', './models/props/Barrel_01.glb', './models/props/barrel_stove.glb', './models/props/metal_tool_chest.glb', './models/props/wooden_barrels_01.glb', './models/props/hanging_industrial_lamp.glb',
  './textures/dark_iron_diff.webp', './textures/dark_iron_rough.webp', './textures/cobble_diff.webp', './textures/cobble_rough.webp', sharedLogin.href,
];

function isDependency(url) {
  return url.origin === 'https://cdn.jsdelivr.net' &&
    /^\/npm\/(?:three@0\.187\.0\/|@dimforge\/rapier3d-compat@0\.21\.0\/)/.test(url.pathname);
}

self.addEventListener('install', event => {
  // Let the previous worker serve its own version until its last client closes.
  event.waitUntil(caches.open(shellCacheName).then(cache => cache.addAll(shell)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    if (names.includes(legacyCacheName)) {
      const legacy = await caches.open(legacyCacheName);
      const dependencies = await caches.open(dependencyCacheName);
      for (const request of await legacy.keys()) {
        if (!isDependency(new URL(request.url)) || await dependencies.match(request)) continue;
        const response = await legacy.match(request);
        if (response) await dependencies.put(request, response);
      }
    }
    await Promise.all(names.filter(name =>
      name.startsWith('floor-084-v') && name !== shellCacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const own = url.href.startsWith(local.href) || url.href === sharedLogin.href;
  const dependency = isDependency(url);
  if (!own && !dependency) return;
  event.respondWith((async () => {
    const cache = await caches.open(dependency ? dependencyCacheName : shellCacheName);
    const key = request.mode === 'navigate' ? new URL('./index.html', local).href : request;
    const existing = await cache.match(key);
    if (existing) return existing;
    const response = await fetch(request);
    // Floor files outside the shell list (and locally served copies of the
    // dependencies) are kept too, so a reload works offline after one visit.
    if (response.ok && (response.type === 'basic' || dependency)) await cache.put(key, response.clone());
    return response;
  })());
});

// The first visit can load before this worker controls the page; the page then
// sends the URLs it loaded so they are cached without waiting for a second visit.
async function warm(urls) {
  for (const href of urls) {
    let url;
    try { url = new URL(href); } catch { continue; }
    const own = url.href.startsWith(local.href) || url.href === sharedLogin.href;
    const dependency = isDependency(url);
    if (!own && !dependency) continue;
    url.hash = '';
    const cache = await caches.open(dependency ? dependencyCacheName : shellCacheName);
    if (await cache.match(url.href)) continue;
    try {
      const response = await fetch(url.href);
      if (response.ok) await cache.put(url.href, response);
    } catch { /* offline or blocked: try again on a later visit */ }
  }
}

self.addEventListener('message', event => {
  if (event.data?.type === 'floor-084-warm-cache' && Array.isArray(event.data.urls)) {
    event.waitUntil(warm(event.data.urls.slice(0, 400)));
  }
});
