# Coffee

Home coffee: beans with their photos, espresso and pour-over recipes, every brew logged, and what to change next.

For Tung's hobby at home. Open **Coffee** in the apps.

One loop: pick a bag, brew, taste with one tap, get one change for the next cup.

- **Bar** is today: the bag on the bar (the last one brewed, or another), its days off roast as a ring, by his note on resting
  (up to 5 days resting, 6 to 14 best, 15 to 30 good, then past its best), and the next shot or pour over with its numbers
  already changed as the last cup asked. One button: **Pull a shot** or **Start a pour over**.
- **Brew** is a shot timer against the recipe's window (the whole dial starts and stops it), or the pour coach (`pour.tsx`)
  stepping through the recipe's pours ("0:45 60g" lines; "0:45 100g 6g/s" asks for a rate). It is a measuring cylinder that fills with the scale, each of the recipe's pours a mark on its side; beside it the
  state (pour now, pouring, over, wait), one big number (the grams poured, counting up to the pour's mark, or the time left until the next pour while waiting) and the readings; under it
  the next step in large type ("Pour 3 to 150 g · in 0:23") and a flow bar, 0 to 12 g/s with the needle at the flow now and, when the line has a rate, its range (the rate,
  give or take 1 g/s) shaded, amber once the flow has been out of it for a second. The screen stays on while it runs. Dose, yield, grind and temperature are tiles to change in place; the timer fills in the time.
- **Taste** is one tap on the extraction compass: sour to bitter across, weak to strong up, with the bag's earlier cups faint
  under it. Near the middle the **tasting wheel** opens (`wheel.tsx`): tap the flavours you find; the bag's notes are outlined.
  Stars and a note if wanted.
- The cup then shows **Next shot**: one change and why (`advice.ts`). Extraction first, by grind while the time allows, else ratio,
  else heat; strength by ratio or dose. Smaller steps near the middle, and half way back when the last cup was on the other side.
- A bean's page has the **walk to the middle**: its cups on the compass in order, the grind beside each; what you taste,
  most often first, against the bag's notes; and its history.
- **Shelf** is the bags, each with a **rest bar** (its day on the resting windows) and **Drink first** on top: the bag nearest to
  fading among those ready, else the next to be ready. **Photo of the bag** saves it and the barista reads the bag for its name, roaster, origin, process, roast date and
  notes, filled in a little later; **A roaster's link or a few words** does the same from a link or words; **Add without a photo** too. **Recipes** keeps espresso profiles and pour-over pours.

Each screen has its own address (`route.ts`): a bag's, a cup's and a recipe's page name the record, so Back and links work and an
assistant is told which one is open. A brew and its tasting keep their numbers on the page; reloaded, they go back to the Bar.

## The Lita

Shots pulled on a Wendougee Lita log themselves. **Lita Bridge** (`lita/`), a small app of its own on the Mac beside the machine,
watches it over Bluetooth and drops each shot, and the machine's four profiles, into `~/Library/Application Support/Coffee
Lita Bridge`. Coffee (`lita.ts`) takes them in every few seconds:

- A shot becomes a brew of the bag on the bar, with the numbers the Bar offered for it and what the machine measured: time,
  volume and the trace. The Bar shows **Shot from the Lita** with **Taste it**; the cup draws pressure and flow.
- The profile on the machine's own button becomes the recipe **Lita button**, in words ("7 s at 3 bar → 20 s at 9 bar · to 36 g").

**Live, and at your hand.** With the Lita in reach, the Brew screen draws the shot as it pulls (pressure, flow, volume) over the
profile's target, and keeps Lita Bridge connected while open. **Hold to start** asks the machine to pull; **Stop** ends it early.
Only a person can start, stop or send a profile: the server refuses agents (`server.ts`, `shot`, `sendProfile`). The brew button is
a toggle, so Lita Bridge starts only when no shot runs and stops only when one does, judged by the machine at that moment, and drops
a command older than 15 seconds.

**Profiles.** The machine has a working slot, which a started shot runs, and the profile bound to its own button (as GeeFlow
found them; LitaLite called all four slots "keys"). **Hold to start** writes the shot's profile to the working slot first, so the
button's stays as it is. A machine recipe opens in an editor: stages of pressure or flow, where the shot stops, a preview; **Set on
the button** binds it to the machine's button, backed up first (`backups/` in the folder) and read back. An agent can shape a recipe's
`machine` profile with `save_recipe`; sending it is yours.

**The scale.** An Acaia scale (the first Lunar and Pearl on pyacaia's protocol; a Pyxis or newer Lunar too) connects to the Mac on
its own, as the Lita does; neither knows the other. Lita Bridge holds it while a Brew screen is open or a Lita shot runs, and half a
minute after, and reports its grams in `scale.json`, Lita or not.

- With the Lita, it tares as a shot starts and adds grams to every sample: the instrument draws the weight and reads it out, the
  phase table counts grams, and the cup's yield is what the scale weighed.
- Without it, the Brew screen shows the grams with **Tare**; the shot timer or pour coach tares as it starts, and takes the yield
  (or a pour over's water) from the scale as it stops. The pour coach records the grams over time as the cup's `trace`
  ([seconds, grams] points); its flow is the slope of the last second. The cup draws the pour on a dial: time once round,
  grams outward, the recipe dashed and the bag's last two pour overs faint under it.

`Lita Bridge --scale` prints what it weighs.

Otherwise Lita Bridge holds the machine only while a shot runs, as the official app may want it; a shot it couldn't watch is
logged afterwards from the time and volume the machine keeps. The protocol
is [LitaLite](https://github.com/dallonby/LitaLite)'s, reverse-engineered on a LITA-BA.

Install it once with `lita/install.sh`: it builds the app into `~/Applications`, starts it at login and logs to
`~/Library/Logs/Lita Bridge.log`. macOS asks once to allow it Bluetooth, and keeps the answer across builds: it is signed with a
certificate made for it on the Mac, kept in a keychain of its own under `~/Library/Application Support/Coffee Lita Bridge/signing`. `Lita Bridge --scan` lists what it sees; `--once`
prints the machine's live values, each profile slot's registers raw, and the profiles; `--once --bench` times forty live reads.

## Where the data is

In Pi's data, never in this repository: the records in the plugin's store, photos in `<Pi's data folder>/tung.coffee/`. One
collection for the Pi, as it is one person's.

A bag is read by the barista (below), as a job handed to him in the background.

## Agents

Every session's agents get `tung__coffee__tools` (behind code mode): `read`, `save_bean`, `save_recipe`, `log_brew`, which takes the compass
point (`x`, `y`, `tasted`) or taste words, and answers the same next change the app shows. A place's Settings can switch each off under Agent tools, **Coffee**.

## The barista

Coffee's assistant is **James**, a barista in the Assistants plugin (`barista.ts`, an entry of its `Cast`, copied in `assistants.ts`): kept to
the Coffee app, asked from its own header, with a brief of his own, and no say to give other sessions work, write in them or
reach people. He has his session, memory and Model and permissions as Alfred has. At the top of his chat he sips an espresso when free (in the bar, a tiny cup steams beside him while he works), pours a kettle over a dripper while he works, holds up the cup to you when he has an answer, and has spilt it when something failed.

- **Ask James** stands at the end of each screen's top row: beside the Bar, Shelf and Recipes tabs, and beside the back link
  on a bag, cup, recipe and Brew. His face in it is grey at rest and in colour while he works, has an
  answer or failed. A press opens his chat out of it, with a chip in his message box: on a bag's, a recipe's or a cup's page that record's own
  chip (above, For other plugins); elsewhere the screen as a chip (its name: Bar, a bag's, a recipe's) that carries what it says of itself (`Says` in
  `barista.tsx`: the Bar's bag and next numbers, Brew's numbers as they are now, a bag's or cup's details), with the ids to find
  the records by. He isn't in Pi's bars: those are Alfred's.
- A bag's photo, link or words is handed to him (`HandOff`, `server.ts`): the bean shows as being read until he saves it with
  `save_bean`, or for a minute when the hand-off doesn't go through.

Without Assistants his face isn't drawn, and a bag is saved as it is, to fill in by hand.

## For other plugins

Three mention types (`mentions.ts`): a bag (`tung.coffee.bean`), a recipe (`tung.coffee.recipe`) and a cup (`tung.coffee.brew`), each
with the subject `{ id }`. In any message box `@` finds them by name; a chip shows the record's name ("Cup of <bag>, <date>" for a
cup) and opens its page in Coffee. An agent given one reads the record as it is now, fields and id (`worker.ts`); one that is gone
says so.
