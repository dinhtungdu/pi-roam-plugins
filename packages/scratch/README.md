# Scratch

Hands text, links, files and passwords from one of your devices to another: one short-lived list on your Pi.

Instead of sending them to yourself on Discord. Each person has their own list, in the **Scratch** app:

- **Paste** (the field's button while it is empty) adds what is copied, at once; ⌘V anywhere on the page too. Type into the field and
  it says **Add**. **File** or a file dropped on the page adds it, up to 100 MB. **Password** hides the next item behind dots.
- A press on an item copies it, or downloads a file. **…** has the rest: Show, Show all, Open, Pin, Delete (with Undo).
- An item goes by itself after a day, a password after an hour, a pinned one when deleted. What has had its time is deleted
  whenever the list is opened or changed; Pi has no timers.
- The phone apps' share sheets add to it (`apps/android`, `apps/ios`), signed in as the page is.

A file's bytes are in `<Pi's data folder>/tung.scratch/<id>`, its row in the plugin's store. Passwords are hidden on screen, not
encrypted: they are on your own Pi, and gone within the hour.

## Routes

Signed in as the person, by the page's token or the phone apps' (`contract.ts`):

```
POST /x/tung.scratch/add                  { text, secret?, from? }
POST /x/tung.scratch/file?name=&from=     the bytes, with their Content-Type
GET  /x/tung.scratch/file/<id>            the file (?inline shows a picture)
```

## For other plugins

Nothing.
