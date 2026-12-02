// The band that crosses the board when Start is held, so pausing or starting everyone reads as everyone and not as
// one clock: amber with two bars for a pause, green with a triangle for a start.
import { createTimer } from "./timer.ts";
import type { Element } from "./screen.ts";
import { wide } from "./views.ts";

/** How long the band takes to cross the board: the length of its animation. */
const BAND_MS = 1000;

export interface Band {
  /** Sends a band across the board. */
  play(paused: boolean): void;
  /** The band while it crosses; none afterwards. */
  readonly elements: Element[];
  cancel(): void;
}

/** `ended` draws the board without the band. */
export function createBand(ended: () => void): Band {
  const timer = createTimer();
  let showing: "pause" | "go" | null = null;
  /** Each band goes under a new element id, so the BUSY Bar plays it from its start. */
  let count = 0;
  return {
    play(paused) {
      showing = paused ? "pause" : "go";
      count += 1;
      timer.start(BAND_MS, () => {
        showing = null;
        ended();
      });
    },
    get elements() {
      return showing === null ? [] : [wide(showing, count)];
    },
    cancel: () => timer.cancel(),
  };
}
