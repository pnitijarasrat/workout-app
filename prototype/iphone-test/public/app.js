// THROWAWAY (issue #11).
const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
const store = JSON.parse(localStorage.getItem("answers") || "{}");
const save = (k, v) => { store[k] = v; localStorage.setItem("answers", JSON.stringify(store)); };
const clock = ms => new Date(ms).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const say = (id, text) => { $("#" + id).textContent = text; };
const installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

/* ---------- questions ---------- */
const YN = ["Yes", "No"];
const CHECKS = {
  files: [["json", "Did .json export and import work?", YN], ["txt", "Did .txt export and import work? (only if .json failed)", YN]],
  reopen: ["A", "B", "C", "D"].map(m => ["reopen" + m, `After reopening: ${m} beeped`, YN]),
  shortcut: [["scClosed", "App closed: the Shortcut opened", ["This app", "Safari", "Error"]], ["scOpen", "App in background: the Shortcut opened", ["This app", "Safari", "Error"]],
    ["scList", "Only if that failed: does the Shortcuts action Open App list iPhone Test?", YN]],
  widget: [["handoff", "Prompts when sending (write their words in the note)", ["None", "First time only", "Every time"]],
    ["backLink", "Return by link came back to", ["This app", "Safari", "Stayed in Scriptable"]], ["backShortcut", "Return by Shortcut came back to", ["This app", "Safari", "Stayed elsewhere"]],
    ["redraw", "The widget showed the new snapshot number", ["Straight away", "Within 5 min", "Later", "Never"]], ["widgetTap", "Tapping the widget opened", ["This app", "Safari", "Something else"]]],
  now: [["nowClassic", "Classic arrived while locked", ["On time", "Late", "Never"]], ["nowDecl", "Declarative arrived while locked", ["On time", "Late", "Never"]]],
  night: [["nightClassic", "Night 1, classic arrived", ["On time", "Late", "Never"]], ["nightClassicTap", "Night 1, tapping it opened", ["App, \"Opened by classic\"", "App, but not that", "Nothing"]],
    ["nightDecl", "Night 2, declarative arrived", ["On time", "Late", "Never"]], ["nightDeclTap", "Night 2, tapping it opened", ["App, \"Opened by declarative\"", "App, but not that", "Nothing"]]],
  day: [["dayClassic", "25 hours: classic arrived", ["On time", "Late", "Never"]], ["dayDecl", "25 hours: declarative arrived", ["On time", "Late", "Never"]]],
  erase: [["eraseSite", "Deleting this site's data in Settings", ["Marker kept", "Marker gone", "Site not listed"]], ["eraseIcon", "Deleting and re-adding the icon", ["Marker kept", "Marker gone"]],
    ["eraseAll", "Optional: clearing all Safari data", ["Marker kept", "Marker gone", "Skipped"]]],
};
const TIMER_CHECKS = [["silent", "Silent: beep heard", YN], ["music", "Music: beep heard", YN], ["musicState", "The music", ["Kept playing", "Got quieter", "Stopped"]],
  ["locked", "Locked: alert at the end", ["On time", "Late", "Nothing"]], ["return", "Return: beep on time", YN]];
const MODES = {
  A: ["A: Default", "Web Audio with no special setting."],
  B: ["B: Playback", "Web Audio marked as playback, like a music app."],
  C: ["C: Transient", "Web Audio marked as a short alert over other audio."],
  D: ["D: Long track", "One audio track: silence, then the beeps at the end."],
  E: ["E: Push", "The server sends a notification at the end. Notifications must be allowed."],
};

function checkRow(id, question, options) {
  const box = document.createElement("div"); box.className = "check";
  const q = document.createElement("div"); q.textContent = question; box.append(q);
  for (const o of options) {
    const b = document.createElement("button"); b.textContent = o; b.setAttribute("aria-pressed", store[id] === o);
    b.onclick = () => { save(id, store[id] === o ? "" : o); for (const x of box.querySelectorAll("button")) x.setAttribute("aria-pressed", store[id] === x.textContent); };
    box.append(b);
  }
  const note = document.createElement("input"); note.type = "text"; note.placeholder = "Note (optional)"; note.setAttribute("aria-label", "Note: " + question);
  note.value = store[id + ".note"] || ""; note.oninput = () => save(id + ".note", note.value);
  box.append(note); return box;
}
for (const el of all("[data-checks]")) el.append(...CHECKS[el.dataset.checks].map(c => checkRow(...c)));

