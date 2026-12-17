// Permite abrir la aplicación sin conexión y bloquea cualquier envío a otros sitios.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const url = new URL(request.url);

  // Candado de privacidad: solo se permite leer archivos de la propia aplicación.
  if (url.origin !== self.location.origin || request.method !== "GET") {
    evento.respondWith(Response.error());
    return;
  }

  // La lista de archivos se busca primero en la red, para saber si hay versión nueva.
  if (url.pathname.endsWith("/archivos.json")) {
    evento.respondWith(
      fetch(request, { cache: "no-store" }).catch(() => caches.match(request, { ignoreSearch: true })),
    );
    return;
  }

  // Las descargas de una versión llevan «?v=» y siempre vienen de la red, nunca de la copia anterior.
  if (url.searchParams.has("v")) {
    evento.respondWith(fetch(request));
    return;
  }

  const buscada = request.mode === "navigate" ? new URL("index.html", self.registration.scope).href : request;
  evento.respondWith(
    caches.match(buscada, { ignoreSearch: true }).then((guardada) => guardada || fetch(request)),
  );
});
