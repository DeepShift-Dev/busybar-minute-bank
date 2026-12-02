// Minute Bank: screen time as a bank of minutes, with every child's clock on the display at once.
//
//   The board    wheel: pick a child        Start: start or stop that child's clock   OK: open the child's bank
//                hold Start: pause every running clock; held again, start just those again
//                hold OK: set, change or remove the parent code (code.ts)                Back: leave
//   A bank       wheel: minutes to add or take (jar.ts)   OK: put them in   Start: the clock   Back: the board
//   The alarm    a clock ran out: it rings until Start or Back is pressed (alarm.ts), naming each child out of time;
//                after an hour it goes quiet and leaves a note of when the time was up, put away by any control
//
// Only the board has hold actions: on every other screen a press held a moment too long is the press (input.ts).
//
// Minutes also come from the BUSY Bar's web page (webpage.ts), read again every few seconds. The BUSY Bar keeps
// the time: a running clock is a countdown element, and the app wakes only for what happens to one (banks.ts).
//
// This file only wires the parts together: which screen shows, what each control does there, and when to draw.
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { createAlarmScreen } from "./alarm.ts";
import { ledgerBack, ledgerTitle } from "./back.ts";
import { createBand } from "./band.ts";
import { createBanks } from "./banks.ts";
import { createCards } from "./cards.ts";
import { createParentCode } from "./code.ts";
import { DEFAULTS, loadConfig, sameConfig, type Config } from "./config.ts";
import { createHints } from "./hints.ts";
import { asPress, decode, wrap, type Intent } from "./input.ts";
import { createJar } from "./jar.ts";
import { droppedCard, emptyCard, newDayCard, warningCard } from "./notices.ts";
import { createScreen, type Element } from "./screen.ts";
import { measureSkew } from "./skew.ts";
import { createPlayer } from "./sound.ts";
import { hintSeen, markHintSeen } from "./store.ts";
import { createTimer } from "./timer.ts";
import { AMBER, CHILD_COLORS, GREEN, WHITE, type ChildView, type Mode } from "./views.ts";
import { alarmFront, bankFront, boardFront, cardFront, codeFront, codeMenuFront, confirmFront, hintFront } from "./views.ts";
import { loadingFront, quietFront } from "./views.ts";
import { createWebPage } from "./webpage.ts";

const APP = manifest.id;

/** How often the settings are read again, for what is typed in the web page. */
const SETTINGS_EVERY_MS = 5000;
/** A wake comes a little after the moment it is for, so the moment has surely passed. */
const WAKE_LATE_MS = 30;
const WAKE_SOONEST_MS = 50;