let mode = "A";
function pickMode(m) {
  mode = m;
  $("#modes").replaceChildren(...Object.entries(MODES).map(([k, [name]]) => {
    const b = document.createElement("button"); b.textContent = name; b.setAttribute("aria-pressed", k === m); b.onclick = () => pickMode(k); return b;
  }));
  say("mode-note", MODES[m][1]);
  $("#timer-checks").replaceChildren(...TIMER_CHECKS.map(([id, q, o]) => checkRow(m + "." + id, m + ". " + q, o)));
}
pickMode("A");
$("#ios").value = store.ios || ""; $("#ios").oninput = e => save("ios", e.target.value);

/* ---------- what opened the app ---------- */
let openedBy = "";
function opened(url, how) {
  openedBy = new URL(url, location.href).searchParams.get("from") || "no link";
  db.log(`${how}: opened by ${openedBy}${installed() ? "" : " (in the browser, not the installed app)"}`);
  showStatus();
}
function showStatus() {
  $("#status").textContent = (installed() ? "" : "Not running from the Home Screen icon. ") + `Opened by ${openedBy} · visible since ${clock(Date.now())}`;
}
opened(location.href, "Page loaded");
history.replaceState(null, "", "/");
addEventListener("pageshow", e => { if (e.persisted) opened(location.href, "Page restored"); });
document.addEventListener("visibilitychange", () => {
  db.log(document.hidden ? "App hidden" : "App visible");
  if (document.hidden) openedBy = "nothing passed on (icon, app switcher, or a link that got lost)"; // never show an old tap
  if (!document.hidden) { showStatus(); resumeTimer(); }
});
navigator.serviceWorker?.addEventListener("message", e => opened(e.data.url, "Notification tap"));
const ready = navigator.serviceWorker ? navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready) : Promise.reject(new Error("No service worker here"));
ready.catch(() => {});

