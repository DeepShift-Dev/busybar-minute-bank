// The words shown for a moment over the board (cards.ts shows them one after another): a warning of a clock's last
// minutes, the day's minutes arriving, an empty bank, minutes from the web page, what became of the parent code.
import { AMBER, GOLD, GREEN, RED, WHITE, jarIcon, jarLevel, type Card, type Who } from "./views.ts";

/** How long the warning plays: the length of its animation. */
const WARNING_MS = 3000;
/** How long the padlock takes to open before what it opened shows. */
const UNLOCK_MS = 900;
/** How long the day's minutes are shown arriving: the length of the coin rain. */
const NEW_DAY_MS = 2500;

/**
 * Five minutes, then one minute, left: a band sweeps the display over the names of the children it is for. The
 * five-minute one has the longer chime (`warn5`), the one-minute one the short double note.
 */
export function warningCard(who: readonly Who[], text: string, sound: "warn5" | "warn" = "warn"): Card {
  return { title: "", color: WHITE, who, text, textColor: AMBER, icon: "warn", loop: false, wide: true, sound, ms: WARNING_MS };
}

/** The day's minutes arrive: coins rain across the display. */
export function newDayCard(daily: number, topUp: boolean, children: number): Card {
  const each = children > 1 ? " each" : "";
  const text = topUp ? `Up to ${daily} min` : `+${daily} min${each}`;
  return { title: "New day", color: GOLD, text, textColor: GREEN, icon: "rain", loop: false, wide: true, sound: "coin", ms: NEW_DAY_MS };
}

/** A press of Start that can start nothing says why, and what to do: "Empty: OK adds", "Nothing to pause". */
export function emptyCard(title: string, color: string, text: string): Card {
  return { title, color, text, textColor: RED, icon: "jar0", loop: true, sound: "nope" };
}

/** What became of the parent code: set, removed, a wrong code, a wait. */
export function codeCard(title: string, text: string, good: boolean, icon: "lock" | "unlock" | "shake" = "lock"): Card {
  return { title, color: good ? GREEN : RED, text, textColor: WHITE, icon, loop: icon === "lock", sound: good ? "start" : "nope" };
}

/** The right code: the padlock opens for a moment over what it opened. */
export function unlockedCard(text: string): Card {
  return { title: "Unlocked", color: GREEN, text, textColor: WHITE, icon: "unlock", loop: false, sound: "start", ms: UNLOCK_MS };
}

/** How long a bank closed with minutes still dialled says they were not put in. */
const DROPPED_MS = 1200;

/** Back closed a bank with minutes dialled and not put in: they are dropped, and the card says so. */
export function droppedCard(name: string, color: string, minutes: number, left: number): Card {
  // "min" leaves the line once there are three digits, so the words still fit beside the jar.
  const amount = Math.abs(minutes) >= 100 ? String(Math.abs(minutes)) : `${Math.abs(minutes)} min`;
  const text = `${amount} not ${minutes > 0 ? "added" : "taken"}`;
  return { title: name, color, text, textColor: AMBER, ...jarIcon(jarLevel(left), false), ms: DROPPED_MS };
}

/**
 * Minutes from the web page, as the bank really took them: a full bank takes no more and an empty one gives no
 * more, and the card says so. `moved` is the most seconds any of the banks changed by; `left` what the first holds now.
 */
export function grantCard(title: string, color: string, minutes: number, moved: number, left: number): Card {
  const shown = Math.round(Math.abs(moved) / 60);
  const adds = minutes > 0;
  if (shown === 0) {
    return { title, color, text: adds ? "Bank is full" : "Bank is empty", textColor: AMBER, ...jarIcon(jarLevel(left), adds), sound: "nope" };
  }
  return {
    title,
    color,
    text: `${adds ? "+" : "-"}${shown} min`,
    textColor: adds ? GREEN : RED,
    ...jarIcon(jarLevel(left), adds),
    sound: adds ? "coin" : undefined,
  };
}
