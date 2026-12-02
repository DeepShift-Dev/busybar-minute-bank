// The screen helper against a made-up BUSY Bar, above all one that refuses to clear or draw (firmware 1.5.1 answers 409
// while a BUSY or custom timer is active or paused).
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { OFF_X, PER_REQUEST, RETRY_MS, createScreen, type DisplayClient, type Element } from "../src/screen.ts";
import type { Timer } from "../src/timer.ts";

interface Call {
  readonly kind: "draw" | "clear";
  readonly ids: readonly string[] | "all";
  /** For a draw: the ids sent off the display (x = OFF_X). */
  readonly off?: readonly string[];
}

/** The bar's answer while a timer holds the displays. */
const held = (): Error => Object.assign(new Error("the display is in use by a timer"), { status: 409 });

/** A bar that records each request; while `refuse` is true it answers a clear with 409, and a draw while `refuseDraw`. */
function fakeBar() {
  const calls: Call[] = [];
  const bar = { refuse: false, refuseDraw: false, calls };
  const client: DisplayClient = {
    async DisplayDraw(params) {
      const elements = params.elements ?? [];
      const off = elements.filter((e) => "x" in e && e.x === OFF_X).map((e) => e.id);
      calls.push({ kind: "draw", ids: elements.map((e) => e.id), off });
      if (bar.refuseDraw) throw held();
    },
    async DisplayClear(params = {}) {
      calls.push({ kind: "clear", ids: params.element_ids ?? "all" });
      if (bar.refuse) throw held();
    },
  };
  return { bar, client };
}

/** A timer the test fires by hand. */
function fakeTimer() {
  let pending: (() => void) | null = null;
  let waited = 0;
  const timer: Timer = {
    start(ms, then) {
      waited = ms;
      pending = then;
    },
    cancel() {
      pending = null;
    },
  };
  return {
    timer,
    waited: () => waited,
    pending: () => pending !== null,
    fire() {
      const run = pending;
      pending = null;
      run?.();
    },
  };
}

const text = (id: string, value: string): Element =>
  ({ id, type: "text", text: value, x: 0, y: 0, font: "small", display: "front" }) as Element;

test("one request swaps the screen: what went is moved off in the same draw, then cleared", async () => {
  const { bar, client } = fakeBar();
  const screen = createScreen("app", client, () => undefined);
  screen.show([text("a", "1"), text("b", "2")]);
  await screen.idle();
  screen.show([text("a", "1"), text("c", "3")]);
  await screen.idle();
  assert.deepEqual(bar.calls, [
    { kind: "draw", ids: ["a", "b"], off: [] },
    { kind: "draw", ids: ["b", "c"], off: ["b"] },
    { kind: "clear", ids: ["b"] },
  ]);
});

test("no clear comes before the draw, and an element wanted again is drawn at its own place", async () => {
  const { bar, client } = fakeBar();
  const screen = createScreen("app", client, () => undefined);
  screen.show([text("a", "1")]);
  await screen.idle();
  screen.show([text("b", "2")]);
  await screen.idle();
  screen.show([text("a", "1")]);
  await screen.idle();
  assert.deepEqual(bar.calls.slice(1), [
    { kind: "draw", ids: ["a", "b"], off: ["a"] },
    { kind: "clear", ids: ["a"] },
    { kind: "draw", ids: ["b", "a"], off: ["b"] },
    { kind: "clear", ids: ["b"] },
  ]);
});

test("a refused clear leaves the element off the display, and it is cleared once the bar takes it", async () => {
  const { bar, client } = fakeBar();
  const errors: unknown[] = [];
  const screen = createScreen("app", client, (err) => errors.push(err));
  screen.show([text("a", "1"), text("b", "2")]);
  await screen.idle();
  bar.refuse = true;
  screen.show([text("a", "9")]);
  await screen.idle();
  screen.show([text("a", "8")]);
  await screen.idle();
  bar.refuse = false;
  screen.show([text("a", "8")]);
  await screen.idle();
  assert.deepEqual(bar.calls.slice(1), [
    { kind: "draw", ids: ["b", "a"], off: ["b"] },
    { kind: "clear", ids: ["b"] },
    // Already off the display: not drawn again, only cleared.
    { kind: "draw", ids: ["a"], off: [] },
    { kind: "clear", ids: ["b"] },
    { kind: "clear", ids: ["b"] },
  ]);
  // A refusal is expected: nothing is logged.
  assert.equal(errors.length, 0);
});

