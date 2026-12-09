/* Paie Juste v3 : appli « Mon espace » utilisable hors ligne. Aucune donnée de fiche n'est mise en cache (seulement l'appli). */
const V = "pj-v3-8";
const COEUR = ["/app", "/css/app3.css", "/js/v3/app3.js", "/js/v3/store.js", "/js/v3/chain.js", "/js/v3/pointage.js", "/js/v3/lot.js", "/js/v3/zip.js", "/js/v3/pdfpage.js",
  "/js/v3/bulletin.js", "/js/v3/controles.js", "/js/v3/sources.js", "/js/v3/missions.js", "/js/v3/explication.js", "/js/v3/ticket.js", "/js/v3/comptes.js", "/js/v3/contrat-parse.js", "/js/fiche.js", "/js/engine.js", "/manifest.webmanifest", "/icons/icon-192.png",
  "/vendor/pdfjs/pdf.min.mjs", "/vendor/pdfjs/pdf.worker.min.mjs"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(COEUR)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // le service de lecture n'est jamais mis en cache
  e.respondWith(fetch(e.request).then((r) => { if (r.ok && COEUR.includes(u.pathname)) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("/app"))));
});
