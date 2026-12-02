// What a control means (src/input.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { asPress, decode, wrap } from "../src/input.ts";

test("the wheel gives a turn with its delta", () => {
  assert.deepEqual(decode({ key: "encoder", action: "clockwise", delta: 1 }), { kind: "turn", delta: 1 });
  assert.deepEqual(decode({ key: "encoder", action: "counterclockwise", delta: -3 }), { kind: "turn", delta: -3 });
});

test("a short press of OK, Start or Back is that control", () => {
  assert.deepEqual(decode({ key: "ok", action: "short" }), { kind: "ok" });
  assert.deepEqual(decode({ key: "start", action: "short" }), { kind: "start" });
  assert.deepEqual(decode({ key: "back", action: "short" }), { kind: "back" });
});

test("a long press of OK or Start is a hold", () => {
  assert.deepEqual(decode({ key: "ok", action: "long" }), { kind: "holdOk" });
  assert.deepEqual(decode({ key: "start", action: "long" }), { kind: "holdStart" });
});

test("a long press of Back means nothing", () => {
  assert.equal(decode({ key: "back", action: "long" }), null);
});

test("press, release and repeat of any button mean nothing", () => {
  for (const key of ["ok", "start", "back"] as const) {
    for (const action of ["press", "release", "repeat"]) assert.equal(decode({ key, action }), null);
  }
});

test("where a screen has no hold action, a hold is the press it was", () => {
  assert.deepEqual(asPress({ kind: "holdOk" }), { kind: "ok" });
  assert.deepEqual(asPress({ kind: "holdStart" }), { kind: "start" });
  assert.deepEqual(asPress({ kind: "turn", delta: 2 }), { kind: "turn", delta: 2 });
  assert.deepEqual(asPress({ kind: "back" }), { kind: "back" });
});

test("a turn wraps around the children, however far it goes", () => {
  assert.equal(wrap(0, 1, 2), 1);
  assert.equal(wrap(1, 1, 2), 0);
  assert.equal(wrap(0, -1, 2), 1);
  // One event can carry several clicks: back three with two children is still a child.
  assert.equal(wrap(0, -3, 2), 1);
  assert.equal(wrap(1, -7, 4), 2);
  assert.equal(wrap(3, 9, 4), 0);
});