test("a refused draw keeps the newest frame and sends it again, whole, until the bar takes it", async () => {
  const { bar, client } = fakeBar();
  const errors: unknown[] = [];
  const retry = fakeTimer();
  const screen = createScreen("app", client, (err) => errors.push(err), retry.timer);
  screen.show([text("a", "1"), text("b", "2")]);
  await screen.idle();
  bar.refuseDraw = true;
  screen.show([text("a", "3"), text("b", "2")]);
  await screen.idle();
  assert.deepEqual([retry.pending(), retry.waited()], [true, RETRY_MS]);
  // Frames asked for while waiting wait too: only the newest goes.
  screen.show([text("a", "4"), text("b", "2")]);
  screen.show([text("a", "5"), text("b", "2")]);
  assert.equal(bar.calls.length, 2);
  retry.fire();
  await screen.idle();
  assert.equal(retry.pending(), true);
  bar.refuseDraw = false;
  retry.fire();
  await screen.idle();
  const last = bar.calls[bar.calls.length - 1];
  assert.deepEqual(last, { kind: "draw", ids: ["a", "b"], off: [] });
  assert.equal(retry.pending(), false);
  assert.equal(errors.length, 0);
  // Taken: the next frame sends only what changed.
  screen.show([text("a", "6"), text("b", "2")]);
  await screen.idle();
  assert.deepEqual(bar.calls[bar.calls.length - 1], { kind: "draw", ids: ["a"], off: [] });
});

test("after a reset (a short Back) the frame is sent whole with no clear first", async () => {
  const { bar, client } = fakeBar();
  const screen = createScreen("app", client, () => undefined);
  screen.show([text("a", "1"), text("b", "2")]);
  await screen.idle();
  screen.reset();
  screen.show([text("a", "1"), text("c", "3")]);
  await screen.idle();
  assert.deepEqual(bar.calls.slice(1), [
    { kind: "draw", ids: ["b", "a", "c"], off: ["b"] },
    { kind: "clear", ids: ["b"] },
  ]);
});

test("a big swap is split: everything going away rides in the first request", async () => {
  const { bar, client } = fakeBar();
  const screen = createScreen("app", client, () => undefined);
  const many = (prefix: string) => Array.from({ length: 15 }, (_, i) => text(`${prefix}${i}`, "x"));
  screen.show(many("o"));
  await screen.idle();
  screen.show(many("n"));
  await screen.idle();
  const draws = bar.calls.filter((c) => c.kind === "draw").slice(1);
  assert.equal(draws.length, 2);
  assert.ok(draws.every((d) => d.ids.length <= PER_REQUEST));
  assert.equal(draws[0].off?.length, 15);
  assert.deepEqual(bar.calls[bar.calls.length - 1].kind, "clear");
});

test("a failed draw starts the next frame clean", async () => {
  const { bar, client } = fakeBar();
  let fail = true;
  const failing: DisplayClient = {
    DisplayClear: client.DisplayClear,
    async DisplayDraw(params) {
      if (fail) {
        fail = false;
        throw new Error("timeout");
      }
      await client.DisplayDraw(params);
    },
  };
  const screen = createScreen("app", failing, () => undefined);
  screen.show([text("a", "1")]);
  await screen.idle();
  screen.show([text("a", "1")]);
  await screen.idle();
  assert.deepEqual(bar.calls, [
    { kind: "clear", ids: "all" },
    { kind: "draw", ids: ["a"], off: [] },
  ]);
});
