// The wheel in a bank, at its limits (src/jar.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_SECONDS } from "../src/bank.ts";
import { createJar } from "../src/jar.ts";

function make(left: number) {
  const played: string[] = [];
  const jar = createJar({
    left: () => left,
    add: () => undefined,
    onBar: () => true,
    step: () => 5,
    play: (sound) => played.push(sound),
    draw: () => undefined,
  });
  jar.open();
  return { jar, played };
}

test("a turn within what the bank can take changes the minutes, with no sign", () => {
  const { jar, played } = make(600);
  jar.turn(3);
  assert.deepEqual([jar.view.delta, jar.view.nudge, played.length], [15, 0, 0]);
  jar.cancel();
});

test("a turn past a full bank nudges the bottom line that way, with the soft note", () => {
  const { jar, played } = make(MAX_SECONDS);
  jar.turn(1);
  assert.deepEqual([jar.view.delta, jar.view.nudge, played], [0, 1, ["edge"]]);
  jar.cancel();
});

test("a turn past an empty bank nudges the other way", () => {
  const { jar, played } = make(0);
  jar.turn(-1);
  assert.deepEqual([jar.view.delta, jar.view.nudge, played], [0, -1, ["edge"]]);
  jar.cancel();
});

test("the turn that reaches the limit is not a nudge; the next one is", () => {
  const { jar, played } = make(MAX_SECONDS - 120);
  jar.turn(1);
  assert.deepEqual([jar.view.delta, jar.view.nudge], [2, 0]);
  jar.turn(1);
  assert.deepEqual([jar.view.delta, jar.view.nudge, played], [2, 1, ["edge"]]);
  jar.cancel();
});
