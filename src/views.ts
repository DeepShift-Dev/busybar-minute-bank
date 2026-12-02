// What the app puts on the displays. The front one (72x16) shows every child's clock at once: a row each for one
// or two children, a grid of four for more. The back one (160x80) is the day's ledger: what each child has left
// and has used today.
import { buttonPicture, namesControl, said, type Button } from "./buttons.ts";
import type { Element } from "./screen.ts";
import { smallWidth } from "./widths.ts";
import { CODE_DIGITS } from "./store.ts";

export const WHITE = "#FFFFFFFF";
export const SOFT = "#FFFFFFB0";
export const DIM = "#FFFFFF70";
/** The box behind the chosen cell of the grid. */
const CHOSEN = "#FFFFFF30";
export const FAINT = "#FFFFFF38";
export const GREEN = "#40E070FF";
export const AMBER = "#FFB020FF";
export const RED = "#FF5050FF";
export const GOLD = "#FFD040FF";

/** A color for each child's name. None is a color a clock takes: green, amber, red and gray say how a clock stands. */
export const CHILD_COLORS: readonly string[] = ["#60B0FFFF", "#FF80C0FF", "#B080FFFF", "#40E0D0FF"];

/** From this many seconds down, a running clock is amber. */
export const LOW_SECONDS = 300;

/**
 * The screens of the app; the back display's help line follows them. "quiet" is the note an alarm leaves when it
 * stopped ringing after an hour; "confirm" asks before the parent code is removed.
 */
export type Mode = "board" | "bank" | "alarm" | "quiet" | "code" | "menu" | "confirm";

/** An animation's path in the app's package: the .anim files drawn by tools/make_art.py. */
function animationPath(name: string): string {
  return `animations/${name}.anim`;
}

/** A child as the views need it. */
export interface ChildView {
  readonly name: string;
  readonly color: string;
  /** The seconds left now. */
  readonly left: number;
  /** When the running clock runs out, in seconds since 1970 on the BUSY Bar's clock; 0 while it is stopped. */
  readonly due: number;
  /** The seconds used today. */
  readonly used: number;
  /** Goes up whenever the clock is set anew. */
  readonly clock: number;
  /** True while the clock is stopped by a long press of Start, waiting for the next one. */
  readonly paused: boolean;
}

const WIDTH = 72;
const TEXT_X = 15;
const TOP_Y = -1;
const BOTTOM_Y = 17;
// The board's two rows: where a text sits in each, and where one of the display's own clocks does. A clock's
// digits are placed two pixels higher than a text's for the same y, so the lower row asks for two more.
const ROW_TOP = 0;
const ROW_BOTTOM = 17;
const CLOCK_BOTTOM = 19;

type Font = "small" | "normal";
type Align = "top_left" | "top_right" | "bottom_left" | "bottom_right";

function text(id: string, value: string, font: Font, color: string, x: number, y: number, align: Align = "top_left"): Element {
  return { id, type: "text", text: value, font, color, x, y, align };
}

/** A text that may be longer than its room: the BUSY Bar scrolls it by itself when it is. */
function line(id: string, value: string, font: Font, color: string, x: number, y: number, align: Align, room: number): Element {
  return {
    id,
    type: "text",
    text: value,
    font,
    color,
    x,
    y,
    align,
    width: room,
    scroll_rate: 900,
    scroll_start_delay: 900,
    scroll_repeat_delay: 1500,
  };
}

function bar(id: string, x: number, y: number, width: number, height: number, color: string): Element {
  return { id, type: "rectangle", x, y, width, height, fill: "solid", fill_colors: [color], border_width: 0, align: "top_left" };
}

/**
 * An animation as large as the display, played once over whatever else is on it. To play the same one again, give
 * another `turn`: it goes under the other of two ids, and the BUSY Bar starts a new element from its beginning.
 */
export function wide(name: string, turn = 0): Element {
  return { id: `wide${turn % 2}`, type: "animation", path: animationPath(name), loop: false, section: "default", x: 0, y: 0, align: "top_left", z_index: 1 };
}

function icon(name: string, loop = true): Element {
  return { id: "icon", type: "animation", path: animationPath(name), loop, section: "default", x: 1, y: 1, align: "top_left" };
}

function title(value: string, color: string): Element {
  return line("name", value, "normal", color, TEXT_X, TOP_Y - 1, "top_left", WIDTH - TEXT_X);
}

