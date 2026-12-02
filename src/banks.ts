// Every child's bank over time: the saved banks, kept up to date with the clock, the day and the BUSY Bar's own
// clock, and written back when something happens. The rules of one bank are in bank.ts; this module applies them
// to all of them and tells the app what happened, so the app only decides what to show and play.
import { add, newDay, ranOut, remaining, running, start, stop, usedToday } from "./bank.ts";
import type { Config } from "./config.ts";
import { loadBank, saveBank, today } from "./store.ts";
import { CHILD_COLORS, LOW_SECONDS, type ChildView } from "./views.ts";

/** A running clock chimes when it has this many seconds left, as it did at five minutes. */
const LAST_MINUTE = 60;

/** How far a clock is into its last minutes: 0 not yet, 1 under five minutes, 2 under one. */
function lowness(seconds: number): number {
  return seconds <= LAST_MINUTE ? 2 : seconds <= LOW_SECONDS ? 1 : 0;
}

/** What bringing the banks up to now found. */
export interface Settled {
  /** A new day began and gave minutes. */
  readonly dawned: boolean;
  /** The children whose clocks have just come to their last five minutes, and to their last one. */
  readonly lastFive: readonly number[];
  readonly lastOne: readonly number[];
}

/** What a press of Start did to a child's clock. */
export type Toggled = "started" | "stopped" | "empty";

export interface Banks {
  /** A child as the screens show it. */
  view(place: number, now: number): ChildView;
  /** The shown children the alarm rings for: their clocks ran out and Start was not pressed since. */
  ringing(): number[];
  /** When the latest of their clocks ran out, in ms since 1970 on the app's clock; 0 when none did. */
  ranOutAt(): number;
  /** Start answered the alarm: it stops for every child it rang for, who are returned. */
  answer(): number[];
  /** Brings the banks up to now: a new day, clocks that ran out (also while the app was closed), last minutes. */
  settle(): Settled;
  /** How long until something next happens to a clock, or the ledger's next minute, or a new day, in ms. */
  nextWake(now: number): number;
  /** Start on a child: the clock starts, or stops. */
  toggle(place: number): Toggled;
  /**
   * Start held: every running clock pauses, and the banks remember which; held again, those start again (everyone
   * with minutes when nothing was paused). The places that changed; none when nobody had a minute.
   */
  toggleAll(): { readonly paused: boolean; readonly changed: readonly number[] };
  /** Adds minutes to a bank, or takes them; the seconds it really changed by. */
  add(place: number, minutes: number): number;
  /** The seconds left in a bank now. */
  left(place: number): number;
  /** The BUSY Bar's clock was measured: running clocks end on its whole seconds from now on. */
  setSkew(measured: number): void;
  /** Writes the banks; also after a change made through `add`. */
  save(): void;
}

