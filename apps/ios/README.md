# Pi Roam for iPhone

Pi in a plain web view that keeps hearing while the phone is locked, so voice mode (Dictation) works from the lock screen.
The same app as [`apps/android`](../android) on the other phone.

How: WebKit ends a page's own microphone as soon as the app leaves the screen, and gives no new one until it is back. So
the app records the microphone itself (`Microphone.swift`, allowed in the background by the `audio` background mode) and
hands the sound to the page as its `getUserMedia` stream. iOS shows its own microphone sign while it is on; no notification.

- The first start asks for Pi's address (`https://kitchen.tungdu.com` filled in). Change it with a long press on the app's
  icon (**Change address**); it is asked again when the page can't load. Only the origin is kept, so a sign-in link pasted
  there signs in once and isn't opened again. A link to Pi shared to the app opens in it.
- Shared text and links (**Pi Roam** in the share sheet) open a sheet in Studio's look over the app they came from:
  what was shared on a card right over the message box, a line of your own, **Send**, and it goes to Alfred (Assistants' share route, signed in as the page is: the app keeps its token) while you stay where you were.
  The card is as tall as what was shared: a link is one row, long text grows it up to the sheet's bar, then scrolls. iOS
  gives a share extension a full-height, opaque sheet of its own (the sharing app owns it), so the app behind can't show
  through as it does on Android.
  Pictures and files, and the open button at the top right, go on to the app, where Alfred's popup takes them
  (`PiRoamApp.shared()`, with a `piroamshare` event, as on Android). Long-press the app's icon for **Alfred**.
- **Add to Scratch** (the round button beside the message box) puts the text, or the pictures and files, into Scratch's list on Pi
  (`packages/scratch`) and closes it. iOS gives an app one share entry, so this is a button in Pi Roam's sheet, where Android
  has an entry of its own. Long-press the app's icon for **Scratch** to open the list.
- The keyboard comes without WebKit's form bar (previous, next, done) and, as Pi's fields have no autocorrect, without
  iOS's row of suggested words.
- A swipe from the left edge goes back in the page (to Home after opening something from it), as Android's Back does.
- Links to other hosts open in their own app. File uploads use iOS's picker, several files at once.
- Pi draws under the status bar and home indicator; the app gives it their size as `--safe-area-inset-*` and
  `--titlebar-area-y`, as Android's does.
- Downloads land in Files, under **On My iPhone › Pi Roam**: named as the page names them, a second copy numbered before
  its extension, the type's extension added when the name has none. Each opens once saved, and waits in a notification that
  opens it (or **Show in Files**).

## What Android has and iOS can't

- **Pi's notifications (Notify).** A web view in an app has no Web Push. Remote notifications need Apple's push service, which
  needs the paid Apple Developer Program. Keep Pi on the Home Screen from Safari for them.
- **Updating itself from a download.** iOS installs apps only from Xcode, TestFlight, the App Store or a sideloading app.
- **Paste as the first reply pill.** iOS asks before every read of what another app copied, and refuses it from the web view,
  so Replies leaves pasting to the page, as in Safari.
- **Alfred in the share sheet's first row.** Move **Pi Roam** to the front of the app row with **Edit**.

## Build

Xcode 27 and XcodeGen (`brew install xcodegen`):

```sh
cd apps/ios
xcodegen
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild -project PiRoam.xcodeproj -scheme PiRoam \
  -destination 'platform=iOS Simulator,name=iPhone 17' build
```

## Install

Signed with Tung's free personal team (`2SK6735C5G`), so it runs on his own phone and stops opening 7 days after each
install. His Mac reinstalls it by itself: [`iphone-refresh.sh`](iphone-refresh.sh), run by launchd every 10 minutes
and after a push, builds pushed main and installs it when the signing has under 4 days left or `apps/ios` changed, as
Markup's own script does. Set it up once with `apps/ios/iphone-refresh.sh --install-agent`; it logs to
`~/Library/Logs/Pi Roam` and posts a Mac notification when an install fails. By hand (the iPhone Air is paired with the
Mac over Wi-Fi, so no cable is needed):

```sh
cd apps/ios && xcodegen
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcodebuild -project PiRoam.xcodeproj -scheme PiRoam -destination 'id=00008150-000643291EF0401C' \
  -derivedDataPath build -allowProvisioningUpdates build
xcrun devicectl device install app --device 00008150-000643291EF0401C "build/Build/Products/Debug-iphoneos/Pi Roam.app"
```

A free team allows 3 such apps on a phone at once. TestFlight needs the paid program.
