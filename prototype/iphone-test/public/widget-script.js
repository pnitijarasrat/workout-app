// Scriptable script for the issue #11 test. Name it exactly: WorkoutTest
const APP = "__APP__";
const SHORTCUT = "shortcuts://run-shortcut?name=" + encodeURIComponent("Open iPhone Test");
const fm = FileManager.local();
const file = fm.joinPath(fm.documentsDirectory(), "iphone-test.json");
const q = args.queryParameters || {};
const time = ms => { const f = new DateFormatter(); f.dateFormat = "HH:mm:ss"; return f.string(new Date(ms)); };

if (q.data) fm.writeString(file, q.data);
let snap = null;
try { snap = JSON.parse(fm.readString(file)); } catch (e) {}

const w = new ListWidget();
w.backgroundColor = new Color("#f5f7f6");
w.url = SHORTCUT;
const line = (s, size, color) => { const t = w.addText(s); t.font = Font.mediumSystemFont(size); t.textColor = new Color(color); };
line(snap ? "Snapshot " + snap.n : "No data yet", 20, "#2b312f");
if (snap) line("Sent " + time(snap.sent), 13, "#46685c");
line("Drawn " + time(Date.now()), 13, "#46685c");

if (config.runsInWidget) Script.setWidget(w);
else if (q.back === "webapp") Safari.open("webapp://" + APP + "/?from=scriptable");
else if (q.back === "shortcut") Safari.open(SHORTCUT);
else await w.presentSmall();
Script.complete();