/* ---------- reminders ---------- */
async function api(path, body) {
  const r = await fetch("/api/" + path, body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error); return d;
}
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function subscription() {
  const reg = await ready, old = await reg.pushManager.getSubscription();
  return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(await (window.pushKey ||= api("key").then(d => d.key))) });
}
async function schedule(style, inMs, title) {
  const due = Date.now() + inMs;
  const r = await api("schedule", { subscription: await subscription(), style, inMs, title, body: `Due ${clock(due)}` });
  db.log(`Scheduled ${style} "${title}" for ${clock(r.due)}`); return r.due;
}
const WHEN = {
  minute: () => [60e3, "1 minute"],
  morning: () => { const d = new Date(); d.setHours(8, 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return [d - Date.now(), "overnight"]; },
  day: () => [25 * 3600e3, "25 hours"], dayLater: () => [25 * 3600e3 + 300e3, "25 hours"],
};

/* ---------- rest timer ---------- */
let run = null;
function beeps(ctx, inSeconds) {
  return [0, .3, .6].map(d => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.value = .5;
    o.connect(g).connect(ctx.destination); const t = ctx.currentTime + Math.max(0, inSeconds) + d; o.start(t); o.stop(t + .18); return o;
  });
}
function track(seconds) { // WAV: silence, then three beeps
  const rate = 8000, n = Math.round((seconds + 1) * rate), v = new DataView(new ArrayBuffer(44 + n)), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) { const t = i / rate - seconds, on = t >= 0 && t < .78 && t % .3 < .18; v.setUint8(44 + i, on ? 128 + 64 * Math.sin(2 * Math.PI * 880 * t) : 128); }
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}
function stopRun() { run?.osc?.forEach(o => { try { o.stop(); } catch {} }); run?.ctx?.close(); run?.audio?.pause(); clearInterval(run?.tick); }
async function startTimer(seconds) {
  stopRun();
  const me = run = { mode, seconds, end: Date.now() + seconds * 1000 };
  const session = navigator.audioSession;
  if (session) session.type = { B: "playback", C: "transient" }[mode] || "auto";
  db.log(`Timer ${mode} ${seconds} s started; audio session ${session ? session.type : "not supported"}`);
  $("#timer").hidden = false;
  me.tick = setInterval(() => tick(me), 200); tick(me);
  try {
    if ("ABC".includes(mode)) {
      me.ctx = new AudioContext(); me.ctx.onstatechange = () => db.log(`Timer ${me.mode} audio is ${me.ctx.state}`);
      await me.ctx.resume(); if (run === me) me.osc = beeps(me.ctx, (me.end - Date.now()) / 1000);
    } else if (mode === "D") {
      me.audio = new Audio(track(seconds)); me.audio.onended = () => db.log(`Timer D track ended ${((Date.now() - me.end) / 1000 - 1).toFixed(1)} s late`);
      me.audio.onpause = () => { if (!me.audio.ended) db.log(`Timer D track paused at ${me.audio.currentTime.toFixed(1)} s`); };
      await me.audio.play();
    } else await schedule("classic", seconds * 1000, "Rest over");
  } catch (e) { db.log(`Timer ${me.mode} failed: ${e.message}`); say("mode-note", "Failed: " + e.message); }
}
function tick(me) {
  const left = Math.ceil((me.end - Date.now()) / 1000);
  $("#timer").textContent = left > 0 ? `${me.mode}: ${left} s` : `${me.mode}: rest over ${-left} s ago`;
  if (left <= 0 && !me.over) { me.over = true; db.log(`Timer ${me.mode} reached zero on the page, ${((Date.now() - me.end) / 1000).toFixed(1)} s late, ${document.hidden ? "hidden" : "visible"}`); }
  if (left < -20) { clearInterval(me.tick); $("#timer").hidden = true; }
}
async function resumeTimer() { // iOS pauses audio in the background, so line the beep up with the real end time again
  const me = run; if (!me) return;
  const quiet = () => me.osc?.forEach(o => { try { o.stop(); } catch {} });
  if (me.end < Date.now()) { // too late: don't let a held-back beep sound now and look like a late alert
    if (me.ctx?.state !== "running") quiet();
    if (me.audio && !me.audio.ended && me.audio.paused) me.audio.src = "";
    return;
  }
  try {
    if (me.audio?.paused) { me.audio.currentTime = me.seconds - (me.end - Date.now()) / 1000; await me.audio.play(); db.log("Timer D track restarted on return"); }
    if (!me.ctx) return;
    await me.ctx.resume(); quiet(); if (run === me) me.osc = beeps(me.ctx, (me.end - Date.now()) / 1000); }
  catch (e) { db.log(`Timer ${me.mode} could not resume: ${e.message}`); }
}

/* ---------- storage ---------- */
function exportFile(ext) {
  const exported = JSON.stringify({ test: "issue-11", made: Date.now(), sample: "café ✓" });
  save("exports", [...(store.exports || []), exported]);
  const file = new File([exported], "iphone-test." + ext, { type: ext === "json" ? "application/json" : "text/plain" });
  const can = !!navigator.canShare?.({ files: [file] }); db.log(`canShare .${ext}: ${can}`);
  if (!can) return say("file-out", `This iPhone says it can't share .${ext} files.`);
  return navigator.share({ files: [file] }).then(() => { db.log(`Shared .${ext}`); say("file-out", "Exported. Now import it."); });
}
$("#file").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const same = (store.exports || []).includes(await f.text());
  const text = `Imported ${f.name}: ${same ? "same as exported" : "DIFFERENT from every export"}`; db.log(text); say("file-out", text); e.target.value = "";
};
async function showMarker() {
  const ls = localStorage.getItem("marker"), idb = await db.get("marker").catch(e => "error: " + e.message);
  const text = !ls && !idb ? "No marker saved." : ls === idb ? `Marker here: ${ls}` : `Marker differs. localStorage: ${ls || "none"}; IndexedDB: ${idb || "none"}`;
  say("marker", text); return text;
}

