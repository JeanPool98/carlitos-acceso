// Service worker: la app funciona sin conexión después de la primera visita.
const VERSION = 'carlitos-acceso-v3';
const ARCHIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'app/estilos.css',
  'app/js/main.js',
  'app/js/estado.js',
  'app/js/banco.js',
  'app/js/ui.js',
  'app/js/juegos.js',
  'app/fuentes/instrument-sans.woff2',
  'app/fuentes/instrument-serif.woff2',
  'app/iconos/icono.svg',
  'app/iconos/icono-180.png',
  'app/iconos/icono-192.png',
  'app/iconos/icono-512.png',
  'datos/preguntas.json',
  'datos/examenes.json',
];

self.addEventListener('install', (ev) => {
  // cache: 'reload' evita copiar archivos viejos de la caché HTTP al instalar una versión nueva.
  ev.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== 'GET' || url.origin !== location.origin) return;

  // El banco se actualiza en segundo plano: se sirve lo guardado y se refresca para la próxima vez.
  if (url.pathname.includes('/datos/')) {
    ev.respondWith(caches.open(VERSION).then(async (c) => {
      const guardado = await c.match(ev.request);
      const red = fetch(ev.request).then((r) => { if (r.ok) c.put(ev.request, r.clone()); return r; }).catch(() => guardado);
      return guardado || red;
    }));
    return;
  }

  // Resto: primero la caché; si no está, red y se guarda.
  ev.respondWith(
    caches.match(ev.request, { ignoreSearch: true }).then((guardado) => guardado || fetch(ev.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(ev.request, copia)); }
      return r;
    }).catch(() => (ev.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
