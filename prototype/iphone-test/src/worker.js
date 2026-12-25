// THROWAWAY (issue #11): schedules Web Push messages. No accounts, no secrets to set up:
// the VAPID key pair is created on first use and stays in the Durable Object.
import { DurableObject } from "cloudflare:workers";
import { encrypt, newVapid, vapidHeader } from "./push.js";

const MAX_PENDING = 30;
const MAX_DELAY = 3 * 24 * 3600e3;
const KEEP = 60;
const json = (data, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.SENDER.get(env.SENDER.idFromName("only")).fetch(req);
  },
};

// Only Apple's push service, so this public address can't be used to call anything else.
// EXTRA_PUSH_ORIGIN is set only by the local check.
function allowed(endpoint, env) {
  try {
    const u = new URL(endpoint);
    return (u.protocol === "https:" && u.hostname.endsWith(".push.apple.com")) || (!!env.EXTRA_PUSH_ORIGIN && u.origin === env.EXTRA_PUSH_ORIGIN);
  } catch { return false; }
}

export class Sender extends DurableObject {
  async vapid() {
    let v = await this.ctx.storage.get("vapid");
    if (!v) { v = await newVapid(); await this.ctx.storage.put("vapid", v); }
    return v;
  }
  async jobs() { return [...(await this.ctx.storage.list({ prefix: "job:" })).values()]; }

  async fetch(req) {
    const url = new URL(req.url), route = req.method + " " + url.pathname;
    if (route === "GET /api/key") return json({ key: (await this.vapid()).publicKey });
    if (route === "GET /api/jobs")
      return json((await this.jobs()).map(({ id, style, title, due, sentAt, status }) => ({ id, style, title, due, sentAt, status })));
    if (route === "POST /api/schedule") {
      const b = await req.json().catch(() => null), s = b?.subscription;
      if (!s?.keys?.p256dh || !s.keys.auth || !allowed(s.endpoint, this.env)) return json({ error: "Not an Apple push subscription" }, 400);
      if (!["classic", "declarative"].includes(b.style) || !(b.inMs >= 0 && b.inMs <= MAX_DELAY)) return json({ error: "Bad style or delay" }, 400);
      const jobs = await this.jobs();
      if (jobs.filter(j => !j.sentAt).length >= MAX_PENDING) return json({ error: "Too many waiting" }, 429);
      const due = Date.now() + b.inMs;
      const job = {
        id: crypto.randomUUID().slice(0, 8), style: b.style, due, origin: url.origin,
        title: String(b.title).slice(0, 80), body: String(b.body).slice(0, 160),
        subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
      };
      await this.ctx.storage.put(key(job), job);
      const done = jobs.filter(j => j.sentAt);
      for (const j of done.slice(0, Math.max(0, done.length - KEEP))) await this.ctx.storage.delete(key(j));
      await this.arm();
      return json({ id: job.id, due });
    }
    return json({ error: "Not found" }, 404);
  }

  async arm() {
    const next = Math.min(...(await this.jobs()).filter(j => !j.sentAt).map(j => j.due));
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
  }

  async alarm() {
    for (const job of (await this.jobs()).filter(j => !j.sentAt && j.due <= Date.now())) {
      job.sentAt = Date.now();
      job.status = await this.send(job).catch(e => "error: " + e.message);
      console.log("push", job.id, job.style, job.status, "late ms", job.sentAt - job.due);
      await this.ctx.storage.put(key(job), job);
    }
    await this.arm();
  }

  async send({ id, style, title, body, due, origin, subscription }) {
    const url = `${origin}/?from=${style}-${id}`;
    const message = style === "declarative"
      ? { web_push: 8030, notification: { title, body, navigate: url, silent: false } }
      : { id, title, body, due, url };
    const headers = {
      "content-encoding": "aes128gcm",
      "content-type": style === "declarative" ? "application/notification+json" : "application/json",
      ttl: "14400", urgency: "high",
      authorization: await vapidHeader(subscription.endpoint, await this.vapid(), origin),
    };
    const res = await fetch(subscription.endpoint, { method: "POST", headers, body: await encrypt(JSON.stringify(message), subscription.keys) });
    return `${res.status} ${(await res.text()).slice(0, 120)}`.trim();
  }
}

const key = j => `job:${String(j.due).padStart(15, "0")}:${j.id}`;
