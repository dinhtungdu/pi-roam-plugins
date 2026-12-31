# Pi Roam for Android

Pi in a plain WebView that keeps running while the phone is locked, so voice mode (Dictation) keeps hearing. The same app
as [`apps/ios`](../ios) on the other phone.

How: while the page holds the microphone (voice mode or dictating), a foreground service of type microphone with a plain
"Listening" notification, which Android requires, and a partial wake lock; the WebView is never paused (`onPause`, `pauseTimers`) when the app goes away, and its renderer keeps the app's
priority when not visible (`setRendererPriorityPolicy(IMPORTANT, false)`). The page's microphone requests are granted
once Android's microphone permission is.

- The first start asks for Pi's address (`https://kitchen.tungdu.com` filled in). Change it by long-pressing the app's icon
  (**Change address**); it is asked again when the page can't load. A link to Pi shared to the app, such as a sign-in link, opens in it.
- Shared text and links (**Alfred** in the share sheet's first row, or **Pi Roam**) open a sheet in Studio's look over the app they came from,
  as tall as what was shared: a link is one row over the message box, long text grows it up to the status bar, then
  scrolls. Add a line, Send, and it goes to Alfred (Assistants' share route, signed in as the page is: the app keeps its token) while you stay where you
  were. Pictures and files, and the sheet's open button, go on to the app, where Alfred's popup takes them
  (`PiRoamApp.shared()`, with a `piroamshare` event). Long-press the app's icon for **Alfred** to send him a line from anywhere.
- **Scratch** in the share sheet puts text, links, pictures and files straight into Scratch's list on Pi
  (`packages/scratch`), with only a toast. Long-press the app's icon for **Scratch** to open the list.
- Links to other hosts open in their own app; file uploads use Android's picker.
- Pi draws under the status and navigation bars in its own colours; the app gives it their size as `--safe-area-inset-*`, the properties Pi's host bridge sets for its apps.
- Downloads land in Downloads: a link with a download name is fetched in the page and saved by the app with a notification that opens it, other attachments go to Android's downloader.
- What is copied is told to the page without reading it (`PiRoamApp.clip()`, and a `piroamclipboard` event when it may have changed), and read only when it is pasted (`PiRoamApp.paste()`): Replies offers Paste as its first pill for it.
- Back goes back in the page, or puts the app away.

## Build

JDK 17 and the Android SDK (platform 35, build-tools 35), e.g. from Homebrew:

```sh
brew install openjdk@17 && brew install --cask android-commandlinetools
sdkmanager --sdk_root="$HOME/Library/Android/sdk" "platform-tools" "platforms;android-35" "build-tools;35.0.0"
cd apps/android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties
JAVA_HOME=/opt/homebrew/opt/openjdk@17 ./gradlew assembleDebug
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`.

## Install

On the phone: allow installing from the browser (Android asks), download the APK, open it. Or with a USB cable and
developer mode: `adb install -r app/build/outputs/apk/debug/app-debug.apk`. A newer debug build installs over the old one
when built on the same Mac (same debug key, `~/.android/debug.keystore`).