/** The bottom line beside an icon; `shift` moves it a pixel either way, for the nudge at a limit. */
function note(value: string, color = SOFT, shift = 0): Element {
  return line("note", value, "small", color, TEXT_X + shift, BOTTOM_Y, "bottom_left", WIDTH - TEXT_X - 1);
}

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** Seconds as the display's own clocks write them: MM:SS, or H:MM:SS from an hour on. */
function clockText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`;
}

/** Seconds in whole minutes, rounded up, for where a clock would not fit: "24 min", "1h 05". */
export function minutesText(seconds: number): string {
  const minutes = Math.ceil(Math.max(0, seconds) / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${two(minutes % 60)}` : `${minutes} min`;
}

/** How a clock stands, as a color: running, running low, stopped, or empty. */
function clockColor(child: ChildView): string {
  if (child.due > 0) return child.left <= LOW_SECONDS ? AMBER : GREEN;
  return child.left === 0 ? RED : DIM;
}

/**
 * A running clock, counted by the BUSY Bar itself. A clock set anew goes under the other of two ids: the BUSY Bar
 * repaints a running one only on its own tick, but draws a new element at once.
 */
function countdown(key: string, child: ChildView, x: number, y: number, align: Align): Element {
  return {
    id: `${key}c${child.clock % 2}`,
    type: "countdown",
    timestamp: String(child.due),
    direction: "time_left",
    show_hours: "when_non_zero",
    color: clockColor(child),
    x,
    y,
    align,
  };
}

/** A child's time, with its right edge at x: a running clock, or a text while it is stopped. */
function time(key: string, child: ChildView, x: number, top: boolean, narrow: boolean, lift = 0): Element {
  const color = clockColor(child);
  const hours = child.left >= 3600;
  if (child.due > 0 && !(narrow && hours)) {
    return countdown(key, child, x, top ? ROW_TOP : CLOCK_BOTTOM - lift, top ? "top_right" : "bottom_right");
  }
  // Where there is no room for hours, minutes and seconds, an hour or more is told in hours and minutes.
  const value = narrow && hours ? `${Math.floor(child.left / 3600)}h${two(Math.floor((child.left % 3600) / 60))}` : clockText(child.left);
  return text(`${key}t`, value, "small", color, x, top ? ROW_TOP : ROW_BOTTOM - lift, top ? "top_right" : "bottom_right");
}

/** How wide a clock is in a row, in pixels: MM:SS; H:MM:SS from an hour on; 10:00:00 for a full bank. */
export const CLOCK_WIDTH = smallWidth("00:00");
export const CLOCK_WIDTH_HOURS = smallWidth("0:00:00");
const CLOCK_WIDTH_FULL = smallWidth("10:00:00");

/** The room for a child's clock in a row: as wide as the time it can show now. */
export function clockRoom(left: number): number {
  return left >= 36000 ? CLOCK_WIDTH_FULL : left >= 3600 ? CLOCK_WIDTH_HOURS : CLOCK_WIDTH;
}
/** The cursor of the rows: a short bar beside the chosen row, at these heights. */
const ROW_CURSOR_Y = [2, 10];
const ROW_CURSOR_HEIGHT = 5;

/** One or two children: a row each, with the whole name. */
function rows(children: readonly ChildView[], cursor: number): Element[] {
  const frame: Element[] = [];
  // A lone child needs no cursor, and no room for one.
  const x = children.length === 1 ? 1 : 4;
  children.forEach((child, row) => {
    const top = row === 0;
    const room = WIDTH - x - 3 - clockRoom(child.left);
    frame.push(line(`n${row}`, child.name, "small", child.color, x, top ? ROW_TOP : ROW_BOTTOM, top ? "top_left" : "bottom_left", room));
    frame.push(time(`r${row}`, child, WIDTH, top, false));
  });
  if (children.length === 1) {
    frame.push(text("used", `${minutesText(children[0].used)} used`, "small", DIM, x, ROW_BOTTOM, "bottom_left"));
  } else {
    frame.push(bar("cur", 1, ROW_CURSOR_Y[cursor], 2, ROW_CURSOR_HEIGHT, WHITE));
  }
  return frame;
}

