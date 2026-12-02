# Minute Bank

Screen time for kids.

Minute Bank keeps each child's screen time as a bank of minutes on a BUSY Bar. Every child's clock is on the
display at once, counting down while they play, and when a bank runs out a bell rings until a grown-up answers it.
Minutes go in on the bar itself, from a phone through the BUSY Bar's web page, or by themselves each morning.

It works offline, needs no account and sends nothing anywhere.

## What it does

- **One to four children**, side by side: a row each for one or two, a grid for three or four. A running clock is
  green, amber in its last five minutes, red at zero, and grey while it is stopped.
- **A bank is a jar of coins**, as full as the minutes in it. Adding minutes drops a coin in.
- **Warnings** at five minutes and one minute sweep across the display, naming the children they are for: a rising
  four-note chime at five minutes, bright and held, loud enough to catch a child mid-game, and a short double note at one.
- **The alarm** rings until Start/Pause or Back is pressed and names every child out of time; each ring is a bell
  struck twice and held, bright and at the top of the bar's loud range. After two minutes it rings once a minute and keeps the display flashing, for a house where nobody heard it. An hour after the time ran out it goes
  quiet (no sound, no lights) and leaves a note, "Time up 5:32pm"; the first control used only puts the note away.
  The alarm rings even with Sounds off.
- **Hold Start** to pause every running clock, for dinner or bedtime; hold it again to start just those again.
- **A parent code** (three digits, kept in the app) keeps the banks shut; anyone can still start and stop a clock.
  After three wrong codes the bar makes the next try wait. It is a speed bump for young children, not a lock:
  anyone who can open the BUSY Bar's web page can add minutes or reset the code.
- **The back display** is the day's ledger: what each child has left and has used today, a bar for each child's
  day (used, then left), a mark for a running or paused clock, and every control of the screen in words. Until names
  are typed (or while minutes can only change from the web page) it says where: the bar's own address, such as
  "Type names at 192.168.1.20 > Apps".
- **Clocks keep counting while the app is closed** or a BUSY session is on: the BUSY Bar counts them itself. A
  clock that ran out meanwhile rings when the app is opened, if that was less than an hour ago; otherwise the app
  opens on the alarm's note.

## Controls

| Control | On the board | In a bank |
| --- | --- | --- |
| Turn the wheel | Pick a child | Choose minutes to add or take |
| OK (press the wheel) | Open the child's bank | Add or take them |
| Hold OK | Set, change or remove the parent code | |
| Start/Pause | Start or stop the child's clock | Start or stop the clock |
| Hold Start/Pause | Pause every running clock, or start them again | |
| Back | Leave the app | Back to the board; minutes dialled and not put in are dropped, with a word ("15 min not added") |

Only the board has hold actions: in a bank, on the code's screens and during the alarm, a press held a moment too long
does what a short press does. While the alarm rings, Start/Pause or Back answers it (Back then stays in the app); OK or
the wheel shows "Start or Back". On the parent code's screens Start/Pause does what OK does (the next digit, or the
option picked). Removing the parent code asks first: Start/Pause says yes, Back says no. In a bank, turning past the
most or least the bank can take nudges the bottom line a pixel, with a soft low note.

