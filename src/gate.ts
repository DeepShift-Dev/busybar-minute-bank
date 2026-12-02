// The parent code: three digits that keep the banks shut. It is kept in the app's own storage (store.ts), not in the
// settings, where the BUSY Bar's Setup screen would show it to anyone.
//
// Once it is dialled, the banks stay open while a control is used, and lock again after 20 seconds without one.
// After three wrong codes in a row the gate makes the next try wait: 30 seconds, then twice as long each time, up to
// five minutes. The wait is saved, so leaving the app and coming back does not cut it short.
import { CODE_DIGITS, loadCode, loadMisses, saveCode, saveMisses } from "./store.ts";

/** With a code set, the banks lock again when no control was used for this long. */
export const LOCK_AFTER_MS = 20000;
/** Wrong codes in a row that cost nothing; each one after them makes the next try wait. */
const FREE_TRIES = 3;
const FIRST_WAIT_MS = 30000;
const LONGEST_WAIT_MS = 5 * 60000;

/** Why a code is being dialled: to open a bank, to get at the code's own options, or to set a new one. */
export type Purpose = "open" | "options" | "new";

/** What came of a dialled code: a new one set, the right one, or a wrong one. */
export type Verdict = "set" | "right" | "wrong";

export interface Gate {
  /** True when a code is set. */
  isSet(): boolean;
  /** True when a bank may open without the code being dialled: none is set, or it was dialled a moment ago. */
  isOpen(now: number): boolean;
  /** A control was used behind the code: the banks lock that much later. */
  touch(now: number): void;
  /** The banks lock now. */
  shut(): void;
  /** Sets a new code; null takes it away. */
  set(next: string | null): void;
  /** The seconds before another code may be tried after too many wrong ones; 0 when one may be tried now. */
  waitLeft(now: number): number;
  /** Starts dialling a code, from its first digit. */
  begin(why: Purpose): void;
  readonly purpose: Purpose;
  /** The digits dialled so far, the last of them the one the wheel is on. */
  readonly digits: readonly number[];
  /** The wheel turns the digit it is on. */
  turn(delta: number): void;
  /** On to the next digit; false when this was the last, and the code is ready for `verdict`. */
  next(): boolean;
  /** Back to the digit before; false when there was none, and the dialling is given up. */
  back(): boolean;
  /** Holds the dialled code against the code, or sets it when a new one was being dialled. */
  verdict(now: number): Verdict;
}

export function createGate(report: (err: unknown) => void): Gate {
  let code = loadCode();
  let unlockedAt = 0;
  let digits: number[] = [0];
  let purpose: Purpose = "open";
  let { misses, until } = loadMisses();

  const keep = (run: () => void): void => {
    try {
      run();
    } catch (err) {
      report(err);
    }
  };

  const set = (next: string | null): void => {
    code = next;
    unlockedAt = 0;
    misses = 0;
    until = 0;
    keep(() => {
      saveCode(next);
      saveMisses(0, 0);
    });
  };

  return {
    isSet: () => code !== null,
    isOpen: (now) => code === null || now - unlockedAt <= LOCK_AFTER_MS,
    touch(now: number): void {
      if (code !== null) unlockedAt = now;
    },
    shut(): void {
      unlockedAt = 0;
    },
    set,
    waitLeft: (now) => (until > now ? Math.ceil((until - now) / 1000) : 0),
    begin(why: Purpose): void {
      purpose = why;
      digits = [0];
    },
    get purpose(): Purpose {
      return purpose;
    },
    get digits(): readonly number[] {
      return digits;
    },
    turn(delta: number): void {
      const last = digits.length - 1;
      digits[last] = (digits[last] + delta + 10) % 10;
    },
    next(): boolean {
      if (digits.length === CODE_DIGITS) return false;
      digits.push(0);
      return true;
    },
    back(): boolean {
      if (digits.length === 1) return false;
      digits.pop();
      return true;
    },
    verdict(now: number): Verdict {
      const typed = digits.join("");
      if (purpose === "new") {
        set(typed);
        return "set";
      }
      if (typed === code) {
        unlockedAt = now;
        if (misses > 0) {
          misses = 0;
          until = 0;
          keep(() => saveMisses(0, 0));
        }
        return "right";
      }
      misses += 1;
      if (misses >= FREE_TRIES) {
        until = now + Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * Math.pow(2, misses - FREE_TRIES));
      }
      keep(() => saveMisses(misses, until));
      return "wrong";
    },
  };
}