/** A cell of the grid is half the display inside its 1 px margin. */
const CELL = 36;
/** The room a name has in a cell of the grid, beside the clock. */
const CELL_NAME = 15;
/**
 * The cursor of the grid: a dim box behind the chosen cell's name, inside the display's 1 px margin. The grid's lower
 * row sits a pixel higher than the rows' so its box has room: names on rows 2 to 6 and 9 to 13, boxes on 1 to 7 and 8
 * to 14.
 */
const GRID_BOX_Y = [1, 8];
const GRID_BOX_HEIGHT = 7;
const GRID_LIFT = 1;

/**
 * A name cut to so many letters. Where that would give two children the same letters ("Kid 1" and "Kid 2"), the
 * last of them is the name's last letter instead, which tells them apart: "Ki1" and "Ki2".
 */
function brief(name: string, letters: number, all: readonly string[]): string {
  const start = name.slice(0, letters).trim();
  const shared = all.filter((other) => other.slice(0, letters).trim() === start).length > 1;
  if (!shared || name.length <= letters) return start;
  return name.slice(0, letters - 1).trim() + name[name.length - 1];
}

/** The first letters of a name: three, or fewer when three are too wide for a cell. */
function shortName(name: string, all: readonly string[]): string {
  let letters = 3;
  while (letters > 1 && smallWidth(brief(name, letters, all)) > CELL_NAME) letters -= 1;
  return brief(name, letters, all);
}

/** Three or four children: a grid, with the first letters of each name. The chosen cell's name has a dim box behind it. */
function grid(children: readonly ChildView[], cursor: number): Element[] {
  const frame: Element[] = [];
  const all = children.map((child) => child.name);
  children.forEach((child, at) => {
    const top = at < 2;
    const x = 1 + (at % 2) * CELL;
    const name = text(`n${at}`, shortName(child.name, all), "small", child.color, x + 1, top ? ROW_TOP : ROW_BOTTOM - GRID_LIFT, top ? "top_left" : "bottom_left");
    frame.push({ ...name, z_index: 1 } as Element);
    frame.push(time(`g${at}`, child, x + CELL - 2, top, true, GRID_LIFT));
  });
  const box = bar("cur", 1 + (cursor % 2) * CELL, GRID_BOX_Y[cursor < 2 ? 0 : 1], CELL_NAME + 1, GRID_BOX_HEIGHT, CHOSEN);
  frame.push({ ...box, z_index: 0 } as Element);
  return frame;
}

/**
 * The first front frame, before the settings say how many children there are: dim dashes where the board's two clocks
 * go, under the same ids, so the board takes their place without a blink (an empty display shows the bar's bright
 * Loading screen). The back display shows the ledger's title meanwhile (`ledgerTitle` in back.ts).
 */
export function loadingFront(): Element[] {
  return [
    text("r0t", "--:--", "small", DIM, WIDTH, ROW_TOP, "top_right"),
    text("r1t", "--:--", "small", DIM, WIDTH, ROW_BOTTOM, "bottom_right"),
  ];
}

/** The board: every child's clock at once. */
export function boardFront(children: readonly ChildView[], cursor: number): Element[] {
  return children.length <= 2 ? rows(children, cursor) : grid(children, cursor);
}

/** The minutes below which a jar is drawn at each level, from one coin row up; a full hour or more fills it. */
const JAR_LEVELS = [10, 20, 30, 45, 60];

/** How full a jar is drawn for a bank of this many seconds: 0 (empty) to 6. */
export function jarLevel(seconds: number): number {
  const minutes = seconds / 60;
  if (minutes <= 0) return 0;
  const below = JAR_LEVELS.findIndex((most) => minutes < most);
  return below < 0 ? JAR_LEVELS.length + 1 : below + 1;
}

/** What a child's bank shows on its bottom line, beside the clock itself. */
export interface BankView {
  /** The minutes the wheel is about to add (or take, when negative); 0 when it was not turned. */
  readonly delta: number;
  /** True while a coin drops into the jar. */
  readonly dropping: boolean;
  /** True for a moment after the wheel was turned while the settings keep the bank to the web page. */
  readonly refused: boolean;
  /** True for a moment after the bank opens: the bottom line says what the wheel does. */
  readonly hint: boolean;
  /** -1 or 1 for a moment after the wheel turned past what the bank can take: the bottom line moves a pixel that way. */
  readonly nudge: number;
}

