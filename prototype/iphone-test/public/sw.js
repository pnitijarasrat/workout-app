importScripts("/db.js");
addEventListener("install", () => skipWaiting());
addEventListener("activate", e => e.waitUntil(clients.claim()));

addEventListener("push", e => {
  const m = e.data?.json() ?? {};
  // Always show something: Safari drops the subscription otherwise.
  e.waitUntil(Promise.all([
    registration.showNotification(m.title || "Test reminder", { body: m.body || "", data: { url: m.url || "/?from=classic-unknown" } }),
    db.log(`Arrived: "${m.title}", ${Math.round((Date.now() - m.due) / 1000)} s after it was due`),
  ]));
});

addEventListener("notificationclick", e => {
  e.notification.close();
  const url = e.notification.data.url;
  e.waitUntil((async () => {
    const open = (await clients.matchAll({ type: "window", includeUncontrolled: true }))[0];
    db.log(`Tap received by service worker; app ${open ? "already open" : "not open"}`);
    if (!open) return clients.openWindow(url);
    open.postMessage({ url });
    return open.focus();
  })());
});
