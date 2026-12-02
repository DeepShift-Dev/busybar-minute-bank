// The first launch's tips: one card per control and what it does. They follow each other by themselves; a control
// moves on to the next card at once and does nothing else, so no card is skipped by accident and nothing happens
// by surprise. Back puts them away and stays in the app. They count as seen once the last card has shown or Back
// ended them: an app closed halfway shows them again next time. The Show tips setting can show them at every launch.
import { CARD_MS } from "./cards.ts";
import { createTimer } from "./timer.ts";
import { HINT_CARDS } from "./views.ts";

/**
 * A wheel turn this soon after a card came up does not move it on: one turn of the wheel sends several steps, and
 * the rest of a turn that moved on one card must not skip the next.
 */
export const TURN_GUARD_MS = 600;

export interface Hints {
  /** Starts the cards from the first. */
  start(): void;
  /** A control used while a card shows: the next card, or the end after the last. A turn too soon counts for nothing. */
  step(turn: boolean): void;
  /** Back: the cards end, and count as seen. */
  dismiss(): void;
  /** The cards stop without counting as seen (the alarm, or leaving): they show again next time. */
  stop(): void;
  /** The card showing, from 0; -1 when none is. */
  readonly card: number;
}

/** `changed` runs whenever another card (or none) should be drawn; `seen` once the tips count as seen. */
export function createHints(changed: () => void, seen: () => void, now: () => number = Date.now): Hints {
  const timer = createTimer();
  let card = -1;
  let shownAt = 0;

  const finish = (): void => {
    card = -1;
    timer.cancel();
    changed();
  };

  const next = (): void => {
    if (card + 1 >= HINT_CARDS) {
      finish();
      return;
    }
    card += 1;
    shownAt = now();
    if (card === HINT_CARDS - 1) seen();
    timer.start(CARD_MS, next);
    changed();
  };

  return {
    start() {
      card = -1;
      next();
    },
    step(turn) {
      if (card < 0) return;
      if (turn && now() - shownAt < TURN_GUARD_MS) return;
      next();
    },
    dismiss() {
      if (card < 0) return;
      seen();
      finish();
    },
    stop() {
      card = -1;
      timer.cancel();
    },
    get card() {
      return card;
    },
  };
}
