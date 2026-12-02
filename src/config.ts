// The app's settings: how many children, what they are called, how the wheel and the days add minutes, and the
// Minutes lists a parent picks from in the BUSY Bar's web page (one in each child's group, one for everyone). The app reads them when it starts and again
// every few seconds, so a change made in the web page shows on the BUSY Bar without a restart.
import { loadValues } from "@shared/settings";
import { MAX_MINUTES } from "./bank.ts";
import { MAX_CHILDREN } from "./store.ts";

/** The longest name kept: ten letters fit whole on every screen (tests/views.test.ts), twelve fit in most. */
export const MAX_NAME = 12;

export interface Config {
  /** How many children the board shows: 1 to 4. */
  readonly children: number;
  /** A name for each of the four places, whether shown or not. */
  readonly names: readonly string[];
  /** False while no name was typed in the web page: the back display then says where to type them. */
  readonly named: boolean;
  /** The minutes a click of the wheel adds or takes. */
  readonly step: number;
  /** The minutes every child gets at the start of a day; 0 for none. */
  readonly daily: number;
  /** True when each bank is topped up to the daily minutes; false when they are added on top of what is left. */
  readonly topUp: boolean;
  /** Whether minutes can be added and taken on the BUSY Bar itself, or only from the web page. */
  readonly onBar: boolean;
  readonly sounds: boolean;
  /** Each place's Minutes list as it was saved ("0" is None), whether the place is shown or not. */
  readonly adds: readonly string[];
  /** The Everyone list as it was saved. */
  readonly everyone: string;
  /** The "Reset code" field as it was saved. */
  readonly reset: string;
  /** Show tips: true for "Always" (the tips at every launch), false for "Once". */
  readonly tipsAlways: boolean;
}

const NAMES: readonly string[] = ["Kid 1", "Kid 2", "Kid 3", "Kid 4"];

export const DEFAULTS: Config = {
  children: 2,
  names: NAMES,
  named: false,
  step: 5,
  daily: 0,
  topUp: true,
  onBar: true,
  sounds: true,
  adds: ["", "", "", ""],
  everyone: "",
  reset: "",
  tipsAlways: false,
};

/** A name as the BUSY Bar's fonts can draw it: printable ASCII only; nothing left gives the place's own name. */
function nameFrom(value: string | undefined, fallback: string): string {
  let out = "";
  for (const letter of value ?? "") {
    const code = letter.charCodeAt(0);
    if (code >= 32 && code <= 126) out += letter;
  }
  out = out.trim().slice(0, MAX_NAME).trim();
  return out === "" ? fallback : out;
}

function whole(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

/** The settings as saved; null when the BUSY Bar did not answer. */
export async function loadConfig(): Promise<Config | null> {
  const values = await loadValues();
  if (values === null) return null;
  // A group for each child (Child 1 to Child 4): on the BUSY Bar's Setup screen each is one row that opens to
  // the child's Name and Minutes.
  const group = (place: number): Record<string, unknown> => {
    const value = values[`child${place + 1}`];
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  };
  const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const typed = NAMES.map((_name, place) => text(group(place).name));
  return {
    children: whole(values.children, 1, MAX_CHILDREN, DEFAULTS.children),
    names: NAMES.map((name, place) => nameFrom(typed[place], name)),
    named: typed.some((name) => name !== ""),
    step: whole(values.step, 1, 30, DEFAULTS.step),
    daily: whole(values.daily, 0, MAX_MINUTES, DEFAULTS.daily),
    topUp: values.dailymode !== "add",
    onBar: values.bar !== false,
    sounds: values.sounds !== false,
    adds: NAMES.map((_name, place) => text(group(place).add)),
    everyone: text(values.everyone),
    reset: text(values.reset),
    tipsAlways: values.show_tips === "always",
  };
}

/** Whether two readings of the settings say the same. */
export function sameConfig(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
