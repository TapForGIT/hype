// Permet à l'appli de fonctionner sans réseau (salle de sport sans 4G).
// Change le numéro de version quand tu modifies index.html.
const CACHE = "muscu-ppl-v68";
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
