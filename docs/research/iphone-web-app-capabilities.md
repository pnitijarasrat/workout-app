# What an iPhone web app can do: reminders, rest timer, offline, storage

Checked 2026-12-25, when the newest Safari release notes were [27.3, released 14 December 2026](https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes). "Web app" means a site opened from its Home Screen icon.

Nothing here was tested on a real iPhone. Claims are labelled where they are weaker than official documentation:

- **[report]**: a user or developer report, usually in WebKit's bug tracker, not confirmed by Apple.
- **[inferred]**: my conclusion from the sources, not stated by them.

## Short answer

- **Reminders: yes, but only with a small server.** Web Push works for Home Screen web apps. I found no way for one to schedule a notification on the phone itself.
- **Ticking off from the notification: no.** Safari has no notification buttons. A tap opens the app, and on current iOS it may not reach the right screen, so the app must show due reminders whenever it opens.
- **Rest timer: reliable only while the app is on screen.** Keep the screen awake and play a sound. With the phone locked, a sound is possible in principle but unproven. There is no vibration API.
- **Offline and storage: good.** Home Screen web apps are exempt from Safari's 7-day deletion, and the app can ask for persistent storage. The user can still erase everything, so exports matter.
- **Server: Cloudflare Workers Free fits best.** It can check for due reminders every minute, far inside its free limits.

## Reminders

### What is required

- The app must be added to the Home Screen, and permission must be requested from a tap ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- Since iOS 26, any site can be added as a web app, but the user can turn off "Open as Web App" when adding it ([WebKit](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)). First-run instructions should say to leave it on.
- Use a manifest anyway. Compatibility data says the notification API needs a non-default `display` value ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/api/Notification.json)).
- No paid Apple developer membership is needed. The server signs messages with a VAPID key pair and sends them to `*.push.apple.com` ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)).

### Can anything be scheduled without a server?

No supported route found.

- Safari does not support Periodic Background Sync, Background Sync or Background Fetch ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerRegistration.json)).
- I found no scheduled-notification feature in the Safari 16.4 to 27.3 release notes I searched. [inferred from absence]
- Page timers do not solve it, because iOS can suspend the page in the background (see Rest timer).

### How notifications behave

