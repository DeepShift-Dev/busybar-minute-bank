// The bank of minutes (src/bank.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Child } from "../src/bank.ts";
import { MAX_SECONDS, add, newDay, ranOut, remaining, start, stop, usedToday } from "../src/bank.ts";

const child = (left: number): Child => ({ left, until: 0, used: 0, alarm: 0 });
/** A moment on a whole second, so the arithmetic below is exact. */
const T0 = 1_800_000_000_000;
const NO_SKEW = 0;

test("a stopped clock keeps its seconds", () => {
  assert.equal(remaining(child(600), T0 + 99_000, NO_SKEW), 600);
});

test("an empty bank does not start", () => {
  assert.equal(start(child(0), T0, NO_SKEW), false);
});

test("a running clock counts down, counts the time used, and stopping keeps what is left", () => {
  const c = child(600);
  start(c, T0, NO_SKEW);
  assert.equal(remaining(c, T0 + 90_000, NO_SKEW), 510);
  assert.equal(usedToday(c, T0 + 90_000, NO_SKEW), 90);
  stop(c, T0 + 90_000, NO_SKEW);
  assert.deepEqual([c.left, c.used, c.until], [510, 90, 0]);
});

test("a clock has not run out before its end, and runs out at its end", () => {
  const c = child(60);
  start(c, T0, NO_SKEW);
  assert.equal(ranOut(c, T0 + 59_000), false);
  assert.equal(ranOut(c, T0 + 60_000), true);
});

test("running out empties the bank and rings from the moment it ran out", () => {
  const c = child(60);
  start(c, T0, NO_SKEW);
  const due = c.until;
  ranOut(c, T0 + 90_000);
  assert.deepEqual([c.left, c.used, c.alarm], [0, 60, due]);
});

test("minutes added to a running clock keep it running", () => {
  const c = child(300);
  start(c, T0, NO_SKEW);
  add(c, 600, T0 + 100_000, NO_SKEW);
  assert.deepEqual([remaining(c, T0 + 100_000, NO_SKEW), c.until > 0], [800, true]);
});

test("taking more than is left empties the bank, with no alarm", () => {
  const c = child(300);
  start(c, T0, NO_SKEW);
  add(c, 600, T0 + 100_000, NO_SKEW);
  const taken = add(c, -10_000, T0 + 100_000, NO_SKEW);
  assert.deepEqual([taken, c.left, c.until, c.alarm], [-800, 0, 0, 0]);
});

test("a bank holds at most ten hours", () => {
  assert.equal(add(child(MAX_SECONDS - 60), 600, T0, NO_SKEW), 60);
});

test("a new day tops a low bank up", () => {
  const topped = child(600);
  newDay(topped, 1800, true, T0, NO_SKEW);
  assert.equal(topped.left, 1800);
});

test("a new day leaves a fuller bank as it is", () => {
  const full = child(3000);
  newDay(full, 1800, true, T0, NO_SKEW);
  assert.equal(full.left, 3000);
});

test("a new day can add instead, and forgets what was used", () => {
  const added = { ...child(600), used: 400 };
  newDay(added, 1800, false, T0, NO_SKEW);
  assert.deepEqual([added.left, added.used], [2400, 0]);
});

test("a clock ends on a whole second of the bar's clock", () => {
  // The BUSY Bar's clock is 2.5 s ahead of the app's: a clock still runs out on a whole second of the bar's clock.
  const skew = 2500;
  const c = child(60);
  start(c, T0, skew);
  assert.equal((c.until + skew) % 1000, 0);
});

test("a clock that ran out overnight rings in the morning", () => {
  // A clock that ran out while the app was closed rings; neither a new day nor added minutes start it again.
  const overnight = child(60);
  start(overnight, T0, NO_SKEW);
  newDay(overnight, 1800, true, T0 + 3_600_000, NO_SKEW);
  assert.deepEqual([overnight.alarm > 0, overnight.until, overnight.left], [true, 0, 1800]);
});

test("minutes added after a clock ran out do not start it again", () => {
  const late = child(60);
  start(late, T0, NO_SKEW);
  add(late, 600, T0 + 61_000, NO_SKEW);
  assert.deepEqual([late.alarm > 0, late.until, late.left], [true, 0, 600]);
});
