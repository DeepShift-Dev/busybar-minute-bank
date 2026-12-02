// The screens as display elements (src/views.ts): the launch frame, the board's margins, the help lines and names
// measured in the bar's own font, the blue control names and the tip cards.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HELP, HELP_ROOM, ledgerBack, ledgerTitle } from "../src/back.ts";
import { BUTTON_BLUE, said } from "../src/buttons.ts";
import type { Element } from "../src/screen.ts";
import {
  CLOCK_WIDTH,
  CLOCK_WIDTH_HOURS,
  CODE_HINT_X,
  HINT_TEXTS,
  alarmFront,
  boardFront,
  cardFront,
  clockRoom,
  codeFront,
  confirmFront,
  hintFront,
  loadingFront,
  quietFront,
  type ChildView,
} from "../src/views.ts";
import { normalWidth, smallAdvance, smallWidth } from "../src/widths.ts";

const child = (name: string): ChildView => ({ name, color: "#FFFFFFFF", left: 1800, due: 0, used: 0, clock: 0, paused: false });

test("the launch placeholder is never empty and the board of two takes its place, id for id", () => {
  const loading = [...loadingFront(), ...ledgerTitle()];
  assert.ok(loading.length > 0);
  const children = [child("Maya"), child("Orrin")];
  const board = new Set([...boardFront(children, 0), ...ledgerBack(children, 0, "board")].map((e) => e.id));
  for (const element of loading) assert.ok(board.has(element.id), `${element.id} is not on the board`);
});

test("the board keeps a 1 px margin: cursors and names start at x 1 or more, boxes inside rows 1 to 14", () => {
  for (const count of [2, 3, 4]) {
    const children = ["Maya", "Orrin", "Juno", "Kid 4"].slice(0, count).map(child);
    for (let cursor = 0; cursor < count; cursor += 1) {
      for (const e of boardFront(children, cursor)) {
        const at = e as { x?: number; y?: number; height?: number; type: string };
        if (at.x !== undefined) assert.ok(at.x >= 1, `${e.id} at x ${at.x} (${count} children)`);
        if (at.type === "rectangle") assert.ok((at.y ?? 0) >= 1 && (at.y ?? 0) + (at.height ?? 0) <= 15, `${e.id} rows (${count} children)`);
      }
    }
  }
});

// Help lines, measured in the bar's own font.


/** Each letter's advance in a font, from busy-lib's own table (the reader in tools/text_width.py). */
function fontAdvances(name: string): Map<string, number> {
  const path = new URL(`../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/${name}.json`, import.meta.url);
  const raw = JSON.parse(readFileSync(path, "utf8")).fonts[name] as { runs: number[]; firstCode: number; fallback: number[] };
  const table = new Map<string, number>();
  let prev = raw.firstCode;
  const runs: [number, number, number][] = [];
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    runs.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  for (let code = 32; code < 127; code += 1) {
    const run = runs.find(([a, b]) => a <= code && code <= b);
    table.set(String.fromCharCode(code), run ? run[2] : raw.fallback[0]);
  }
  return table;
}

const font = fontAdvances("small");
const widthOf = (words: string): number => [...words].reduce((sum, letter) => sum + (font.get(letter) ?? 0), 0) - 1;

test("every help line fits beside the bar's status bar, with a pixel to spare", () => {
  for (const [mode, lines] of Object.entries(HELP)) {
    for (const words of lines) assert.ok(widthOf(words) <= HELP_ROOM, `${mode}: "${words}" is ${widthOf(words)} px`);
  }
});

test("every help line is in the shared format: CONTROL: ACTION pairs, three spaces apart, in capitals", () => {
  for (const lines of Object.values(HELP)) {
    for (const words of lines) {
      assert.equal(words, words.toUpperCase());
      for (const pair of words.split("   ")) assert.match(pair, /^[A-Z ]+: [A-Z/ ]+$/);
    }
  }
});

test("Back is named on every screen but the alarm's note, where any control clears it", () => {
  for (const [mode, lines] of Object.entries(HELP)) {
    if (mode === "quiet") continue;
    assert.ok(lines.join(" ").includes("BACK:"), mode);
  }
  assert.ok(HELP.board.join(" ").includes("BACK: LEAVE"));
  assert.deepEqual(HELP.alarm, ["START: STOP   BACK: STOP"]);
});

