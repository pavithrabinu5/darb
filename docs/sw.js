// Offline support: cache the whole page and its data on first visit, serve from cache after that.
// Bump VERSION whenever any file below changes, so phones fetch the new copy.
const VERSION = "darb-v10";
const FILES = ["./", "index.html", "style.css", "app.js", "planner.js", "vendor/leaflet.js", "vendor/leaflet.css",
  "data/meta.json", "data/grid.bin", "data/basemap.jpg",
  "manifest.webmanifest", "icons/mark.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "fonts/alexandria.woff2"];

// skipWaiting + claim: a new version takes over on the next reload instead of waiting for every tab to close.
// cache: "reload" skips the browser's own cache, which can still hold the previous version's files for 10 minutes.
self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION)
  .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return; // check-in API goes straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});

// Trip alerts, sent by checkin/worker.js: {title, body, url, tag}.
self.addEventListener("push", (e) => {
  const n = e.data.json();
  e.waitUntil(self.registration.showNotification(n.title, { body: n.body, tag: n.tag, renotify: true, requireInteraction: true,
    icon: "icons/icon-192.png", data: n.url }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data));
});