The first launch shows one card for each control, with a picture of that button (a held button is lit amber). Each press moves on one card and does nothing else; Back puts the
cards away and stays in the app. They count as seen once the last card has shown, and Show tips can bring them back at
every launch. On the 72x16 display the button is called Start. Wherever the front display names a control (the tips,
"Start: yes  Back: no", "Start or Back", "OK: next" beside the parent code's digits), the control's name is blue.

## Settings

| Setting | What it does |
| --- | --- |
| Child 1 to Child 4 | One row each on the bar's Setup screen, opening to the child's **Name** (up to 12 letters; ten fit whole everywhere) and **Minutes**, a list: None, Add 5, 10, 15, 30 or 60, Take 5, 10, 15 or 30. Picking an amount, in the web page or on the bar's Setup screen, adds or takes it once, within a few seconds, and the bar shows it. To give the same again, pick None, then the amount. |
| Children shown | One to four. |
| Daily minutes, Each day | Minutes given every morning: Top up fills each bank up to them, Add puts them on top. |
| Wheel step | Minutes one click of the wheel adds or takes. |
| Edit on the bar | Off: minutes change only from the web page, so the wheel can't add time. |
| Sounds | Button and feedback sounds. The alarm always rings, at the bar's own volume. |
| Everyone | The same list, for every child shown. |
| Reset code | Typed in the web page: "reset" removes a forgotten parent code. |
| Show tips | Once (the first launch) or Always (every launch). |

The web page is the BUSY Bar's own, at the bar's address on the home network (the back display shows it): open the
Apps tab, then Minute Bank. The app reads its settings every few
seconds while it is open, so a change shows within moments; while it is closed, it is carried out at the next launch.

## How it is built

The app is strict TypeScript, built with `busy-cli` and run by the BUSY Bar's JavaScript engine.

`main.ts` only wires the parts together: which screen shows, what each control does there, and when the app wakes.
Every other module has one job:

| Module | Its job |
| --- | --- |
| `bank.ts` | The rules of one bank and its clock: start, stop, add, run out, a new day. Pure functions. |
| `banks.ts` | Every child's bank over time: kept up to date with the day and the bar's clock, saved when something happens. |
| `grant.ts` | Reads the minutes a Minutes list asks for. Pure. |
| `webpage.ts`, `settle.ts` | Acts on what a parent picks or types in the web page (each child's Minutes, Everyone, Reset code), once, when it changes. |
| `gate.ts` | The parent code: checking it, locking again, the wait after wrong codes. |
| `code.ts` | The parent code's screens: dialling it, setting, changing and removing it. |
| `jar.ts` | A child's bank on the bar: the wheel chooses minutes, OK puts them in. |
| `alarm.ts` | The bell that rings until Start or Back answers it: once a minute after two minutes, quiet after an hour; when it takes the screen and what each control does while it shows. |
| `input.ts` | What a control means: turn, OK, Start, Back, pressed or held; a hold where none is wanted. Pure. |
| `cards.ts`, `notices.ts` | Words shown for a moment, one after another, and what each one says. |
| `hints.ts` | The first launch's tips, one control each: one card per press, Back puts them away. |
| `buttons.ts` | The pictures of the bar's buttons on the tip cards (the wheel, the Start/Pause plate, Back), and control names in blue. |
| `band.ts` | The band that crosses the board when Start is held. |
| `views.ts` | Every screen of the front display, as display elements. |
| `back.ts` | The back display: the day's ledger and the controls in words. |
| `widths.ts` | Each letter's width in the bar's small and normal fonts, to place words and fit names. |
| `screen.ts` | The one way to the displays: one request at a time, only what changed, one request per screen change. |
| `config.ts`, `store.ts` | The settings, and what the app remembers between launches. |
| `skew.ts`, `sound.ts`, `timer.ts` | The bar's clock against the app's, the sounds, and the one kind of timer. |

A few choices worth knowing:

- **The BUSY Bar keeps the time.** A running clock is a firmware countdown element, so it ticks smoothly with no
  work from the app. The app stores only the moment each clock runs out, and wakes for what happens next (five
  minutes left, one minute left, the end, a new day) instead of every second.
- **Two clocks agree.** The display counts on the bar's own clock, the app's timers on another; `skew.ts` measures
  the gap at launch so a clock runs out on the same second the alarm rings.
- **Every timer is a `createTimer()`** (`timer.ts`): the one place that knows a timer that already fired must not
  be cleared.
- **The display is sent only what changed**, one request at a time; a clock set anew is drawn under a fresh element
  id so it shows at once.
- **One request swaps the screen.** What a new screen no longer has is moved off the display in the same draw as the
  new elements, then cleared, so old and new never show together and the display is never left empty.
- **A small device client** (`shared/device.ts`) makes the seven calls the app needs (draw, clear, settings, play
  and stop a sound, the bar's address, the bar's time) with plain `fetch`, under the device library's names. The
  library's own client loads all of the bar's API calls, about 27 KiB of code held for the whole run; without it the
  app fits the default 128 KiB heap, peaking near 96 KiB.
- **A refusal is expected, not an error.** Firmware 1.5.1 refuses draws and clears while a BUSY or custom timer is
  active or paused. A refused clear leaves the old elements off the display, cleared with a later frame; a refused
  draw keeps the newest frame and sends it again every few seconds until the bar takes it. Neither is logged.
- **Storage is written only when something happens** (a clock started or stopped, minutes added), never while a
  clock merely runs.

## Tests

The rules of a bank, the Minutes lists, the parent code's lockout, what each control means, the tips, the
wheel's limits and wrap-around, the alarm's hour and controls, the board's margin, the help lines and names (measured in the bar's own font), the blue
control names and the screen helper (against a made-up bar that refuses to clear or draw) are tested in
`tests/` on a computer with Node 24 or later, which runs TypeScript as it is (nothing to install):

```sh
npm test
```

## Art and sound

Everything is made by the scripts in `tools/`, drawn pixel by pixel in code:

- `tools/make_art.py`: the animations (the jars, the coin drop, the padlock, the bell and its red sweep, the
  warning, the coin rain of a new day, the pause and start bands). It needs Pillow and the BUSY Bar firmware's own
  encoder (`scripts/seq2anim.py` of the busybar-firmware repository); `--sheets <folder>` also writes enlarged previews.
  `--icons` draws the two app icons instead, the same jar of coins: a metal lid, glass and gold coins on the front,
  one gray on the back.
- `tools/make_sounds.py`: the sounds, computed as plain tones; it needs only Python. The button cues (start, stop,
  nope) sit near the bar's own button click, about -13 dBFS; the five-minute chime is about -11 and the bell about
  -8, as loud as the bar's own alarm sounds; the edge note for a turn past a bank's limit is soft (about -22).
- `tools/text_width.py`: how wide a text comes out in one of the bar's fonts, from busy-lib's own width tables.
  The letter widths in `src/widths.ts` come from the same tables. Letter widths are measured from the BUSY Bar's
  built-in fonts (SIL Open Font License 1.1, based on Ark Pixel Font, © 2021 TakWolf, © 2024-2026 Flipper FZCO).

## Building

```sh
npm install
npm run typecheck
npm run build         # dist/io.github.deepshift-dev.minbank.tgz
```

`npm run app:install` and `npm run app:run` put it on a BUSY Bar connected over USB (add `-- --addr <host>` for one
on Wi-Fi). It was developed in the BUSY Bar Emulator and is emulator-tested on firmware 1.5.1 and 1.4.1.

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub.

## Licence

MIT.