/* ---------- report ---------- */
async function report() {
  const rows = [...Object.values(CHECKS).flat().map(([id, q]) => [id, q]), ...Object.keys(MODES).flatMap(m => TIMER_CHECKS.map(([id, q]) => [m + "." + id, m + ". " + q]))]
    .filter(([id]) => store[id] || store[id + ".note"]).map(([id, q]) => `- ${q}: ${store[id] || "?"}${store[id + ".note"] ? ` (${store[id + ".note"]})` : ""}`);
  const jobs = await api("jobs").catch(() => []), logs = await db.logs().catch(() => []);
  return ["iPhone test results, issue #11", `iOS: ${store.ios || "not entered"}; installed: ${installed()}`, `Browser: ${navigator.userAgent}`,
    `Persistent storage: ${await navigator.storage?.persisted?.()}; notifications: ${window.Notification ? Notification.permission : "unsupported"}; ${await showMarker()}`,
    "", "Answers", ...rows, "", "Server", ...jobs.map(jobLine), "", "Log", ...logs.slice(-250).map(l => `${clock(l.at)} ${l.text}`)].join("\n");
}
const jobLine = j => `${j.title} (${j.style}) due ${clock(j.due)}: ${j.sentAt ? `sent ${((j.sentAt - j.due) / 1000).toFixed(1)} s late, ${j.status}` : "waiting"}`;

/* ---------- buttons ---------- */
const copy = async (text, id, label) => { try { await navigator.clipboard.writeText(text); say(id, label); } catch { say(id, text); } };
const SHORTCUT_URL = `webapp://${location.host}/?from=shortcut`;
let scriptText = fetch("/widget-script.js").then(r => r.text()).then(t => (scriptText = t.replace("__APP__", location.host)));
const ACTIONS = {
  async allow() {
    if (!window.Notification) return say("allow-out", "Not available here. Open the app from its Home Screen icon.");
    const p = await Notification.requestPermission(); if (p === "granted") await subscription();
    db.log("Notification permission: " + p); say("allow-out", p === "granted" ? "Allowed and subscribed." : "Permission: " + p);
  },
  async persist() { const t = `Granted: ${await navigator.storage.persist()}`; db.log("Persistent storage " + t); say("persist-out", t); },
  exportJson: () => exportFile("json"), exportTxt: () => exportFile("txt"), pick: () => $("#file").click(),
  copyUrl: () => copy(SHORTCUT_URL, "url-out", "Copied: " + SHORTCUT_URL),
  copyScript: () => typeof scriptText === "string" ? copy(scriptText, "script-out", "Script copied.") : say("script-out", "Still loading, tap again."),
  async jobs() { $("#jobs").textContent = (await api("jobs")).map(jobLine).join("\n") || "Nothing yet."; },
  async mark() { const v = clock(Date.now()); localStorage.setItem("marker", v); await db.set("marker", v); await showMarker(); },
  async share() { const text = reportText || await report(); if (!navigator.share) return ACTIONS.showReport(); await navigator.share({ text }); },
  async copyReport() { await copy(reportText || await report(), "report", "Copied."); },
  async showReport() { $("#report").textContent = await report(); },
};
// Sharing and copying must follow a tap closely, so have the report ready when a results part is opened.
let reportText = "";
const refreshReport = async () => { reportText = await report(); };
addEventListener("input", () => { reportText && refreshReport(); });
for (const d of all("details")) d.addEventListener("toggle", () => { if (d.open && d.querySelector("[data-do=share]")) refreshReport(); });

document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (reportText && b.dataset.do !== "share") refreshReport(); // the answer buttons have already saved
  const { do: action, start, push, when, back } = b.dataset;
  try {
    if (action) await ACTIONS[action]();
    if (start) await startTimer(+start);
    if (push) { const [ms, title] = WHEN[when](); say("push-out", "Scheduling…"); let text = `${push} is due ${clock(await schedule(push, ms, title + " " + push))}.`;
      if (when === "day") text += ` declarative is due ${clock(await schedule("declarative", WHEN.dayLater()[0], title + " declarative"))}.`;
      say("push-out", text); }
    if (back) {
      const n = (store.snapshot || 0) + 1; save("snapshot", n); db.log(`Sent snapshot ${n}, return by ${back}`); say("send-out", `Sent snapshot ${n} at ${clock(Date.now())}`);
      location.href = `scriptable:///run/WorkoutTest?back=${back}&data=${encodeURIComponent(JSON.stringify({ n, sent: Date.now() }))}`;
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    db.log(`${action || push || "Button"} failed: ${err.message}`);
    const out = { allow: "allow-out", persist: "persist-out", exportJson: "file-out", exportTxt: "file-out" }[action] || (push ? "push-out" : "status"); say(out, "Failed: " + err.message);
  }
});
showMarker();
