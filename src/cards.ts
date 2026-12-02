// Words shown for a moment over the board, one after another: minutes added from the web page, a warning of a
// clock's last minutes, the day's minutes arriving, an empty bank, what became of the parent code.
import type { Sound } from "./sound.ts";
import { createTimer } from "./timer.ts";
import { AMBER, GOLD, RED, type Card } from "./views.ts";

/** How long a card stays when it does not say otherwise, the first launch's tip cards too. */
export const CARD_MS = 2600;

export interface Cards {
  /** The card that is showing; undefined when none is. */
  current(): Card | undefined;
  /** Shows the card at once, or after the ones already waiting. */
  push(card: Card): void;
  /** Puts every card away; the caller draws what is under them. */
  clear(): void;
}

/** The status lights blink in the color of a card's sound as it shows. */
function blink(card: Card): string | undefined {
  if (card.sound === "coin") return GOLD;
  if (card.sound === "nope") return RED;
  if (card.sound === "warn" || card.sound === "warn5") return AMBER;
  return undefined;
}

export function createCards(play: (sound: Sound) => void, draw: (led?: string) => void): Cards {
  let queue: Card[] = [];
  const timer = createTimer();

  const show = (): void => {
    const card = queue[0];
    if (card === undefined) {
      draw();
      return;
    }
    if (card.sound !== undefined) play(card.sound);
    draw(blink(card));
    timer.start(card.ms ?? CARD_MS, () => {
      queue.shift();
      show();
    });
  };

  return {
    current: () => queue[0],
    push(card: Card): void {
      queue.push(card);
      if (queue.length === 1) show();
    },
    clear(): void {
      queue = [];
      timer.cancel();
    },
  };
}
