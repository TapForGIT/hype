// Permet à l'appli de fonctionner sans réseau (salle de sport sans 4G).
// Change le numéro de version quand tu modifies index.html.
const CACHE = "muscu-ppl-v77";
const FILES = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./fiches.js", "./exo3d.js", "./three.min.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"}))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
// Réseau d'abord, en contournant le cache du navigateur (pour récupérer tout de suite tes mises à jour).
// Sans réseau : version gardée en mémoire.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  // Firebase (compte, amis, sauvegarde) : on ne s'en mêle pas, sauf les fichiers du SDK gardés en mémoire pour aller plus vite
  if (u.origin !== self.location.origin) {
    if (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/"))
      e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { const c = n.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return n; })));
    return;
  }
  e.respondWith(fetch(e.request, {cache: "no-cache"}).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html"))));
});
// Notifications HYPE (pings, demandes d'ami) envoyées par le Worker Cloudflare « hype-push »
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || "HYPE", { body: d.body || "", icon: "hype-icon-180.png", badge: "icon-192.png", tag: d.tag || undefined, silent: d.tag !== "rest", renotify: d.tag === "rest", vibrate: d.tag === "rest" ? [300, 120, 300] : undefined, data: { url: d.url || "./index.html#social" } }),
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ type: "push" })))
  ]));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./index.html#social";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    for (const c of cs) { c.postMessage({ type: "open", url }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
