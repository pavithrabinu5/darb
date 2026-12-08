// Offline support: cache the whole page and its data on first visit, serve from cache after that.
// Bump VERSION whenever any file below changes, so phones fetch the new copy.
const VERSION = "darb-v1";
const FILES = ["./", "index.html", "style.css", "app.js", "planner.js", "vendor/leaflet.js", "vendor/leaflet.css",
  "data/meta.json", "data/grid.bin", "data/basemap.jpg"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES))));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))));
self.addEventListener("fetch", (e) => e.respondWith(
  caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request))));