test("Start/Pause comes first wherever it does something, and RUN is no longer a word for it", () => {
  for (const lines of Object.values(HELP)) {
    if (lines.join(" ").includes("START:") && !lines[0].startsWith("ANY")) assert.ok(lines[0].startsWith("START:"));
    assert.ok(!lines.join(" ").includes("RUN"));
  }
});

test("the alarm's hint fits beside the bell, as the note's other words do", () => {
  const parts = alarmFront([], 0).filter((e) => e.type === "text" && e.id.startsWith("note"));
  assert.deepEqual(parts.map((e) => (e.type === "text" ? e.text : "")), ["Start", "or", "Back"]);
  assert.ok(widthOf("Start or Back") < 56);
});

test("the front texts of the confirm and the alarm's note fit the 72 px front display", () => {
  for (const element of confirmFront("Remove code?")) {
    if (element.type === "text") assert.ok(widthOf(element.text) + 1 <= 71, element.text);
  }
  // The note sits beside the jar, in 56 px from x = 15; a text as wide as its room scrolls, so every time of day is
  // narrower than that.
  const at = (h: number, m: number) => new Date(2026, 0, 1, h, m).getTime();
  const first = quietFront([{ name: "Maya", color: "#FFFFFFFF" }], at(12, 58)).find((e) => e.id === "note");
  assert.ok(first !== undefined && first.type === "text");
  assert.equal(first.text, "Time up 12:58pm");
  for (let h = 0; h < 24; h += 1) {
    for (let m = 0; m < 60; m += 1) {
      const note = quietFront([], at(h, m)).find((e) => e.id === "note");
      assert.ok(note !== undefined && note.type === "text" && widthOf(note.text) < 56, `${h}:${m}`);
    }
  }
});

test("every tip card's two lines fit beside the button's picture: at most 56 px from x 15", () => {
  for (const [control, effect] of HINT_TEXTS) {
    assert.ok(widthOf(control) <= 56, `"${control}" is ${widthOf(control)} px`);
    assert.ok(widthOf(effect) <= 56, `"${effect}" is ${widthOf(effect)} px`);
  }
});

test("every tip card shows one button picture, in the corner left of the words", () => {
  for (let card = 0; card < HINT_TEXTS.length; card += 1) {
    const frame = hintFront(card);
    const pictures = frame.filter((e) => e.type === "xpmbitmap");
    assert.equal(pictures.length, 1);
    const picture = pictures[0];
    assert.ok(picture.type === "xpmbitmap" && picture.x + Number(picture.data.split("\n")[1].split(" ")[0]) <= 14);
    // Each line starts at x 15 (a line may be split in parts, to colour a control's name).
    for (const e of frame) if (e.type === "text" && (e.id === "h0" || e.id === "h1")) assert.equal(e.x, 15);
  }
  // Holding Start/Pause lights the plate amber, as a held OK lights the wheel.
  const held = hintFront(3).find((e) => e.type === "xpmbitmap");
  assert.ok(held !== undefined && held.type === "xpmbitmap" && held.data.includes("#FFB020"));
});

/** The text elements of a frame, in order, as [words, colour, x]. */
const texts = (frame: readonly Element[]) =>
  frame.filter((e) => e.type === "text").map((e) => (e.type === "text" ? [e.text, e.color, e.x] : ["", "", 0]));

test("the app's width table matches the bar's own small and normal fonts letter for letter", () => {
  const normal = fontAdvances("normal");
  for (let code = 32; code < 127; code += 1) {
    const letter = String.fromCharCode(code);
    assert.equal(smallAdvance(letter), font.get(letter), `small ${JSON.stringify(letter)}`);
    assert.equal(normalWidth(letter) + 1, normal.get(letter), `normal ${JSON.stringify(letter)}`);
  }
});

