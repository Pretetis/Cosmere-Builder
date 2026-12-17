// ============================================================
// Service worker: deixa o site abrir sem internet e instalável no celular.
// - O "esqueleto" (HTML, CSS, JS, dados) é baixado na instalação.
// - Arquivos do próprio site: rede primeiro (guarda a cópia); sem internet, a cópia.
//   A busca pede ao servidor para conferir a versão (cache: 'no-cache'), senão o
//   navegador entrega a cópia do cache HTTP dele e o site fica com JS antigo.
// - Bibliotecas e fontes de CDN (versões fixas): guardadas na primeira vez.
// Ao mudar a lista abaixo ou o comportamento, suba CACHE_VERSION.
// Os livros em PDF e as descrições ficam no localStorage, não aqui.
// ============================================================
const CACHE_VERSION = 'v4';
const CACHE = `cosmere-builder-${CACHE_VERSION}`;

const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/data.js', 'js/renderer.js', 'js/saves.js', 'js/export.js', 'js/themed-sheet.js',
  'js/activation-icons.js', 'js/pdf-extractor.js', 'js/hemalurgy.js', 'js/goals.js',
  'js/metal-table.js', 'js/history.js', 'js/search.js', 'js/planner.js', 'js/compare.js',
  'js/expertises.js', 'js/gear.js', 'js/levelup.js', 'js/portrait-crop.js', 'js/mobile-drawer.js', 'js/app.js',
  'data/br_skills.json', 'data/br_radiant_paths.json', 'data/br_adittionais_trees.json',
  'data/br_mistborn.json', 'data/br_oaths.json',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/three@0.152.0/build/three.min.js',
  'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
];

// Hosts de terceiros que podem ficar guardados (arquivos versionados ou fontes)
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Um item que falhar não impede os outros
    await Promise.all(CORE.map(url => {
      // Arquivos do site: sempre do servidor, nunca do cache HTTP do navegador
      const fresh = url.startsWith('http') ? url : new Request(url, { cache: 'no-cache' });
      return cache.add(fresh).catch(() => {});
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('cosmere-builder-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CDN_HOSTS.includes(url.hostname)) return;

  if (!sameOrigin) {
    // CDN: versão fixa → o guardado vale para sempre
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })());
    return;
  }

  // Site: rede primeiro (sempre a versão nova quando há internet); sem rede ou
  // com rede lenta demais, usa o guardado
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // 'no-cache': o navegador confere com o servidor (304 barato quando não mudou)
    const network = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    network.catch(() => {});
    const timeout = new Promise(resolve => setTimeout(resolve, 5000, null));
    try {
      const res = await Promise.race([network, timeout]);
      if (res) return res;
    } catch (e) { /* sem rede */ }
    const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' })
      || (req.mode === 'navigate' ? await cache.match('index.html') : null);
    if (cached) return cached;
    try { return await network; } catch (e) { return Response.error(); }
  })());
});
