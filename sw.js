// Service worker: permite instalar la app y abrirla aunque falle la conexión.
//
// Estrategia "primero la red": con internet, cada archivo se pide de nuevo al
// servidor, así cada cambio publicado llega al abrir la app (no hay que
// reinstalar nada). La copia guardada solo se usa si no hay conexión.
// Los datos (Supabase) nunca pasan por aquí: siempre van directo a la base.

const CACHE = "aridos-v2";
const PRECARGA = [
  "./",
  "index.html",
  "css/estilos.css",
  "js/config.js",
  "js/productos.js",
  "js/competencia.js",
  "js/datos.js",
  "js/app.js",
  "manifest.webmanifest",
  "iconos/icono-192-v2.png",
  "iconos/icono-512-v2.png",
  "iconos/favicon-32-v2.png",
];
// Librerías externas que también conviene tener guardadas.
const EXTERNOS = ["https://cdn.jsdelivr.net/", "https://cdn.sheetjs.com/"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECARGA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const nombre of await caches.keys()) if (nombre !== CACHE) await caches.delete(nombre);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const propio = url.origin === self.location.origin;
  if (!propio && !EXTERNOS.some((x) => req.url.startsWith(x))) return;   // Supabase y otros: sin tocar

  e.respondWith((async () => {
    try {
      const resp = await fetch(req, propio ? { cache: "no-cache" } : undefined);
      if (resp.ok) {
        const copia = resp.clone();
        caches.open(CACHE).then((c) => c.put(req, copia));
      }
      return resp;
    } catch (err) {
      const guardada = await caches.match(req, { ignoreSearch: propio });
      if (guardada) return guardada;
      if (req.mode === "navigate") return caches.match("index.html");
      throw err;
    }
  })());
});