/**
 * One child's bank: a jar as full as the bank, and what the wheel is about to do to it with what the bank will
 * hold then: "+15 = 45 min".
 */
export function bankFront(child: ChildView, bank: BankView): Element[] {
  const after = Math.max(0, child.left + bank.delta * 60);
  const jar = jarIcon(jarLevel(after), bank.dropping);
  const frame: Element[] = [icon(jar.icon, jar.loop), title(child.name, child.color)];
  const shift = bank.nudge;
  if (bank.refused) frame.push(note("Web page only", AMBER));
  else if (bank.hint && bank.delta === 0) frame.push(...said("note", "Turn to add", SOFT, TEXT_X, BOTTOM_Y, "bottom_left"));
  else if (bank.delta !== 0) {
    const sign = bank.delta > 0 ? "+" : "-";
    frame.push(note(`${sign}${Math.abs(bank.delta)} = ${minutesText(after)}`, bank.delta > 0 ? GREEN : RED, shift));
  } else if (child.due > 0) frame.push(countdown("b", child, TEXT_X + shift, CLOCK_BOTTOM, "bottom_left"));
  else frame.push(note(`${clockText(child.left)} left`, child.left === 0 ? RED : SOFT, shift));
  return frame;
}

/** A word shown for a moment: minutes added from the web page (who got them, and how many), or what became of a code. */
export interface Card {
  readonly title: string;
  readonly color: string;
  readonly text: string;
  readonly textColor: string;
  /** The children it is about, where it is about several: they are named in place of the title. */
  readonly who?: readonly Who[];
  /** The animation beside it, and whether it goes round or plays once. */
  readonly icon: string;
  readonly loop: boolean;
  /** True for an animation as large as the display, played once over the words. */
  readonly wide?: boolean;
  /** The sound that goes with it. */
  readonly sound?: "coin" | "start" | "nope" | "warn5" | "warn";
  /** How long it stays, in ms, when not the usual time. */
  readonly ms?: number;
}

/** The jar for a bank at this level: with a coin dropping in, or as it stands. */
export function jarIcon(level: number, drop: boolean): { icon: string; loop: boolean } {
  return drop && level > 0 ? { icon: `drop${level}`, loop: false } : { icon: `jar${level}`, loop: true };
}

export function cardFront(card: Card): Element[] {
  const art = card.wide === true ? wide(card.icon) : icon(card.icon, card.loop);
  const head = card.who !== undefined ? names(card.who) : [title(card.title, card.color)];
  // A word that names a control has it in blue, where the words fit without scrolling.
  const words = namesControl(card.text) && smallWidth(card.text) < WIDTH - TEXT_X - 1
    ? said("note", card.text, card.textColor, TEXT_X, BOTTOM_Y, "bottom_left")
    : [note(card.text, card.textColor)];
  return [art, ...head, ...words];
}

/**
 * The parent code being dialled: the digit the wheel is on, a star for each one entered, a dash for each to come.
 * `digits` holds the digits so far, the last of them the one the wheel is on.
 */
export function codeFront(heading: string, digits: readonly number[]): Element[] {
  const frame: Element[] = [icon("lock"), text("ch", heading, "small", WHITE, TEXT_X, TOP_Y)];
  for (let at = 0; at < CODE_DIGITS; at += 1) {
    const current = at === digits.length - 1;
    const entered = at < digits.length - 1;
    const mark = current ? String(digits[at]) : entered ? "*" : "-";
    frame.push(text(`cd${at}`, mark, "normal", current ? AMBER : entered ? WHITE : DIM, TEXT_X + 2 + at * CODE_STEP, BOTTOM_Y + 1, "bottom_left"));
  }
  // What OK does, beside the digits (Start/Pause does the same; "Start: next" is too wide to fit).
  const last = digits.length >= CODE_DIGITS;
  frame.push(...said("ckey", last ? "OK: done" : "OK: next", SOFT, CODE_HINT_X, BOTTOM_Y, "bottom_left"));
  return frame;
}

/** The digits' spacing, and where the hint beside them starts. */
const CODE_STEP = 8;
export const CODE_HINT_X = TEXT_X + 2 + (CODE_DIGITS - 1) * CODE_STEP + 8;

/** What can be done with a code that is set, once it was entered: change it, or take it away. */
export const CODE_OPTIONS: readonly string[] = ["Change code", "Remove code"];

