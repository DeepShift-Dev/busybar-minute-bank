// The parent code on the bar: dialling it to open a bank, setting, changing and removing it, and locking the banks
// again after 20 seconds without a control. The code itself, its checking and the wait after wrong codes are in
// gate.ts; this module is the screens around it.
import { LOCK_AFTER_MS, createGate, type Purpose } from "./gate.ts";
import type { Intent } from "./input.ts";
import { codeCard, unlockedCard } from "./notices.ts";
import { createTimer } from "./timer.ts";
import { CODE_OPTIONS, type Card, type Mode } from "./views.ts";

/** What the code's screens need from the app. */
export interface CodeHost {
  readonly mode: () => Mode;
  readonly setMode: (mode: Mode) => void;
  /** Closes whatever is open, back to the board. */
  readonly toBoard: () => void;
  /** Opens the chosen child's bank. */
  readonly openBank: () => void;
  /** Shows a card for a moment. */
  readonly show: (card: Card) => void;
  readonly draw: () => void;
  /** The chosen child's name, for the card that opens their bank. */
  readonly childName: () => string;
  /** Whether minutes can be changed on the bar: if not, a bank opens without the code, since it changes nothing. */
  readonly onBar: () => boolean;
}

export interface ParentCode {
  readonly purpose: Purpose;
  readonly digits: readonly number[];
  /** Which of the code's options the wheel is on. */
  readonly option: number;
  isSet(): boolean;
  /** OK on the board: the chosen child's bank, behind the code when one is set. */
  openBank(): void;
  /** OK held on the board: set a code, or dial the one that is set to change or remove it. */
  hold(): void;
  /** A control while a code is dialled: Start/Pause moves on as OK does. */
  dial(intent: Intent): void;
  /** A control on the code's options: Start/Pause chooses as OK does. */
  choose(intent: Intent): void;
  /** A control while "Remove code?" asks: only Start/Pause says yes, Back says no. */
  confirm(intent: Intent): void;
  /** A control was used behind the code: the banks lock that much later. */
  touch(): void;
  /** Removes the code; true when one was set. */
  remove(): boolean;
  /** Stops the lock's timer, on leaving. */
  cancel(): void;
}

/** A wait in words, short enough for a card: "Wait 30 s", "Wait 2 min". */
function waitText(seconds: number): string {
  return seconds < 60 ? `Wait ${seconds} s` : `Wait ${Math.ceil(seconds / 60)} min`;
}

export function createParentCode(host: CodeHost, report: (err: unknown) => void): ParentCode {
  const gate = createGate(report);
  const lockTimer = createTimer();
  let option = 0;

  /** Shows a word about the code over the board. */
  const say = (title: string, text: string, good: boolean, icon?: "lock" | "unlock" | "shake"): void => {
    host.setMode("board");
    host.show(codeCard(title, text, good, icon));
  };

  /** The banks lock: a bank or one of the code's screens that is open closes, and what was being done is dropped. */
  const lock = (): void => {
    gate.shut();
    const mode = host.mode();
    if (mode !== "bank" && mode !== "code" && mode !== "menu" && mode !== "confirm") return;
    host.toBoard();
    host.draw();
  };

  const touch = (): void => {
    if (!gate.isSet()) return;
    gate.touch(Date.now());
    lockTimer.start(LOCK_AFTER_MS, lock);
  };

  const remove = (): boolean => {
    const had = gate.isSet();
    gate.set(null);
    lockTimer.cancel();
    return had;
  };

  /** Asks for a code to be dialled, from its first digit; after too many wrong ones, says how long to wait first. */
  const ask = (why: Purpose): void => {
    const wait = why === "new" ? 0 : gate.waitLeft(Date.now());
    if (wait > 0) {
      say("Locked", waitText(wait), false, "shake");
      return;
    }
    gate.begin(why);
    host.setMode("code");
    // A code left half dialled is put away like an open bank; it opens nothing by itself.
    if (gate.isSet()) lockTimer.start(LOCK_AFTER_MS, lock);
    host.draw();
  };

  /** The last digit was dialled: a new code is set, or the one dialled is held against the code. */
  const dialled = (): void => {
    const now = Date.now();
    const verdict = gate.verdict(now);
    if (verdict === "set") {
      lockTimer.cancel();
      say("Code set", "Banks locked", true);
    } else if (verdict === "wrong") {
      const wait = gate.waitLeft(now);
      say("Locked", wait > 0 ? waitText(wait) : "Wrong code", false, "shake");
    } else if (gate.purpose === "open") {
      host.openBank();
      host.show(unlockedCard(host.childName()));
    } else {
      option = 0;
      host.setMode("menu");
      touch();
      host.show(unlockedCard("Parent code"));
    }
  };

  return {
    get purpose() {
      return gate.purpose;
    },
    get digits() {
      return gate.digits;
    },
    get option() {
      return option;
    },
    isSet: () => gate.isSet(),

    openBank() {
      if (host.onBar() && !gate.isOpen(Date.now())) ask("open");
      else host.openBank();
    },

    hold() {
      ask(gate.isSet() ? "options" : "new");
    },

    dial(intent) {
      if (gate.isSet()) lockTimer.start(LOCK_AFTER_MS, lock);
      if (intent.kind === "turn") gate.turn(intent.delta);
      else if ((intent.kind === "ok" || intent.kind === "start") && !gate.next()) {
        dialled();
        return;
      } else if (intent.kind === "back" && !gate.back()) {
        host.setMode("board");
      }
      host.draw();
    },

    choose(intent) {
      touch();
      if (intent.kind === "turn") option = (option + intent.delta + CODE_OPTIONS.length) % CODE_OPTIONS.length;
      else if (intent.kind === "back") host.setMode("board");
      else if (intent.kind === "ok" || intent.kind === "start") {
        if (option === 0) {
          ask("new");
        } else {
          // Removing the code opens every bank to anyone: it is asked once more.
          host.setMode("confirm");
          host.draw();
        }
        return;
      }
      host.draw();
    },

    confirm(intent) {
      touch();
      if (intent.kind === "start") {
        remove();
        say("Unlocked", "Code removed", true, "unlock");
        return;
      }
      if (intent.kind === "back") host.setMode("menu");
      host.draw();
    },

    touch,
    remove,
    cancel: () => lockTimer.cancel(),
  };
}
