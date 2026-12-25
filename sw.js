// Permet à l'appli de fonctionner sans réseau (salle de sport sans 4G).
// Change le numéro de version quand tu modifies index.html.
const CACHE = "muscu-ppl-v210";
// Décors des thèmes (lieux/) : pris quand on les voit, puis gardés d'une version à l'autre. Changer ce numéro si une de ces images change.
const LIEUX = "hype-lieux-2";
const FILES = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./fiches.js", "./exo3d.js", "./corps3d.js", "./mannequin3d.js", "./three.min.js", "./vignettes.webp", "./aliments.js", "./zxing.js", "./zxing_reader.wasm"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"}))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== LIEUX && (!k.startsWith("hype-") || k.startsWith("hype-lieux-"))).map(k => caches.delete(k))))); self.clients.claim(); });
// Copie du téléphone d'abord : l'appli s'ouvre sans attendre le réseau. Les mises à jour passent par ce fichier : le navigateur le relit à chaque
// ouverture ; si CACHE a changé, la nouvelle version complète est téléchargée derrière et sert à l'ouverture suivante.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  // Firebase (compte, amis, sauvegarde) : on ne s'en mêle pas, sauf les fichiers du SDK gardés en mémoire pour aller plus vite
  if (u.origin !== self.location.origin) {
    if (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/"))
      e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { const c = n.clone(); caches.open("hype-sdk").then(x => x.put(e.request, c)); return n; })));
    return;
  }
  if (u.pathname.includes("/lieux/")) { e.respondWith(caches.open(LIEUX).then(c => c.match(e.request).then(s => s || fetch(e.request, {cache: "no-cache"}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })))); return; }
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === "navigate" ? "./index.html" : e.request).then(saved => saved ||
    fetch(e.request, {cache: "no-cache"}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
});
// Notifications HYPE (pings, demandes d'ami) envoyées par le Worker Cloudflare « hype-push »
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || "HYPE", { body: d.body || "", icon: "hype-icon-180.png", badge: "icon-192.png", tag: d.tag || undefined, silent: false, renotify: !!d.tag, vibrate: d.tag === "rest" ? [300, 120, 300] : [200], data: { url: d.url || "./index.html#social" } }),
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ type: "push", title: d.title, body: d.body, tag: d.tag })))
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
