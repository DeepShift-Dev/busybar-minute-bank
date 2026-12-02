// The alarm (its hour, and what each control does while it shows) and the card for minutes dropped by Back
// (src/alarm.ts, src/notices.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { RING_FOR_MS, createAlarmScreen, stillRinging } from "../src/alarm.ts";
import type { Player } from "../src/sound.ts";
import { droppedCard } from "../src/notices.ts";

test("an alarm rings for an hour from the moment the time ran out, then only its note shows", () => {
  const ranOut = 1_000_000;
  assert.equal(stillRinging(ranOut, ranOut), true);
  assert.equal(stillRinging(ranOut, ranOut + RING_FOR_MS - 1), true);
  assert.equal(stillRinging(ranOut, ranOut + RING_FOR_MS), false);
});

test("a time that ran out over an hour before the app opened does not ring", () => {
  assert.equal(stillRinging(0, 2 * RING_FOR_MS), false);
});

test("minutes dialled and dropped by Back are named, added or taken", () => {
  assert.equal(droppedCard("Maya", "#FFFFFFFF", 15, 600).text, "15 min not added");
  assert.equal(droppedCard("Maya", "#FFFFFFFF", -10, 600).text, "10 min not taken");
  assert.equal(droppedCard("Maya", "#FFFFFFFF", 120, 600).text, "120 not added");
});

test("the alarm takes the screen when a clock runs out; OK only nudges, Start or Back answers it", () => {
  let mode = "board";
  let cursor = 0;
  let ringing = [1];
  const played: string[] = [];
  const player = { play: (sound: string) => played.push(sound), stop: () => undefined } as unknown as Player;
  const alarm = createAlarmScreen({
    player,
    mode: () => mode,
    setMode: (next) => {
      mode = next;
    },
    ranOutAt: () => Date.now(),
    ringing: () => ringing,
    answer: () => {
      const places = ringing;
      ringing = [];
      return places;
    },
    pick: (place) => {
      cursor = place;
    },
    clearForAlarm: () => undefined,
    draw: () => undefined,
  });
  assert.equal(alarm.input("ok"), false);
  alarm.settle();
  assert.deepEqual([mode, alarm.shows, played], ["alarm", true, ["alarm"]]);
  assert.equal(alarm.input("ok"), true);
  assert.deepEqual([mode, alarm.nudged], ["alarm", true]);
  assert.equal(alarm.input("back"), true);
  assert.deepEqual([mode, cursor, alarm.shows], ["board", 1, false]);
  alarm.stop();
});
