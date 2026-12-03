// Service worker : l'appli s'ouvre même sans réseau (les fiches viennent du cache local de Firestore).
// - Code, pages, styles : réseau d'abord (les mises à jour arrivent tout de suite), cache en secours.
// - SDK Firebase (adresses versionnées sur gstatic) : cache d'abord.
// - Contenu de jeu (données et images, sous licence) : cache d'abord, rafraîchi en arrière-plan ;
//   rangé à part (« gardiens-contenu ») pour être effacé à la déconnexion.
// Firestore et l'authentification (googleapis, /__/auth) ne passent jamais par ici.
const CODE = 'gardiens-code-v1';
const CONTENU = 'gardiens-contenu';
const GARDER = [CODE, CONTENU];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!GARDER.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const estContenu = (u) => /^\/(contenu|data)\//.test(u.pathname) || /^\/assets\/(races|monstres)\//.test(u.pathname);

async function reseauDabord(req, cache) {
  const c = await caches.open(cache);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (e) {
    const m = await c.match(req, { ignoreSearch: true });
    if (m) return m;
    if (req.mode === 'navigate') { const p = await c.match('./'); if (p) return p; }
    throw e;
  }
}
async function cacheDabord(req, cache, rafraichir) {
  const c = await caches.open(cache);
  const m = await c.match(req);
  const maj = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; });
  if (m) { if (rafraichir) maj.catch(() => {}); return m; }
  return maj;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === 'https://www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) { e.respondWith(cacheDabord(req, CODE, false)); return; }
  if (u.origin !== location.origin || u.pathname.startsWith('/__/auth')) return;
  if (req.mode === 'navigate') { e.respondWith(reseauDabord(req, CODE)); return; } // hors ligne : la page d'accueil en cache
  if (estContenu(u)) {
    // Données de jeu : le réseau d'abord (elles changent à chaque déploiement) ; images : cache d'abord
    e.respondWith(u.pathname.endsWith('.json') ? reseauDabord(req, CONTENU) : cacheDabord(req, CONTENU, true));
    return;
  }
  e.respondWith(reseauDabord(req, CODE));
});
