// Service worker da Rclinic: só mostra notificações (não guarda páginas em cache).
// O conteúdo chega cifrado do servidor e nunca tem dados de saúde.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" ? data.title : "Rclinic";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: "pt-PT",
      data: { url: typeof data.url === "string" ? data.url : "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Só abre páginas do próprio site.
  let target = new URL("/", self.location.origin);
  try {
    const u = new URL(
      event.notification.data?.url ?? "/",
      self.location.origin,
    );
    if (u.origin === self.location.origin) target = u;
  } catch {
    /* fica a página inicial */
  }
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const c of list) {
          if (c.url.startsWith(target.href) && "focus" in c) return c.focus();
        }
        return self.clients.openWindow(target.href);
      }),
  );
});
