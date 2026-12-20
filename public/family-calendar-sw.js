/* global self */
const familyUrl = "/tools/family-calendar";
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("push", (event) => {
  // Keep the lock-screen text generic and do not trust URL payloads.
  event.waitUntil(self.registration.showNotification("Calendario familiar", {
    body: "Hay algo pendiente de coordinar esta semana.",
    tag: "family-sunday",
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const target = clients.find((client) => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && url.pathname === familyUrl;
    });
    if (target) return target.focus();
    return self.clients.openWindow(familyUrl);
  })());
});
