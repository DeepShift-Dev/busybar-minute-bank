// The parent code (src/gate.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { createGate } from "../src/gate.ts";

// The parent code keeps its state in the bar's storage: a map stands in for it here.
const stored = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) } });

/** A moment on a whole second, so the arithmetic below is exact. */
const T0 = 1_800_000_000_000;

test("setting a code, opening with it, and locking again after 20 idle seconds", () => {
  const gate = createGate(() => undefined);
  const dial = (code: string): void => {
    for (const [at, digit] of [...code].entries()) {
      if (at > 0) gate.next();
      gate.turn(Number(digit));
    }
  };
  assert.equal(gate.isOpen(T0), true, "with no code, the banks are open");
  gate.begin("new");
  dial("482");
  assert.equal(gate.verdict(T0), "set", "a new code is set");
  assert.equal(gate.isOpen(T0), false, "a new code locks the banks");
  gate.begin("open");
  dial("482");
  assert.deepEqual([gate.verdict(T0), gate.isOpen(T0 + 1000)], ["right", true], "the right code opens them");
  assert.equal(gate.isOpen(T0 + 20_001), false, "they lock again after 20 idle seconds");
  for (const tries of [1, 2]) {
    gate.begin("open");
    dial("111");
    assert.deepEqual([gate.verdict(T0), gate.waitLeft(T0)], ["wrong", 0], `wrong code ${tries} costs nothing`);
  }
  gate.begin("open");
  dial("111");
  gate.verdict(T0);
  assert.equal(gate.waitLeft(T0), 30, "the third wrong code makes the next try wait 30 s");
  gate.begin("open");
  dial("111");
  gate.verdict(T0 + 30_000);
  assert.equal(gate.waitLeft(T0 + 30_000), 60, "each wrong code after that doubles the wait");
  assert.equal(createGate(() => undefined).waitLeft(T0 + 30_000), 60, "the wait is saved");
  gate.begin("open");
  dial("482");
  gate.verdict(T0 + 90_000);
  assert.equal(gate.waitLeft(T0 + 90_000), 0, "the right code ends the wait");
});