test("control names on the front are blue and the rest keeps its colour, each part right after the last", () => {
  const parts = said("ca", "Start: yes  Back: no", "#AAAAAAFF", 1, 17, "bottom_left");
  assert.deepEqual(texts(parts), [
    ["Start", BUTTON_BLUE, 1],
    [": yes", "#AAAAAAFF", 1 + smallAdvance("Start")],
    ["Back", BUTTON_BLUE, 1 + smallAdvance("Start: yes  ")],
    [": no", "#AAAAAAFF", 1 + smallAdvance("Start: yes  Back")],
  ]);
  // Holds are named whole; a word that only contains a name is left alone.
  assert.deepEqual(texts(said("x", "Hold OK", "#FFFFFFFF", 15, 0, "top_left")), [["Hold OK", BUTTON_BLUE, 15]]);
  assert.deepEqual(texts(said("x", "Turner", "#FFFFFFFF", 15, 0, "top_left")), [["Turner", "#FFFFFFFF", 15]]);
});

test("every tip card, the confirm, the alarm's hint and the code hint draw the control in blue", () => {
  for (let card = 0; card < HINT_TEXTS.length; card += 1) {
    assert.ok(texts(hintFront(card)).some(([, color]) => color === BUTTON_BLUE), `tip ${card}`);
  }
  assert.ok(texts(confirmFront("Remove code?")).filter(([, color]) => color === BUTTON_BLUE).length === 2);
  assert.ok(texts(alarmFront([], 0)).filter(([, color]) => color === BUTTON_BLUE).length === 2);
  assert.ok(texts(codeFront("New code", [0])).some(([words, color]) => words === "OK" && color === BUTTON_BLUE));
  const card = cardFront({ title: "Kid 1", color: "#FFFFFFFF", text: "Empty: OK adds", textColor: "#AAAAAAFF", icon: "jar0", loop: true });
  assert.ok(texts(card).some(([words, color]) => words === "OK" && color === BUTTON_BLUE));
});

test("the code hint fits right of the digits, inside the 1 px margin", () => {
  for (const words of ["OK: next", "OK: done"]) assert.ok(CODE_HINT_X + widthOf(words) <= 70, words);
  assert.equal(texts(codeFront("New code", [1, 2, 3])).at(-1)?.[0], ": done");
});

test("a ten-letter name fits whole: on the board beside any clock, as a title, and beside a short name", () => {
  // Made-up names, as wide as names of ten letters come.
  const long = "Montgomery";
  // Beside any clock up to 9:59:59; a full bank's 10:00:00 is wider by a digit and may scroll the widest names.
  assert.ok(widthOf(long) <= 72 - 4 - 3 - clockRoom(9 * 3600), `${widthOf(long)} px beside an hour clock`);
  assert.ok(CLOCK_WIDTH >= widthOf("00:00") && CLOCK_WIDTH_HOURS >= widthOf("0:00:00"));
  assert.ok(normalWidth(long) <= 72 - 15, `${normalWidth(long)} px as a title`);
  // Beside a short name, a ten-letter name of usual letters stays whole (the widest ten, as above, may lose one).
  const two = alarmFront([{ name: "Maximilian", color: "#FFFFFFFF" }, { name: "Orrin", color: "#FFFFFFFF" }], 1);
  assert.deepEqual(texts(two).map(([w]) => w).slice(-2), ["Maximilian", "Orrin"]);
  // Two long names: the longer is cut first, and both stay inside the display.
  const both = alarmFront([{ name: long, color: "#FFFFFFFF" }, { name: "Wilhelmina", color: "#FFFFFFFF" }], 1);
  const names = texts(both).slice(-2);
  const end = (names[1][2] as number) + smallWidth(names[1][0] as string);
  assert.ok(end <= 72, `ends at ${end}`);
});

test("every colour the front's words use is in the bar's #RRGGBBAA form", () => {
  assert.equal(BUTTON_BLUE, "#66CCFFFF");
  const frames = [confirmFront("Remove code?"), alarmFront([], 0), codeFront("New code", [0]), ...HINT_TEXTS.map((_t, at) => hintFront(at))];
  for (const frame of frames) {
    for (const e of frame) if (e.type === "text") assert.match(e.color ?? "", /^#[0-9A-F]{8}$/i, `${e.id}: ${e.color}`);
  }
});