export function createBanks(config: () => Config, report: (err: unknown) => void): Banks {
  const saved = loadBank();
  const children = saved.children;
  /** Per child: goes up whenever its clock is set anew, so the display draws it at once. */
  const clocks = children.map(() => 0);
  /** Per child: how far into its last minutes it has chimed. */
  const chimed = children.map(() => 0);
  /** How far the BUSY Bar's clock, which counts the display's clocks, is ahead of the app's, in ms. */
  let skew = 0;
  /** False until the banks were first brought up to now: warnings a clock reached before are not given. */
  let settled = false;

  const save = (): void => {
    try {
      saveBank(saved);
    } catch (err) {
      report(err);
    }
  };

  const shown = (): number[] => children.slice(0, config().children).map((_child, place) => place);

  /** A clock was set anew: it is drawn at once, and chimes only for the last minutes it has yet to reach. */
  const renew = (place: number): void => {
    clocks[place] += 1;
    chimed[place] = lowness(remaining(children[place], Date.now(), skew));
  };

  return {
    view(place, now) {
      const child = children[place];
      return {
        name: config().names[place],
        color: CHILD_COLORS[place],
        left: remaining(child, now, skew),
        due: running(child) ? Math.round((child.until + skew) / 1000) : 0,
        used: usedToday(child, now, skew),
        clock: clocks[place],
        paused: !running(child) && saved.paused.indexOf(place) >= 0,
      };
    },

    ringing: () => shown().filter((place) => children[place].alarm > 0),

    ranOutAt: () => shown().reduce((latest, place) => Math.max(latest, children[place].alarm), 0),

    answer() {
      const places = shown().filter((place) => children[place].alarm > 0);
      for (const place of places) children[place].alarm = 0;
      save();
      return places;
    },

    settle() {
      const { children: count, daily, topUp } = config();
      const now = Date.now();
      let changed = false;
      let dawned = false;
      const low: number[][] = [[], [], []];
      if (saved.day !== today()) {
        dawned = daily > 0;
        children.forEach((child, place) => {
          newDay(child, daily * 60, topUp, now, skew);
          clocks[place] += 1;
        });
        saved.day = today();
        saved.paused = [];
        changed = true;
      }
      children.forEach((child, place) => {
        if (place >= count && child.alarm > 0) {
          // A child the settings no longer show is not rung for later, when they are shown again.
          child.alarm = 0;
          changed = true;
        }
        if (!running(child)) return;
        if (place >= count) {
          // Nor does their clock run on unseen.
          stop(child, now, skew);
          changed = true;
        } else if (ranOut(child, now)) {
          chimed[place] = 0;
          changed = true;
        } else {
          const reached = lowness(remaining(child, now, skew));
          if (reached > chimed[place]) {
            chimed[place] = reached;
            // When the app opens, a clock already in its last minutes is not warned about again: it is on the board.
            if (settled) low[reached].push(place);
          }
        }
      });
      settled = true;
      if (changed) save();
      return { dawned, lastFive: low[1], lastOne: low[2] };
    },

    nextWake(now) {
      const midnight = new Date(now);
      midnight.setHours(24, 0, 1, 0);
      let wait = midnight.getTime() - now;
      for (const child of children) {
        if (!running(child)) continue;
        const left = child.until - now;
        // The ledger tells whole minutes: once a minute is enough for it.
        const waits = [left, left - LOW_SECONDS * 1000, left - LAST_MINUTE * 1000, left % 60000];
        for (const each of waits) if (each > 0 && each < wait) wait = each;
      }
      return wait;
    },

    toggle(place) {
      const child = children[place];
      const now = Date.now();
      let result: Toggled;
      if (running(child)) {
        stop(child, now, skew);
        result = "stopped";
      } else if (start(child, now, skew)) {
        result = "started";
      } else {
        return "empty";
      }
      renew(place);
      save();
      return result;
    },

    toggleAll() {
      const now = Date.now();
      const places = shown();
      const runs = places.filter((place) => running(children[place]));
      const paused = runs.length > 0;
      let changed: number[];
      if (paused) {
        for (const place of runs) stop(children[place], now, skew);
        // Clocks paused before and not started since stay remembered with these.
        for (const place of saved.paused) if (runs.indexOf(place) < 0 && place < places.length) runs.push(place);
        saved.paused = runs;
        changed = runs;
      } else {
        const wanted = saved.paused.filter((place) => place < places.length);
        saved.paused = [];
        changed = (wanted.length > 0 ? wanted : places).filter((place) => start(children[place], now, skew));
      }
      changed.forEach(renew);
      save();
      return { paused, changed };
    },

    add(place, minutes) {
      const moved = add(children[place], minutes * 60, Date.now(), skew);
      renew(place);
      return moved;
    },

    left: (place) => remaining(children[place], Date.now(), skew),

    setSkew(measured) {
      skew = measured;
      // Running clocks are told to the display anew, ending on a whole second of the BUSY Bar's own clock, so a
      // clock started before the measuring still runs out on the second its alarm rings.
      children.forEach((child, place) => {
        if (!running(child)) return;
        child.until = Math.round((child.until + skew) / 1000) * 1000 - skew;
        clocks[place] += 1;
      });
    },

    save,
  };
}
