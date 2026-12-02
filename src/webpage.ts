// The settings a parent changes in the BUSY Bar's web page (or on its Setup screen) to act, not to set: each child's
// Minutes list, the Everyone list and the Reset code box. The app cannot clear a setting, so it remembers the last
// value it carried out from each and acts only on a new one, once it has stopped changing (settle.ts). A list's
// None (0) does nothing; it is how a parent gives the same amount twice: None, then the amount again.
import type { Config } from "./config.ts";
import { readMinutes } from "./grant.ts";
import { codeCard, grantCard } from "./notices.ts";
import { createPick, createSettle, type Settle } from "./settle.ts";
import { markTextSeen, MAX_CHILDREN, seenText } from "./store.ts";
import { CHILD_COLORS, WHITE, type Card } from "./views.ts";

/** What the web page's fields need from the app. */
export interface WebPageHost {
  /** Adds minutes to a bank, or takes them; the seconds it really changed by. */
  readonly addMinutes: (place: number, minutes: number) => number;
  readonly left: (place: number) => number;
  /** The banks changed: write them and work out when to wake. */
  readonly changed: () => void;
  /** Removes the parent code; true when one was set. */
  readonly removeCode: () => boolean;
  /** True while the alarm rings: it keeps the display, so nothing is shown over it. */
  readonly alarm: () => boolean;
  readonly show: (card: Card) => void;
  /** Puts away the cards showing, for a word that replaces them. */
  readonly clearCards: () => void;
  /** Back to the board, for the word about the code. */
  readonly toBoard: () => void;
}

export interface WebPage {
  /** Carries out what is new in the settings read at `now` (ms): a pick at once, the Reset code once it has settled. */
  apply(config: Config, now: number): void;
}

/** Where the last value carried out from each setting is kept (the app's storage; a made-up one in tests). */
export interface WebPageMemory {
  readonly seen: (name: string) => string | null;
  readonly markSeen: (name: string, value: string) => void;
}

/** A Minutes list left at None. */
const NONE = "0";
/** Whether a list's value asks for anything. */
const asks = (value: string): boolean => value !== "" && value !== NONE;

const STORE: WebPageMemory = { seen: seenText, markSeen: markTextSeen };

export function createWebPage(host: WebPageHost, report: (err: unknown) => void, memory: WebPageMemory = STORE): WebPage {
  /** Remembers a value as carried out; a failed write never stops it being carried out. */
  const remember = (name: string) => (value: string) => {
    try {
      memory.markSeen(name, value);
    } catch (err) {
      report(err);
    }
  };
  const pick = (name: string): Settle => createPick(memory.seen(name), remember(name));
  const childLists: Settle[] = [];
  for (let place = 0; place < MAX_CHILDREN; place += 1) childLists.push(pick(`c${place + 1}`));
  const everyoneList = pick("all");
  const resetBox = createSettle(memory.seen("reset"), remember("reset"));

  /** The way out of a forgotten code: only someone who can open the web page has it. */
  const resetCode = (): void => {
    const had = host.removeCode();
    if (host.alarm()) return;
    // A code being dialled, or its options, have nothing left to ask for.
    host.clearCards();
    host.toBoard();
    host.show(codeCard("Unlocked", had ? "Code removed" : "No code set", true, "unlock"));
  };

  /** Minutes from a list: for one place, or for every place shown (-1). A card says what the banks took. */
  const grant = (value: string, who: number, config: Config): void => {
    const quiet = host.alarm();
    const title = who < 0 ? "Everyone" : config.names[who];
    const color = who < 0 ? WHITE : CHILD_COLORS[who];
    const minutes = readMinutes(value);
    // Not a value the list offers (a settings file edited by hand): nothing to give.
    if (minutes === null) return;
    const places: number[] = [];
    for (let place = 0; place < config.children; place += 1) if (who < 0 || who === place) places.push(place);
    const moved = places.map((place) => host.addMinutes(place, minutes));
    host.changed();
    if (quiet) return;
    const most = moved.reduce((top, seconds) => (Math.abs(seconds) > Math.abs(top) ? seconds : top), 0);
    host.show(grantCard(title, color, minutes, most, host.left(places[0])));
  };

  return {
    apply(config, now) {
      childLists.forEach((field, place) => {
        const value = config.adds[place];
        // The list of a child the board does not show is read, so it is not carried out later by surprise, but gives nothing.
        if (field.read(value, now) && asks(value) && place < config.children) grant(value, place, config);
      });
      if (everyoneList.read(config.everyone, now) && asks(config.everyone)) grant(config.everyone, -1, config);
      if (resetBox.read(config.reset, now) && config.reset.toLowerCase().indexOf("reset") === 0) resetCode();
    },
  };
}
