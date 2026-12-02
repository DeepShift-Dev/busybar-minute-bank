// A child's bank on the bar, drawn as a jar of coins: the wheel chooses minutes to add or take, OK puts them in.
import type { Sound } from "./sound.ts";
import { MAX_SECONDS } from "./bank.ts";
import { createTimer } from "./timer.ts";
import { GOLD, type BankView } from "./views.ts";

/** How long a coin takes to drop into the jar. */
const DROP_MS = 1000;
/** How long "Web page only" stays. */
const REFUSED_MS = 1800;
/** How long a bank says what the wheel does, after it opens. */
const HINT_MS = 2500;
/** A turn past the most or least the bank can take nudges the bottom line for this long. */
const NUDGE_MS = 180;

/** What the bank's screen needs from the app. */
export interface JarHost {
  /** The seconds left in the open bank now. */
  readonly left: () => number;
  /** Adds minutes to the open bank, or takes them, and writes the banks. */
  readonly add: (minutes: number) => void;
  /** Whether minutes can be changed on the bar, and how many a click of the wheel moves. */
  readonly onBar: () => boolean;
  readonly step: () => number;
  readonly play: (sound: Sound) => void;
  readonly draw: (led?: string) => void;
}

export interface Jar {
  /** The bank opens, with nothing chosen yet. */
  open(): void;
  /** Forgets the minutes chosen, as the bank closes. */
  reset(): void;
  /**
   * The wheel: more minutes to add or to take, within what the bank can hold. A turn past that nudges the bottom line
   * a pixel and back, with a soft low note, so it shows even with sounds off.
   */
  turn(clicks: number): void;
  /** OK: the minutes chosen go in or out; false when none were chosen, and the bank should close. */
  confirm(): boolean;
  /** What the bank's bottom line shows. */
  readonly view: BankView;
  cancel(): void;
}

export function createJar(host: JarHost): Jar {
  const dropTimer = createTimer();
  const refusedTimer = createTimer();
  const hintTimer = createTimer();
  const nudgeTimer = createTimer();
  /** The minutes the wheel is about to add, or take when negative. */
  let delta = 0;
  /** -1 or 1 while the bottom line is nudged that way; 0 otherwise. */
  let nudge = 0;
  let dropping = false;
  let refused = false;
  let hint = false;

  return {
    open() {
      delta = 0;
      // The bottom line says what the wheel does for a moment, where the wheel can change minutes.
      hint = host.onBar();
      if (hint) {
        hintTimer.start(HINT_MS, () => {
          hint = false;
          host.draw();
        });
      }
    },

    reset() {
      delta = 0;
      nudge = 0;
      hint = false;
      nudgeTimer.cancel();
      hintTimer.cancel();
    },

    turn(clicks) {
      hint = false;
      hintTimer.cancel();
      if (!host.onBar()) {
        refused = true;
        refusedTimer.start(REFUSED_MS, () => {
          refused = false;
          host.draw();
        });
        return;
      }
      const left = host.left();
      const most = Math.floor((MAX_SECONDS - left) / 60);
      const least = -Math.ceil(left / 60);
      const next = Math.max(least, Math.min(most, delta + clicks * host.step()));
      if (next !== delta || clicks === 0) {
        delta = next;
        return;
      }
      nudge = clicks > 0 ? 1 : -1;
      host.play("edge");
      nudgeTimer.start(NUDGE_MS, () => {
        nudge = 0;
        host.draw();
      });
    },

    confirm() {
      if (delta === 0) return false;
      const added = delta > 0;
      host.add(delta);
      delta = 0;
      if (added) {
        dropping = true;
        host.play("coin");
        dropTimer.start(DROP_MS, () => {
          dropping = false;
          host.draw();
        });
      } else {
        host.play("stop");
      }
      host.draw(added ? GOLD : undefined);
      return true;
    },

    get view() {
      return { delta, dropping, refused, hint, nudge };
    },

    cancel() {
      dropTimer.cancel();
      refusedTimer.cancel();
      hintTimer.cancel();
      nudgeTimer.cancel();
    },
  };
}
