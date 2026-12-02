// The settings on the BUSY Bar's web page that act: each child's Minutes list, Everyone, and the Reset code box. A new
// pick is carried out at its first read. The page saves a text box by itself about a second after typing stops, so
// the Reset code is carried out only once it has read the same twice, 4 s apart.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Config } from "../src/config.ts";
import { createSettle, SETTLE_MS } from "../src/settle.ts";
import { createWebPage, type WebPageMemory } from "../src/webpage.ts";

const POLL = 5000;

interface Boxes {
  readonly adds?: readonly string[];
  readonly everyone?: string;
  readonly reset?: string;
}

const config = (boxes: Boxes): Config => ({
  children: 2,
  names: ["Maya", "Orrin", "Kid 3", "Kid 4"],
  named: true,
  step: 5,
  daily: 0,
  topUp: true,
  onBar: true,
  sounds: true,
  adds: boxes.adds ?? ["", "", "", ""],
  everyone: boxes.everyone ?? "",
  reset: boxes.reset ?? "",
  tipsAlways: false,
});

/** A web page over two made-up banks; each poll is one read of the settings. */
function page(seen: Record<string, string> = {}) {
  const added: { place: number; minutes: number }[] = [];
  const cards: string[] = [];
  let resets = 0;
  const memory: WebPageMemory = {
    seen: (box) => seen[box] ?? null,
    markSeen: (box, text) => (seen[box] = text),
  };
  const web = createWebPage(
    {
      addMinutes: (place, minutes) => {
        added.push({ place, minutes });
        return minutes * 60;
      },
      left: () => 0,
      changed: () => undefined,
      removeCode: () => {
        resets += 1;
        return true;
      },
      alarm: () => false,
      show: (card) => cards.push(`${card.title}: ${card.text}`),
      clearCards: () => undefined,
      toBoard: () => undefined,
    },
    () => undefined,
    memory,
  );
  let now = 1_000_000;
  const poll = (boxes: Boxes): void => {
    web.apply(config(boxes), now);
    now += POLL;
  };
  /** A poll with only the first child's list picked. */
  const first = (value: string): void => poll({ adds: [value, "", "", ""] });
  return { added, cards, poll, first, resets: () => resets, seen };
}

test("a pick counts at once, for that child only, with a card", () => {
  const { added, first, seen, cards } = page();
  first("15");
  assert.deepEqual(added, [{ place: 0, minutes: 15 }]);
  assert.equal(seen.c1, "15");
  assert.deepEqual(cards, ["Maya: +15 min"]);
});

test("Take 10 on the second child takes ten minutes from that child", () => {
  const { added, poll } = page();
  poll({ adds: ["", "-10", "", ""] });
  assert.deepEqual(added, [{ place: 1, minutes: -10 }]);
});

test("Everyone gives to every child shown", () => {
  const { added, poll, cards } = page();
  poll({ everyone: "10" });
  assert.deepEqual(added, [
    { place: 0, minutes: 10 },
    { place: 1, minutes: 10 },
  ]);
  assert.deepEqual(cards, ["Everyone: +10 min"]);
});

test("a list of a child the board does not show gives nothing, then or later", () => {
  const { added, poll } = page();
  for (let i = 0; i < 3; i += 1) poll({ adds: ["", "", "20", ""] });
  assert.deepEqual(added, []);
});

test("an unchanged pick is never carried out twice, even after a restart", () => {
  const first = page();
  for (let i = 0; i < 4; i += 1) first.poll({ everyone: "10" });
  assert.equal(first.added.length, 2); // one for each child
  // The app opens again with the same pick still in the list.
  const again = page(first.seen);
  for (let i = 0; i < 4; i += 1) again.poll({ everyone: "10" });
  assert.deepEqual(again.added, []);
});

test("None, then the same amount, gives it again, even with one read of each", () => {
  const { added, cards, first } = page();
  for (const value of ["15", "0", "15"]) first(value);
  assert.deepEqual(added, [
    { place: 0, minutes: 15 },
    { place: 0, minutes: 15 },
  ]);
  assert.equal(cards.length, 2);
});

test("a list left at None does nothing and shows no card", () => {
  const { added, cards, poll } = page({ c1: "-6" });
  for (let i = 0; i < 4; i += 1) poll({ adds: ["0", "0", "0", "0"], everyone: "0" });
  assert.deepEqual([added, cards], [[], []]);
});

test("a value no list offers adds nothing and shows no card", () => {
  const { added, cards, first } = page();
  first("lots");
  assert.deepEqual([added, cards], [[], []]);
});

test("Reset code waits for the text to settle too, and acts once", () => {
  const { poll, resets } = page();
  for (const text of ["res", "reset", "reset", "reset"]) poll({ reset: text });
  assert.equal(resets(), 1);
  for (const text of ["reset 2", "reset 2"]) poll({ reset: text });
  assert.equal(resets(), 2);
});

test("Reset code: two reads closer than 4 s are not enough", () => {
  const marks: string[] = [];
  const settle = createSettle(null, (text) => marks.push(text));
  assert.equal(settle.read("reset", 0), false);
  assert.equal(settle.read("reset", SETTLE_MS - 1), false);
  assert.equal(settle.read("reset", SETTLE_MS), true);
  assert.equal(settle.read("reset", SETTLE_MS * 3), false);
  assert.deepEqual(marks, ["reset"]);
});
