# Notify

Sends a notification to your phone when something needs you or is done. Press it to open the right place.

- **What you get:** questions, approvals, sessions that stopped, and answers you are waiting for. Not progress or messages between
  agents. For work a plugin started, only failures.
- **Not while you are looking at it** on any device.
- **Grouped:** several at once become one ("3 finished"). What needs you stays separate from what is done.
- **Text:** the session's name and one plain line, with likely passwords and keys removed. You can choose "Something needs you"
  instead.

Turn it on when Pi offers it, or under **Preferences, Notifications**. There you can also choose only what needs you, quiet hours (you
get the rest when they end) and the lock screen text. To mute a session or project, use **Mute notifications** in its sidebar menu.

## On a phone

| | |
| --- | --- |
| iPhone (Safari) | Only works as a Home Screen app. Pi shows the steps: copy the sign-in link, add Pi to the Home Screen, open it there, paste the link |
| Android (Chrome) | Turn on and allow |
| Both | Needs an https address. A test notification comes at once |

When you see something on another device, its notification goes away on Android. On an iPhone it goes with the next notification or when
you open Pi, because iPhones don't allow silent messages.

## For other plugins

`SpeaksTo` (`speaks-to.ts`) is a server registry of sessions whose agent speaks to a person on its own, each with that person. Unprompted
answers there, such as reminders, are sent as if the person were waiting for them. An answer of only "✓" isn't. Copy the declaration to
use it.

## How it works

It uses Web Push: free, with no account. The browser's maker (Apple, Google or Mozilla) delivers each message, encrypted for that browser,
so they can't read it.

| From Pi | Used for |
| --- | --- |
| Session state, your read marks, the Inbox | What is waiting for you, read with your own rights |
| Preferences | Settings |
| Marks and the sidebar menu | Mute |
| Secrets | The private signing key, under "Notification keys" |
| Sign-ins | A signed-out device gets nothing |
| Manifest, icon, service worker (`/sw.js`) | Unchanged. We have our own small worker for `/x/tung.notify/`, in Pi's app on Android for `/pwa/x/tung.notify/` |

| File | Job |
| --- | --- |
| `watch.ts`, `rules.ts` | Decide what to send, when and how |
| `worker.ts` | Reads a session's last answer and who it was for |
| `words.ts` | Turns an answer into one line without secrets |
| `push.ts`, `deliver.ts`, `keys.ts` | Encrypt and sign (RFC 8291, 8292), send, forget old devices |
| `service.ts` | The service worker: shows and removes notifications, handles presses |
| `here.tsx`, `browser.ts`, `turned.ts` | Say what you are looking at, keep the browser subscribed |
| `offer.tsx`, `steps.tsx`, `settings.tsx`, `mute.tsx` | The screens |
| `sign-in-here.ts` | A field for the sign-in link in the Home Screen app, which has no address bar |

## Limits

- No replies from the lock screen, own sound, or count on the icon.
- Doesn't work for guests invited only to a project or session. Preferences tells them so.
- An open page in front counts as you looking at it, even if you walked away.
- The lock screen text is English only.

## Develop

On the lock screen, use the session's name and one plain sentence. Never a plugin's name or "New message from". In the iPhone steps
(`steps.tsx`), the only button is the one to press here.

Run `npm run format`, `npm run check` and `npm test` here. Tests send to a local push service (`TUNG_NOTIFY_PUSH` names one), and
`test/device.ts` fakes the permission and lock screen. `NOTIFY_SHOTS=<folder>` keeps pictures, `NOTIFY_BESIDE=studio,replies` runs other
plugins alongside.
