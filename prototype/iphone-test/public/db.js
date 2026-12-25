// Shared by the page and the service worker.
self.db = {
  open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open("iphone-test", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("log", { autoIncrement: true }); r.result.createObjectStore("kv"); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  },
  async run(store, mode, fn) {
    const d = await db.open();
    try {
      return await new Promise((ok, no) => {
        setTimeout(() => no(new Error("IndexedDB did not answer in 3 s")), 3000); // WebKit bug 315804
        const t = d.transaction(store, mode), r = fn(t.objectStore(store));
        t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
      });
    } finally { d.close(); }
  },
  log: text => db.run("log", "readwrite", s => s.add({ at: Date.now(), text })).catch(() => {}),
  logs: () => db.run("log", "readonly", s => s.getAll()),
  get: k => db.run("kv", "readonly", s => s.get(k)),
  set: (k, v) => db.run("kv", "readwrite", s => s.put(v, k)),
};
