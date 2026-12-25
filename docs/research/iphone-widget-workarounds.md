# Which workarounds can put a widget on the iPhone?

Researched 2026-12-25 for ticket #2. Nothing here was tested on a phone. Labels used below:

- **Documented**: stated by the platform or tool owner.
- **Field report**: a developer says it worked, or failed, on their own iPhone.
- **Inferred**: my conclusion from the sources, not stated by any of them.

## Short answer

- An installed web app cannot supply its own iPhone widget. A helper app has to draw it.
- The best helper is **Scriptable** (free, and updated for iOS 27 last month). It can show today's checklist and the next workout on the Home Screen and Lock Screen.
- **The data does not have to go online.** The web app can hand Scriptable a small snapshot on the phone, at the cost of a brief visible switch to Scriptable. An online snapshot avoids the switch but stores data on a server.
- **A tap can probably open the installed app instead of Safari**, but only through a one-time Shortcut. Field reports conflict, so this needs a short test on the actual iPhone.
- Do not expect a live display: iOS decides when widgets refresh, typically every 15 to 60 minutes.

## Can an installed web app provide a widget?

No, as far as the current sources show.

- Safari 27.3, released 14 December 2026, is the latest release; 27.4 is in beta ([Safari release notes](https://developer.apple.com/documentation/safari-release-notes)). The only web app item in the 27.3 notes is a visual fix ([27.3 notes](https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes)). I also found no web app widget feature in the notes for [27](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes), [27.1](https://developer.apple.com/documentation/safari-release-notes/safari-27_1-release-notes) or [27.2](https://developer.apple.com/documentation/safari-release-notes/safari-27_2-release-notes). The [27.4 beta notes](https://developer.apple.com/documentation/safari-release-notes/safari-27_4-release-notes) mention none either. Apple does not publish an explicit "not supported" statement that I could find, so the "no" is inferred from this absence.
- Web app widgets do exist on Windows 11, where the Widgets Board is the current host ([Microsoft Edge docs](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/widgets)). A W3C session in November 2025 was still discussing the idea ([minutes](https://www.w3.org/2025/11/13-pwa-widgets-minutes.html)).

What the web app can do itself is send notifications, which appear on the Lock Screen, and set a number on its icon ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). The number needs notification permission ([WebKit](https://webkit.org/blog/14112/badging-for-home-screen-web-apps/)). "Checklist items left today" as an icon number is a useful fallback.

## Limits that apply to every route

- **Refresh.** A frequently viewed widget typically gets 40 to 70 refreshes a day, roughly one every 15 to 60 minutes, and iOS varies this ([Apple](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date)). No helper app can promise faster automatic updates.
- **Data access.** A helper app cannot read the web app's private on-phone storage (inferred from app separation; even Safari and an installed web app do not share storage, per [firt.dev](https://firt.dev/notes/pwa-ios/)). Data must be handed over on the phone or fetched from the internet.

## Options compared

| Route | Shows | Where data comes from | Tap opens the installed app? | Cost and upkeep | Setup |
|---|---|---|---|---|---|
| **Scriptable, on-phone handoff** | Custom checklist and next workout, Home and Lock Screen | Snapshot passed from the web app; no server | Probably, through a Shortcut | Free; 1.8.5 on 28 Nov 2026 | Medium: about 10 to 15 minutes (estimate) |
| **Scriptable, online snapshot** | Same | Small file on a server | Same | Same, plus a server | Medium, plus server work |
| **Widget Web 27** (web page in a widget) | A page we design | Page must be online (inferred) | No evidence found; taps follow links inside the widget | Free with paid tiers ($1.99 and $4.99 listed); updated 22 Oct 2026 | Low, plus server work |
| **AnyMetrics** (value from a web address) | Single values, not a checklist | Online | Not documented | Free builder; updated 22 Dec 2026 | Low, plus server work |
| **Widgeto** (JSON display) | Values, text and charts | Online | Not documented | Free tier; paid from $1.99 a month; updated 30 Nov 2026 | Low, plus server work |
| **Widgy** (visual designer) | Custom layouts, can read web data | Online for our data (inferred) | Has link actions; web app untested | Free with paid unlocks; updated 19 Dec 2026 | High: manual design |
| **Claude widget** | Custom | Its own data or an allowed website | Unlikely: a tap opens the widget in Claude (inferred) | Needs a Pro, Max or Ultra plan; beta | Low, but see below |
| **Shortcuts widget alone** | Buttons that run shortcuts, not our data | n/a | Yes, if the shortcut can open the app | Free, by Apple | Low |

Sources: [Scriptable](https://apps.apple.com/us/app/scriptable/id1405459188), [Widget Web 27](https://apps.apple.com/us/app/widget-web-27/id1522169352), [AnyMetrics](https://apps.apple.com/us/app/id1609900961), [Widgeto](https://apps.apple.com/us/app/id6756238482) and [Widgy](https://apps.apple.com/us/app/id1524540481) App Store listings; [Claude widget help](https://support.claude.com/en/articles/18999074); [Apple's Shortcuts widget guide](https://support.apple.com/guide/shortcuts/run-shortcuts-from-the-home-screen-widget-apd029b36d05/ios). Prices are for the US store.

Privacy, as declared by each developer (not verified by Apple): Scriptable, AnyMetrics and Widgeto say they collect no data. Widget Web lists identifiers, usage data and diagnostics not linked to the user. Widgy also says it collects no data.

Also ruled out:

- **A small native app.** With a free Apple account the install expires after 7 days and must be rebuilt ([Apple](https://developer.apple.com/support/compare-memberships/)). Native is out of scope on the map anyway.
- **Widget Construction Set.** Last updated in November 2022 ([App Store](https://apps.apple.com/us/app/id6444323235)).

**Claude widget, in more detail.** It needs iOS 26.4 or later, and "expect new data every 15 to 60 minutes". Entered data stays on the device, is not in device backups, and is lost on sign-out or app deletion ([help page](https://support.claude.com/en/articles/18999074)). I found no documented way for a web app to hand it data on the phone, so it would need an online snapshot. It adds a subscription dependency without a gain over Scriptable.

## Scriptable in detail

### Display and upkeep

- It supports small to extra-large Home Screen widgets and circular, inline and rectangular Lock Screen widgets ([ListWidget docs](https://scriptable.app/docs/reference/listwidget/)).
- After a gap from September 2024 to November 2026, it had six releases in one week, including iOS 27 fixes ([version history](https://apps.apple.com/us/app/scriptable/id1405459188)). It is maintained again, but depends on one developer.
- It now has buttons, switches and a refresh button in widgets ([ListWidget docs](https://scriptable.app/docs/reference/listwidget/)). So ticking from the widget is possible, but the web app would not see that tick without a sync-back step. Keep the widget view-only.

### Getting data in without a server

Documented pieces:

- A link such as `scriptable:///run/Name?data=...` runs a script and passes it data ([URL docs](https://scriptable.app/docs/reference/urlscheme/), [args docs](https://scriptable.app/docs/reference/args/)).
- The script can save that data in a file on the phone and read it back later ([FileManager docs](https://scriptable.app/docs/reference/filemanager/)).
- Apple also documents passing text to a Shortcut by link ([Apple](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-a-url-apd624386f42/ios)), which could be a second path.

Field report: a personal habit-tracking web app already does this. After each tick it opens Scriptable briefly with fresh data, returns to the web app, and the widget shows the new value, even offline ([README](https://github.com/Blima-P/painel-semanal#readme), [script](https://github.com/Blima-P/painel-semanal/blob/main/widget.js)). I read its code but did not run it.

Consequences:

- Each handoff visibly switches apps. Doing it on every tick would be annoying; a button, or the end of a workout, is gentler.
- iOS may ask for permission the first time one app opens another (unverified).
- If the snapshot contains the coming days' schedule, the script can work out "today", reset the checklist at the first refresh after midnight, and show the next workout with no new handoff. Only ticks and plan changes go stale (inferred). It should show when it was last updated.

### Getting data in from a server

The script fetches a small file from a web address. This needs no app switching, but the widget still waits for iOS to refresh it. Checklist item names, today's ticks and the next workout would have to be stored online. That is more than the map's "names, times, push address" for reminders. If chosen: send only the snapshot, protect it with a secret read-only key, and keep the key in Scriptable's [Keychain](https://scriptable.app/docs/reference/keychain/).

### Opening the installed app on tap

A widget can open any link when tapped ([ListWidget docs](https://scriptable.app/docs/reference/listwidget/)). I found no Apple documentation of a link that opens an installed web app, so all of this rests on field reports:

| Link used by the widget | Result | Source |
|---|---|---|
| `https://...` | Opens Safari | [Test, 30 Oct 2026](https://github.com/JesseLevi/Personal-Dashboard/blob/main/docs/decisions/0047-iphone-day-widget.md); [Trips project](https://github.com/ErikHardin/Trips/pull/294) |
| `webapp://...` directly | Opened Scriptable, not the web app, in two tests; one project says it works | Failed: [30 Oct](https://github.com/JesseLevi/Personal-Dashboard/blob/main/docs/decisions/0047-iphone-day-widget.md), [14 Dec](https://github.com/luccasPhilot/Valora/blob/main/openspec/changes/archive/2026-12-17-ios-lock-screen-widget/design.md). Worked: [habit tracker](https://github.com/Blima-P/painel-semanal#readme) |
| Shortcut that opens `webapp://...` | Opened the installed app on the right page, whether or not it was already running | [Test, 30 Oct 2026](https://github.com/JesseLevi/Personal-Dashboard/blob/main/docs/decisions/0047-iphone-day-widget.md) |
| Shortcut using "Open App" | Worked in one project; in another the web app was not in the list | Worked: [commit, 6 Sep 2026](https://github.com/ErikHardin/Trips/commit/26952ee6fdca1f0ba155c264f5b625c4316ced9f). Failed: [14 Dec 2026](https://github.com/luccasPhilot/Valora/blob/main/openspec/changes/archive/2026-12-17-ios-lock-screen-widget/design.md) |

I found no iOS version stated in these reports. Other reports say `webapp://` ignores the requested page on a cold start ([July 2025](https://meta.discourse.org/t/pwa-launched-via-webapp-always-loads-homepage-not-intended-path/375036)) or gives an "address is invalid" error ([April 2026](https://community.glideapps.com/t/ios-26-beta-opening-an-installed-web-app-with-an-open-url-action/82464)). Treat the scheme as undocumented and liable to break.

The Shortcut route passes through Scriptable and Shortcuts first, about a second in one report ([same test](https://github.com/JesseLevi/Personal-Dashboard/blob/main/docs/decisions/0047-iphone-day-widget.md)). Do not fall back to Safari: it has separate storage, so the user would see an empty app ([firt.dev](https://firt.dev/notes/pwa-ios/) on storage; consequence inferred).

### Setup, once

1. Install Scriptable, then paste in the script the web app provides.
2. Add a Shortcut that opens the installed app.
3. Send the first snapshot from the web app.
4. Add the Scriptable widget and choose the script.

Changes to the script mean pasting it again.

## Recommendation

1. Make the widget an **optional extra**, not something the app relies on. Reminders and an icon number work without helper apps.
2. Use **Scriptable with the on-phone handoff**, through an "Update widget" button and possibly automatically when a workout ends. Include the coming days in the snapshot.
3. Open the app through a **Shortcut that opens `webapp://`**, with "Open App" as the second choice.
4. Use an online snapshot only if the app switching proves annoying and the user accepts storing that data online.
5. Before finalising the spec, run the test below with any throwaway installed web app.

## Test on the actual iPhone

Note the iOS version, then check:

1. Does a Shortcut opening `webapp://<address>/` open the installed app, both when it is closed and when it is running?
2. If not, does the app appear in the Shortcuts "Open App" list?
3. Can the installed app open `scriptable:///run/...` with data, what prompts appear, and does it return to the app?
4. Does the widget redraw right after that, or only at the next iOS refresh?

If 1 and 2 both fail, the widget still works, but a tap opens Scriptable. If 3 fails, the online snapshot is the remaining route.