export function codeMenuFront(option: number): Element[] {
  return [icon("lock"), text("ch", "Parent code", "small", WHITE, TEXT_X, TOP_Y), note(CODE_OPTIONS[option], option === 0 ? AMBER : RED)];
}

/** Asks before something is erased: only Start/Pause says yes. The whole width, so the answer line fits. */
export function confirmFront(question: string): Element[] {
  return [text("cq", question, "small", WHITE, 1, TOP_Y), ...said("ca", "Start: yes  Back: no", SOFT, 1, BOTTOM_Y, "bottom_left")];
}

/** Somebody to name: a child, by name and color. */
export interface Who {
  readonly name: string;
  readonly color: string;
}

/**
 * The names of the children something is about, each in its own color: one name large; several side by side,
 * shortened as far as it takes to fit them all.
 */
function names(who: readonly Who[]): Element[] {
  if (who.length === 1) return [title(who[0].name, who[0].color)];
  const room = WIDTH - TEXT_X;
  const gap = 4;
  const all = who.map((each) => each.name);
  // Whole names where they fit; otherwise the longest is cut a letter at a time, so short names stay whole.
  const letters = all.map((name) => name.length);
  const short = (): string[] => all.map((name, at) => brief(name, letters[at], all));
  const width = (): number => short().reduce((sum, name) => sum + smallWidth(name), 0) + gap * (all.length - 1);
  while (width() > room) {
    let longest = 0;
    for (let at = 1; at < letters.length; at += 1) if (letters[at] > letters[longest]) longest = at;
    if (letters[longest] <= 1) break;
    letters[longest] -= 1;
  }
  const cut = short();
  const frame: Element[] = [];
  let x = TEXT_X;
  who.forEach((each, at) => {
    frame.push(text(`a${at}`, cut[at], "small", each.color, x, ROW_TOP));
    x += smallWidth(cut[at]) + gap;
  });
  return frame;
}

/**
 * Clocks ran out: the bell rings until Start or Back is pressed. Every child whose time is up is named. The bottom line
 * says what to do every other ring, and at once after any other control. With every ring the bell swings at the left
 * and a red band sweeps the display.
 */
export function alarmFront(children: readonly Who[], ring: number, nudged = false): Element[] {
  const hint = nudged || ring % 2 === 0;
  const line = hint ? said("note", "Start or Back", WHITE, TEXT_X, BOTTOM_Y, "bottom_left") : [note("Time is up!", RED)];
  return [wide("ring", ring), ...line, ...names(children)];
}

/** A time of day as the note of a quiet alarm writes it: "5:32pm" (with a space, "12:58 pm" would scroll). */
export function dayTime(ms: number): string {
  const at = new Date(ms);
  const hours = at.getHours();
  return `${hours % 12 === 0 ? 12 : hours % 12}:${two(at.getMinutes())}${hours < 12 ? "am" : "pm"}`;
}

/**
 * An alarm nobody answered went quiet after an hour: the children it rang for stay named, still, with when their time
 * was up. The first control used puts the note away.
 */
export function quietFront(children: readonly Who[], ranOut: number): Element[] {
  return [icon("jar0"), note(`Time up ${dayTime(ranOut)}`, RED), ...names(children)];
}

/** The first launch's cards: one control each, its picture at the left, and what it does. */
const HINTS: readonly { readonly button: Button; readonly control: string; readonly effect: string }[] = [
  { button: "turn", control: "Turn", effect: "pick a child" },
  { button: "start", control: "Press Start", effect: "start or stop" },
  { button: "ok", control: "Press OK", effect: "add minutes" },
  { button: "holdStart", control: "Hold Start", effect: "pause all" },
  { button: "hold", control: "Hold OK", effect: "parent code" },
];

/** The cards' words, two lines each: the tests measure them against the room beside the picture. */
export const HINT_TEXTS: readonly (readonly [string, string])[] = HINTS.map((hint) => [hint.control, hint.effect]);

export const HINT_CARDS = HINTS.length;

export function hintFront(card: number): Element[] {
  const hint = HINTS[card] ?? HINTS[0];
  return [
    buttonPicture(hint.button),
    ...said("h0", hint.control, WHITE, TEXT_X, TOP_Y, "top_left"),
    text("h1", hint.effect, "small", SOFT, TEXT_X, BOTTOM_Y, "bottom_left"),
  ];
}