function main(): void {
  const report = (err: unknown): void =>
    console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);

  let config: Config = DEFAULTS;
  let mode: Mode = "board";
  let cursor = 0;
  /** False until the settings were read once: until then the app does not know how many children there are. */
  let ready = false;
  let stopped = false;
  /** The bar's address on the home network, for where to type what the bar cannot; null until known, or off Wi-Fi. */
  let address: string | null = null;

  const screen = createScreen(APP, device, report);
  const player = createPlayer(APP, () => config.sounds, report);
  const banks = createBanks(() => config, report);
  const cards = createCards((sound) => player.play(sound), (led) => draw(led));
  const hints = createHints(
    () => draw(),
    () => {
      try {
        markHintSeen();
      } catch (err) {
        report(err);
      }
    },
  );
  const alarm = createAlarmScreen({
    player,
    mode: () => mode,
    setMode: (next) => {
      mode = next;
    },
    ranOutAt: () => banks.ranOutAt(),
    ringing: () => banks.ringing(),
    answer: () => banks.answer(),
    pick: (place) => {
      cursor = place;
    },
    clearForAlarm: () => {
      hints.stop();
      jar.reset();
      cards.clear();
    },
    draw: (led) => draw(led),
  });
  const wakeTimer = createTimer();
  const settingsTimer = createTimer();
  const band = createBand(() => draw());

  const jar = createJar({
    left: () => banks.left(cursor),
    add: (minutes) => {
      banks.add(cursor, minutes);
      changed();
    },
    onBar: () => config.onBar,
    step: () => config.step,
    play: (sound) => player.play(sound),
    draw: (led) => draw(led),
  });

  /** Closes whatever is open, back to the board. Minutes dialled in a bank and not put in are dropped, with a word. */
  const toBoard = (): void => {
    const dropped = mode === "bank" ? jar.view.delta : 0;
    jar.reset();
    mode = "board";
    if (dropped !== 0) cards.push(droppedCard(config.names[cursor], CHILD_COLORS[cursor], dropped, banks.left(cursor)));
  };

  const openBank = (): void => {
    mode = "bank";
    jar.open();
    code.touch();
    draw();
  };

  const code = createParentCode(
    {
      mode: () => mode,
      setMode: (next) => {
        mode = next;
      },
      toBoard,
      openBank,
      show: (card) => cards.push(card),
      draw: () => draw(),
      childName: () => config.names[cursor],
      onBar: () => config.onBar,
    },
    report,
  );

  const web = createWebPage(
    {
      addMinutes: (place, minutes) => banks.add(place, minutes),
      left: (place) => banks.left(place),
      changed: () => changed(),
      removeCode: () => code.remove(),
      alarm: () => alarm.shows,
      show: (card) => cards.push(card),
      clearCards: () => cards.clear(),
      toBoard,
    },
    report,
  );

  /** Where to type what the bar cannot, said on the back display: the bar's own address, or its web page. */
  const where = (): string => {
    const page = address !== null ? `at ${address} > Apps` : "in the bar's web page";
    if (mode === "board" && !config.named) return `Type names ${page}`;
    if ((mode === "board" || mode === "bank") && !config.onBar) return `Add minutes ${page}`;
    return "";
  };

  function draw(led?: string): void {
    if (!ready || stopped) return;
    const now = Date.now();
    const children: ChildView[] = [];
    for (let place = 0; place < config.children; place += 1) children.push(banks.view(place, now));
    const card = cards.current();
    let front: Element[];
    if (hints.card >= 0) front = hintFront(hints.card);
    else if (mode === "alarm") front = alarmFront(banks.ringing().map((place) => children[place]), alarm.rings, alarm.nudged);
    else if (mode === "quiet") front = quietFront(banks.ringing().map((place) => children[place]), banks.ranOutAt());
    else if (card !== undefined) front = cardFront(card);
    else if (mode === "code") front = codeFront(code.purpose === "new" ? "New code" : "Enter code", code.digits);
    else if (mode === "menu") front = codeMenuFront(code.option);
    else if (mode === "confirm") front = confirmFront("Remove code?");
    else if (mode === "bank") front = bankFront(children[cursor], jar.view);
    else front = [...boardFront(children, cursor), ...band.elements];
    // The first launch's cards blink no lights.
    screen.show([...front, ...ledgerBack(children, cursor, mode, where())], hints.card >= 0 ? undefined : led);
  }

  /** A warning of a clock's last minutes; while the alarm rings, only its sound: the alarm keeps the display. */
  const warn = (places: readonly number[], text: string, sound: "warn5" | "warn"): void => {
    if (places.length === 0) return;
    if (alarm.shows) player.play(sound);
    else cards.push(warningCard(places.map((place) => ({ name: config.names[place], color: CHILD_COLORS[place] })), text, sound));
  };

  /** Brings the banks up to now and says what happened: a new day, last minutes, a clock run out. */
  const settle = (): void => {
    if (!ready) return;
    const news = banks.settle();
    if (news.dawned && !alarm.shows) cards.push(newDayCard(config.daily, config.topUp, config.children));
    warn(news.lastFive, "5 min left", "warn5");
    warn(news.lastOne, "1 min left", "warn");
    alarm.settle();
  };

  /** Wakes the app for what happens next to a clock, the ledger's next minute, or a new day. */
  const planWake = (): void => {
    wakeTimer.cancel();
    if (!ready || stopped) return;
    wakeTimer.start(Math.max(WAKE_SOONEST_MS, banks.nextWake(Date.now()) + WAKE_LATE_MS), () => {
      settle();
      draw();
      planWake();
    });
  };

  /** The banks changed: written, and the app wakes for what comes next. */
  function changed(): void {
    banks.save();
    planWake();
  }

  /** Start on a child: the clock starts or stops; an empty bank says so. */
  const toggle = (place: number): void => {
    const result = banks.toggle(place);
    if (result === "empty") {
      cards.clear();
      // On the board, OK opens the bank to add minutes; in the bank, or with minutes kept to the web page, it would not.
      const next = mode === "board" && config.onBar ? "Empty: OK adds" : "No minutes";
      cards.push(emptyCard(config.names[place], CHILD_COLORS[place], next));
      return;
    }
    player.play(result === "started" ? "start" : "stop");
    planWake();
    draw(result === "started" ? GREEN : undefined);
  };

  /** Start held: every running clock pauses, or the paused ones start again, and a band crosses the board. */
  const toggleAll = (): void => {
    const { paused, changed: moved } = banks.toggleAll();
    if (moved.length === 0) {
      cards.clear();
      cards.push(emptyCard("Everyone", WHITE, "Nothing to pause"));
      return;
    }
    player.play(paused ? "stop" : "start");
    planWake();
    band.play(paused);
    draw(paused ? AMBER : GREEN);
  };

  /** Takes the settings as just read; first the banks are brought up to now, then the web page's fields acted on. */
  const applySettings = (loaded: Config): void => {
    const differs = !ready || !sameConfig(config, loaded);
    config = loaded;
    ready = true;
    cursor = Math.min(cursor, config.children - 1);
    // A clock that ran out while the app was closed rings, and does not start again from minutes typed meanwhile.
    if (differs) settle();
    web.apply(loaded, Date.now());
    if (differs) {
      planWake();
      draw();
    }
  };

  /** Reads the settings again every few seconds; one failed reading never stops the next. */
  const watchSettings = (): void => {
    settingsTimer.start(SETTINGS_EVERY_MS, () => {
      void loadConfig()
        .then((loaded) => {
          if (!stopped && loaded !== null) applySettings(loaded);
        })
        .catch(report)
        .then(() => {
          if (!stopped) watchSettings();
        });
    });
  };

  const leave = (): void => {
    stopped = true;
    hints.stop();
    cards.clear();
    jar.cancel();
    code.cancel();
    alarm.stop();
    band.cancel();
    for (const timer of [wakeTimer, settingsTimer]) timer.cancel();
    screen.close();
    // Not from inside the handler: with nothing else left, the unbind ends the app while this still runs.
    setTimeout(unbind, 0);
  };

  /** A control on the board. */
  const onBoard = (intent: Intent): void => {
    if (intent.kind === "turn") {
      cursor = wrap(cursor, intent.delta, config.children);
      draw();
    } else if (intent.kind === "start") toggle(cursor);
    else if (intent.kind === "holdStart") toggleAll();
    else if (intent.kind === "ok") code.openBank();
    else if (intent.kind === "holdOk") code.hold();
    else leave();
  };

  /** A control in a bank. */
  const inBank = (intent: Intent): void => {
    code.touch();
    if (intent.kind === "turn") jar.turn(intent.delta);
    else if (intent.kind === "ok") {
      if (jar.confirm()) return;
      toBoard();
    } else if (intent.kind === "start") {
      toggle(cursor);
      return;
    } else if (intent.kind === "back") toBoard();
    draw();
  };

  const unbind = listen("input", (event) => {
    if (stopped || !ready) return;
    const decoded = decode(event);
    if (decoded === null) return;
    const intent = mode === "board" ? decoded : asPress(decoded);
    // Firmware 1.3.1 clears the app's elements on a short Back: the next frame is sent whole.
    if (intent.kind === "back") screen.reset();
    // While the tips show, a control moves on one card and does nothing else; Back puts them away.
    if (hints.card >= 0) {
      if (intent.kind === "back") hints.dismiss();
      else hints.step(intent.kind === "turn");
      return;
    }
    if (alarm.input(intent.kind)) return;
    // Any control puts away the word that is showing.
    cards.clear();
    if (mode === "code") code.dial(intent);
    else if (mode === "menu") code.choose(intent);
    else if (mode === "confirm") code.confirm(intent);
    else if (mode === "bank") inBank(intent);
    else onBoard(intent);
  });

  // The settings say how many children there are: until they are read, a dim placeholder holds the board's place.
  screen.show([...loadingFront(), ...ledgerTitle()]);
  void loadConfig()
    .catch(() => null)
    .then((loaded) => {
      if (stopped) return;
      // Settings that could not be read show the tips once, as the default does.
      if (!hintSeen() || loaded?.tipsAlways === true) hints.start();
      applySettings(loaded ?? DEFAULTS);
      watchSettings();
    })
    .catch(report);
  void device
    .WifiStatusGet()
    .then((wifi) => {
      const ip = wifi.ip_config?.address;
      if (stopped || typeof ip !== "string" || ip === "") return;
      address = ip;
      draw();
    })
    .catch(() => undefined);
  void measureSkew()
    .then((measured) => {
      if (stopped || measured === 0) return;
      banks.setSkew(measured);
      planWake();
      draw();
    })
    .catch(report);
}

main();
