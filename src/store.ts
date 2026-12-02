// What the app remembers between launches: every child's bank and clock, the day they belong to, the clocks a long
// press of Start paused, the last values carried out from the web page's settings, the parent
// code and its wrong tries, and whether the hint was shown. It is written when something happens
// (a clock started or stopped, minutes added), never while a clock merely runs.
import { MAX_SECONDS, type Child } from "./bank.ts";

const BANK = "bank";
const SEEN = "seen";
const RESET = "reset";
const HINT = "hint";
const CODE = "code";
const MISSES = "miss";

/** How many children the app keeps a bank for; the settings choose how many of them are shown. */
export const MAX_CHILDREN = 4;

/** What a child's bank holds the first time the app is opened: enough to try a clock at once. */
const FIRST_SECONDS = 30 * 60;

export interface Saved {
  /** The day the "used today" counts belong to, as days since 1970 in local time. */
  day: number;
  children: Child[];
  /** The places of the clocks a long press of Start paused, to start again with the next one; empty when none. */
  paused: number[];
}

export function today(): number {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
}

function fresh(): Saved {
  return {
    day: today(),
    children: Array.from({ length: MAX_CHILDREN }, () => ({ left: FIRST_SECONDS, until: 0, used: 0, alarm: 0 })),
    paused: [],
  };
}

/** A key's text; null when it was never written or storage cannot be read. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function count(value: unknown, most: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(most, Math.max(0, Math.round(n))) : 0;
}

/**
 * When a saved alarm began: a time, or 1 as versions before the hour's limit wrote it (the moment is not known, so the
 * alarm counts from now and rings its hour); 0 for none. A time in the future is not believed either.
 */
function alarmFrom(value: unknown): number {
  const at = Number(value);
  if (!Number.isFinite(at) || at <= 0) return 0;
  return at === 1 || at > Date.now() ? Date.now() : at;
}

/** The banks as saved, with whatever is not a sane number put right; fresh ones the first time. */
export function loadBank(): Saved {
  try {
    const text = read(BANK);
    if (text === null) return fresh();
    const saved = JSON.parse(text) as { d?: unknown; k?: unknown; p?: unknown };
    if (!Array.isArray(saved.k)) return fresh();
    const rows: unknown[] = saved.k;
    const out = fresh();
    // A saved day that is missing or not a number counts as today: no daily minutes are given for it.
    if (typeof saved.d === "number" && Number.isFinite(saved.d)) out.day = count(saved.d, 1e7);
    // A clock cannot run out further ahead than a full bank lasts; a time beyond that is not believed.
    const latest = Date.now() + MAX_SECONDS * 1000;
    out.children = out.children.map((child, place) => {
      const row = rows[place];
      if (!Array.isArray(row)) return child;
      const until = Number(row[1]);
      return {
        left: count(row[0], MAX_SECONDS),
        until: Number.isFinite(until) && until > 0 && until <= latest ? until : 0,
        used: count(row[2], 86400),
        alarm: alarmFrom(row[3]),
      };
    });
    if (Array.isArray(saved.p)) {
      const places: unknown[] = saved.p;
      out.paused = places.filter((place): place is number => typeof place === "number" && place >= 0 && place < MAX_CHILDREN);
    }
    return out;
  } catch {
    return fresh();
  }
}

export function saveBank(saved: Saved): void {
  const rows = saved.children.map((child) => [child.left, child.until, child.used, child.alarm]);
  localStorage.setItem(BANK, JSON.stringify({ d: saved.day, k: rows, p: saved.paused }));
}

/**
 * The last value carried out from one of the web page's settings: "reset" (Reset code), "all" (Everyone), or
 * "c1" to "c4" (a child's Minutes); null when none ever was.
 */
export function seenText(box: string): string | null {
  return read(box === "reset" ? RESET : `${SEEN}_${box}`);
}

export function markTextSeen(box: string, text: string): void {
  localStorage.setItem(box === "reset" ? RESET : `${SEEN}_${box}`, text);
}

/** How many digits a parent code has. */
export const CODE_DIGITS = 3;

/**
 * The parent code, or null when none is set. It is kept here and not in the settings, where the BUSY Bar's own
 * Setup screen would show it to anyone.
 */
export function loadCode(): string | null {
  const code = read(CODE);
  return code !== null && code.length === CODE_DIGITS ? code : null;
}

/** Saves the parent code; null takes it away. */
export function saveCode(code: string | null): void {
  localStorage.setItem(CODE, code ?? "");
}

/** Wrong codes in a row, and until when the next try must wait (ms since 1970, 0 for no wait). */
interface Misses {
  misses: number;
  until: number;
}

export function loadMisses(): Misses {
  const none = { misses: 0, until: 0 };
  try {
    const saved: unknown = JSON.parse(read(MISSES) ?? "null");
    if (!Array.isArray(saved)) return none;
    const until = Number(saved[1]);
    return { misses: count(saved[0], 100), until: Number.isFinite(until) ? Math.max(0, until) : 0 };
  } catch {
    return none;
  }
}

export function saveMisses(misses: number, until: number): void {
  localStorage.setItem(MISSES, JSON.stringify([misses, until]));
}

export function hintSeen(): boolean {
  return read(HINT) !== null;
}

export function markHintSeen(): void {
  localStorage.setItem(HINT, "1");
}
