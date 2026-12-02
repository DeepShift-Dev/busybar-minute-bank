// The first launch's tips (src/hints.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { TURN_GUARD_MS, createHints } from "../src/hints.ts";
import { HINT_CARDS } from "../src/views.ts";

function make() {
  let now = 0;
  let seen = 0;
  const hints = createHints(
    () => undefined,
    () => {
      seen += 1;
    },
    () => now,
  );
  return { hints, wait: (ms: number) => (now += ms), seen: () => seen };
}

test("each press moves on one card, and the tips count as seen once the last card shows", () => {
  const { hints, seen } = make();
  hints.start();
  for (let card = 0; card < HINT_CARDS - 1; card += 1) {
    assert.equal(hints.card, card);
    assert.equal(seen(), 0);
    hints.step(false);
  }
  assert.equal(hints.card, HINT_CARDS - 1);
  assert.equal(seen(), 1);
  hints.step(false);
  assert.equal(hints.card, -1);
});

test("a wheel turn counts once: the rest of the turn does not skip the next card", () => {
  const { hints, wait } = make();
  hints.start();
  wait(TURN_GUARD_MS);
  hints.step(true);
  assert.equal(hints.card, 1);
  hints.step(true);
  hints.step(true);
  assert.equal(hints.card, 1);
  wait(TURN_GUARD_MS);
  hints.step(true);
  assert.equal(hints.card, 2);
  hints.stop();
});

test("Back puts the tips away and counts them as seen", () => {
  const { hints, seen } = make();
  hints.start();
  hints.dismiss();
  assert.deepEqual([hints.card, seen()], [-1, 1]);
});

test("tips stopped halfway (the alarm, or leaving) do not count as seen: they show next time", () => {
  const { hints, seen } = make();
  hints.start();
  hints.step(false);
  hints.stop();
  assert.deepEqual([hints.card, seen()], [-1, 0]);
});