- They appear on the Lock Screen, in Notification Center and on a paired Apple Watch, and they follow Focus settings ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). A Focus mode can therefore hide a reminder.
- Every push must show a visible notification. If the service worker fails to show one, Safari revokes the subscription ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/)).
- **Declarative Web Push** (iOS 18.4+) avoids that penalty. The message itself describes the notification, so it displays even if the service worker is missing ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/)).
- Not supported in Safari: action buttons, `tag`, `renotify`, `requireInteraction` and `vibrate` ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/api/Notification.json)). The sender can use the push `Topic` header to merge messages ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)).
- Icon badges work while the app is open or handling a push ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). One developer found the badge number in a declarative message was not applied ([report, iOS 26.7.1](https://bugs.webkit.org/show_bug.cgi?id=268797)). A daily badge reset without opening the app would need another visible push. [inferred]

### Tapping a notification is unreliable

[WebKit bug 268797](https://bugs.webkit.org/show_bug.cgi?id=268797) is open, with reports as recent as 9 December 2026 on iOS 27.2.1. [report]

- The notification arrives, but if the app was opened from its icon and left in the background, a tap can bring it forward without going to the linked page. This is reported for both push styles.
- Results vary: another developer says the classic style works reliably on iOS 26.7.1.
- A separate open bug says declarative messages marked `mutable` are not delivered and crash the app on iOS 27.2.1 ([bug 334618](https://bugs.webkit.org/show_bug.cgi?id=334618)). Avoid `mutable`.

**Design consequence:** put due reminders on the first screen, refreshed each time the app becomes visible. Do not depend on which notification was tapped.

### Delivery and broken subscriptions

- Delivery is not guaranteed. If the phone is offline, Apple may hold a message for up to 30 days depending on its `TTL`, and stores only a limited number. `Urgency: high` asks for immediate delivery ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)). Since missed reminders lapse, use a `TTL` no longer than the reminder is useful. [inferred]
- A success response (`201`) means Apple accepted the message, not that it was shown. One open report describes accepted messages that never arrived ([bug 319865, iOS 18.7](https://bugs.webkit.org/show_bug.cgi?id=319865)). [report]
- `410` means the subscription has expired ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)). The server should delete it.
- Subscriptions have sometimes vanished without user action ([bug 273063](https://bugs.webkit.org/show_bug.cgi?id=273063), [bug 284111](https://bugs.webkit.org/show_bug.cgi?id=284111)). [report] Safari does not send the event that would announce this ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json)).
- WebKit's 2024 change deletes push subscriptions belonging to removed web apps ([bug 278367](https://bugs.webkit.org/show_bug.cgi?id=278367)).

**Design consequence:** on each open, check the subscription, repair it, and send it to the server again. Show "reminders are off" when it is missing, and offer a "send test reminder" button.

## Rest timer

| Situation | What can alert | Confidence |
|---|---|---|
| App on screen | Sound and a visual change, with the screen kept awake | Good; test sound on the phone |
| Another app in front, or phone locked | Perhaps sound, if the app is already playing audio | Unproven |
| Another app in front, or phone locked | A push from the server | Should work; timing not guaranteed |
| Any | Vibration started by the app | Not available |

### Keeping the screen awake

- Screen Wake Lock works in Home Screen web apps from iOS 18.4 ([Safari 18.4 notes](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes), [bug 254545](https://bugs.webkit.org/show_bug.cgi?id=254545)).
- It only works while the app is visible. The system can release or refuse it, for example on low battery, and the app must request it again after returning ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)).
- It does not stop the user locking the phone. [inferred]

### Sound

- By default, iOS treats Web Audio as "ambient": it obeys the silent switch ([WebKit engineer, bug 252746](https://bugs.webkit.org/show_bug.cgi?id=252746)) and is blocked once the app leaves the foreground ([WebKit engineer, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)).
- Setting `navigator.audioSession.type` to `playback` is the documented alternative, but it pauses other playback audio such as music ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type)). `transient` is meant to play over music, but in reports it is silenced by the silent switch, or silent altogether ([bug 264473](https://bugs.webkit.org/show_bug.cgi?id=264473)).
- So there is probably a choice between "beeps through music" and "beeps when the phone is on silent". [inferred]
- iOS 26.0 broke audio on reopening Home Screen web apps. Safari 26.2 fixed an audio element failure of this kind ([Safari 26.2 notes](https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes)), but related bugs are still open ([bug 291892](https://bugs.webkit.org/show_bug.cgi?id=291892), [bug 295518](https://bugs.webkit.org/show_bug.cgi?id=295518)).

### With the phone locked

- Audio already playing from an audio element has been able to continue in the background since iOS 15.4 ([bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)). A fix for Web Audio in `playback` mode also landed ([bug 261554](https://bugs.webkit.org/show_bug.cgi?id=261554)).
- This suggests a workaround: play one audio track for the whole rest, silent until the beep at the end. I found no confirmation that it works on iOS 26 or 27. It would probably interrupt music and show playback controls on the Lock Screen. [inferred]
- The server could instead send a push when the rest ends. That needs a connection, tells the server about each rest period, and may arrive late, since Apple promises only an attempt at immediate delivery for `high` urgency. [inferred]

### Vibration

- Safari does not support `navigator.vibrate` ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json)).
- iOS 18 gives haptic feedback when the user taps a switch control ([Safari 18 notes](https://developer.apple.com/documentation/safari-release-notes/safari-18-release-notes)). Using it from code was a loophole that WebKit moved to close by requiring user activation ([bug 285120](https://bugs.webkit.org/show_bug.cgi?id=285120)). It cannot be used for a timer alert.
- A push notification may vibrate the phone according to the user's own settings. [inferred]

**Design consequence:** save the rest's end time, not a countdown, so the timer is right after the app returns. Treat the on-screen timer as the promise, and any locked-phone alert as a bonus.

## Offline and storage

### Working offline

Service workers, the Cache API and IndexedDB are all available to WebKit sites ([WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)), so workouts and logging can work without a connection once the app has loaded. [inferred] Creating or changing reminders still needs the server.

Two storage bugs matter here:

- After subscribing to push, IndexedDB writes could hang for about 30 minutes ([bug 315804](https://bugs.webkit.org/show_bug.cgi?id=315804)). The matching fix is in Safari 27.0 ([notes, item 178769599](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes)).
- A `put()` that broke a unique index rule could delete the old record. This is fixed in [Safari 27.3](https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes).

Keep iOS up to date, and avoid unique indexes for logs.

### What can delete the data

| Cause | Applies? |
|---|---|
| Safari's 7-day limit without use | **No.** The app's own domain is exempt ([WebKit](https://webkit.org/tracking-prevention/)) |
| Low storage or overall quota exceeded | Possible in default mode; persistent storage can be excluded ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)) |
| About 180 days without use | New in WebKit source in May 2026. It skips persistent storage and sites with an active push subscription ([commit](https://commits.webkit.org/312741@main), [enabled](https://commits.webkit.org/314090@main), [push exemption](https://commits.webkit.org/313457@main)). I could not confirm which iOS version includes it |
| User clears website data | **Yes**: persistent storage is protected only from automatic deletion ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). Whether clearing Safari's data also clears this app is unconfirmed; one report suggests it can ([bug 291892](https://bugs.webkit.org/show_bug.cgi?id=291892)) |
| User deletes the web app icon | **Assume yes.** I found no clear Apple statement, and older reports disagree |
| Losing or replacing the phone | Assume the data is lost without an export. Backup behaviour was not researched |
| Changing the site's address | **Yes, in effect.** Storage belongs to one origin, so a new address starts empty ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)) |

Other points:

- Call `navigator.storage.persist()`. WebKit considers whether the site is opened as a Home Screen web app when deciding ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)). Check the result and show it in settings.
- Space is not a concern: the limit is up to 60% of disk ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)).
- Web app data is kept separate from Safari's ([WebKit](https://webkit.org/tracking-prevention/)). Anything entered in Safari before installing should be assumed not to carry over, so ask the user to install first.
- Choose the permanent web address before real use.

### Export and import

- **Export:** use the share sheet (`navigator.share` with a file), started by a tap ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)). Avoid ordinary download links: an open bug says they can trap a Home Screen app on a screen with no way back ([bug 290847, iOS 18.4](https://bugs.webkit.org/show_bug.cgi?id=290847)). [report]
- **File type:** MDN's list of commonly shareable files includes `.txt` and `.csv` but not `.json` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)). Check with `navigator.canShare()`, and fall back to JSON text in a `.txt` file.
- **Import:** a normal file picker should work. [inferred; test it]

## Server options

The job is small: store reminder names, times, time zone and push address, then send a few messages a day. Limits below are for free plans.

| Host | Scheduling on the free plan | Fit |
|---|---|---|
| **Cloudflare Workers** | 5 cron triggers per account; 10 ms CPU per run; 100,000 requests a day ([limits](https://developers.cloudflare.com/workers/platform/limits/)). Cron can run every minute ([docs](https://developers.cloudflare.com/workers/configuration/cron-triggers/)) | **Best fit** |
| **Deno Deploy** | 10 cron jobs per revision ([docs](https://docs.deno.com/deploy/reference/cron/)); 1M requests and 10 CPU hours a month, with storage ([pricing](https://deno.com/deploy/pricing)) | Good alternative |
| **Supabase** | Every minute is possible ([docs](https://supabase.com/docs/guides/functions/schedule-functions)), but free projects pause after a week of inactivity ([pricing](https://supabase.com/pricing)) | Works, with a pausing risk |
| **Vercel Hobby** | Older Cron Jobs run once a day ([docs](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)). The newer Schedules (beta) allow one-off reminders, but always within a 15-minute window ([limits](https://vercel.com/docs/schedules/limits)) | Reminders up to 15 minutes late |
| **Netlify** | Scheduled functions on all plans, 30-second limit ([docs](https://docs.netlify.com/build/functions/scheduled-functions/)). Credit use was not checked | Possible |
| **Firebase** | Cloud Functions are not on the free Spark plan ([pricing](https://firebase.google.com/pricing)) | Not without a billing account |
| **GitHub Actions** | Every 5 minutes at best; runs can be delayed or dropped ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)) | Unsuitable |

### Why Cloudflare

- One trigger running every minute is 1,440 runs a day, and one job can cover every reminder. [inferred]
- It can host the app too: static files are free and unlimited ([docs](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)).
- The free plan includes D1, a small database, with 5 million row reads and 100,000 row writes a day ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- Durable Object alarms are an alternative to checking every minute. They run at a chosen time and retry on failure ([docs](https://developers.cloudflare.com/durable-objects/api/alarms/)), and are available on the free plan ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)). They would also suit a rest-timer push.
- **To check when building:** encrypting and signing a push must fit in 10 ms of CPU time. It probably does for a few messages, but I did not measure it.
- Cron runs in UTC ([docs](https://developers.cloudflare.com/workers/configuration/cron-triggers/)), so store the user's time zone and work out local times from it.
- The reminder endpoints need protection, such as a secret stored on the phone, because the address is public. [inferred]

## To test on the real iPhone

1. Does a reminder arrive on time when the phone is locked, on mobile data, in Low Power Mode, and after a day of not opening the app?
2. After the app has been in the background overnight, what does tapping a notification do?
3. Does the timer sound play with the silent switch on, and what happens to music, in each audio mode?
4. Does a mostly silent audio track still beep on time with the phone locked for 1 to 3 minutes?
5. Does the timer sound still work after closing and reopening the app?
6. Does `persist()` return true once installed?
7. Using throwaway data: does clearing Safari's data, or deleting the icon, erase the app's data?
8. Can the share sheet save a `.json` file to Files, and can the app import it again?
