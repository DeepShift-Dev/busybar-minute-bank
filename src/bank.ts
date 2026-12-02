// A child's bank of minutes, and its clock.
//
// The bank is kept in whole seconds. A clock that runs is not counted down by the app: the app notes the moment it
// will run out, the BUSY Bar's display counts to that moment by itself, and the time left is worked out from it
// whenever it is needed. So a clock keeps running while the app is closed, and is right when the app comes back.
//
// Two clocks tell the time here (see skew.ts): the app's, behind Date.now(), and the BUSY Bar's, which the display
// counts on. `skew` is how far the second is ahead of the first, in ms. Every time left is told as the display
// tells it, in whole seconds of the BUSY Bar's clock, so the app never disagrees with the number on the display.

export interface Child {
  /** The seconds in the bank: as they stand while the clock is stopped, as they stood when it was started while it runs. */
  left: number;
  /** When the running clock runs out, in ms since 1970 on the app's clock; 0 while it is stopped. */
  until: number;
  /** The seconds used today, up to the last time the clock was started. */
  used: number;
  /**
   * When the clock ran out, in ms since 1970 on the app's clock, until someone answers the alarm; 0 when it is not
   * due. The alarm rings for an hour from this moment, then leaves a note of it (see alarm.ts).
   */
  alarm: number;
}

/** The most a bank holds, and the most that can be added at once: ten hours. */
export const MAX_MINUTES = 600;
export const MAX_SECONDS = MAX_MINUTES * 60;

export function running(child: Child): boolean {
  return child.until > 0;
}

/** The seconds left, as the display shows them. */
export function remaining(child: Child, now: number, skew: number): number {
  if (child.until === 0) return child.left;
  return Math.max(0, Math.round((child.until + skew) / 1000) - Math.floor((now + skew) / 1000));
}

/** The seconds used today, the running clock's included. */
export function usedToday(child: Child, now: number, skew: number): number {
  return child.used + (child.until > 0 ? Math.max(0, child.left - remaining(child, now, skew)) : 0);
}

/** Starts the clock; false when the bank is empty. It runs out on a whole second of the BUSY Bar's clock. */
export function start(child: Child, now: number, skew: number): boolean {
  if (child.until > 0) return true;
  if (child.left <= 0) return false;
  child.until = (Math.floor((now + skew) / 1000) + child.left) * 1000 - skew;
  return true;
}

export function stop(child: Child, now: number, skew: number): void {
  if (child.until === 0) return;
  const left = remaining(child, now, skew);
  child.used += Math.max(0, child.left - left);
  child.left = left;
  child.until = 0;
}

/** The clock ran out: the bank is empty, and the alarm is due. */
function expire(child: Child): void {
  child.used += child.left;
  child.left = 0;
  child.alarm = child.until;
  child.until = 0;
}

/** True, and the clock expired, when it ran out by `now`: so also while the app was closed. */
export function ranOut(child: Child, now: number): boolean {
  if (child.until === 0 || child.until > now) return false;
  expire(child);
  return true;
}

/**
 * Adds seconds to the bank, or takes them when negative, within what a bank can hold. A running clock keeps
 * running on what is left; taking all it has stops it, with no alarm. Returns the seconds the bank changed by.
 */
export function add(child: Child, seconds: number, now: number, skew: number): number {
  // A clock that has run out rings, even when minutes arrive before the app noticed: it does not start again.
  ranOut(child, now);
  const wasRunning = child.until > 0;
  stop(child, now, skew);
  const before = child.left;
  child.left = Math.max(0, Math.min(MAX_SECONDS, before + seconds));
  if (wasRunning) start(child, now, skew);
  return child.left - before;
}

/**
 * A new day: nothing is used yet, and the day's minutes are given: topped up to (the bank holds at least that much
 * from now), or added on top of what is left.
 */
export function newDay(child: Child, dailySeconds: number, topUp: boolean, now: number, skew: number): void {
  // A clock that ran out overnight rings in the morning; the day's minutes do not start it again.
  ranOut(child, now);
  const wasRunning = child.until > 0;
  stop(child, now, skew);
  child.used = 0;
  const daily = Math.min(MAX_SECONDS, dailySeconds);
  child.left = topUp ? Math.max(child.left, daily) : Math.min(MAX_SECONDS, child.left + daily);
  if (wasRunning) start(child, now, skew);
}
