// Pictures of the BUSY Bar's own buttons for the first-launch cards, drawn the way they look from above. The patterns
// are the contest project's shared ones (START_12, OK_11 and BACK_7 in its .tools/button_glyphs.py): Start/Pause is a
// wide plate whose front edge is the longest, OK is the round wheel, Back a small round button. Each is one
// xpmbitmap element in the icon's place, on the left of the card.
import type { Element } from "./screen.ts";
import { smallAdvance } from "./widths.ts";

/** Which button a card is about, and how: the wheel turned, pressed or held; Start/Pause pressed or held. */
export type Button = "turn" | "start" | "holdStart" | "ok" | "hold" | "back";

const START = ["..########..", ".##########.", "############", "############", "############"];
const WHEEL = [
  "...#####...",
  "..#.....#..",
  ".#.......#.",
  "#...ooo...#",
  "#..ooooo..#",
  "#..ooooo..#",
  "#..ooooo..#",
  "#...ooo...#",
  ".#.......#.",
  "..#.....#..",
  "...#####...",
];
const BACK = ["..###..", ".#*###.", "#**####", "#*****#", "#**####", ".#*###.", "..###.."];

/** The button's grey, the soft white of the words beside it. */
const BODY = "#B0B0B0";
const LIT = "#FFFFFF";
const HELD = "#FFB020";

/** Rows, letters' colours, and where the picture sits so that it is centred in the 12x16 corner left of the words. */
const PICTURES: Record<Button, { rows: string[]; colors: Record<string, string>; x: number; y: number }> = {
  // Turning: the ring is what moves, so it is the lit part.
  turn: { rows: WHEEL, colors: { "#": LIT, o: BODY }, x: 1, y: 2 },
  start: { rows: START, colors: { "#": BODY }, x: 1, y: 5 },
  // Holding Start/Pause lights the plate the same amber as a held wheel.
  holdStart: { rows: START, colors: { "#": HELD }, x: 1, y: 5 },
  // Pressing the wheel lights its centre; holding it lights it amber, the colour of what is being changed.
  ok: { rows: WHEEL, colors: { "#": BODY, o: LIT }, x: 1, y: 2 },
  hold: { rows: WHEEL, colors: { "#": BODY, o: HELD }, x: 1, y: 2 },
  back: { rows: BACK, colors: { "#": BODY, "*": LIT }, x: 3, y: 4 },
};

/** The picture of a button, as an XPM2 bitmap with a clear background. */
export function buttonPicture(button: Button, id = "h_btn"): Element {
  const { rows, colors, x, y } = PICTURES[button];
  const letters = Object.keys(colors);
  const data = [
    "! XPM2",
    `${rows[0].length} ${rows.length} ${letters.length + 1} 1`,
    ". c none",
    ...letters.map((letter) => `${letter} c ${colors[letter]}`),
    ...rows,
  ].join("\n");
  return { id, type: "xpmbitmap", data, x, y, align: "top_left" };
}

// The words that name a control, drawn in blue wherever the front display names one, the same in every app of the set.

/** The colour of a control's name on the front display (Start, OK, Back, Turn), as in every app of the set. */
export const BUTTON_BLUE = "#66CCFFFF";
/** The names of the controls, as the BUSY Bar labels them; a hold is named whole. */
const CONTROL = /\b(Hold Start|Hold OK|Start\/Pause|Start|OK|Back|Turn)\b/;

/**
 * A line in the small font whose control names are drawn in blue: one text element for each part, side by side on
 * the same line, each placed by the font's own advances. The first part keeps the id; the others add a number.
 */
export function said(id: string, value: string, color: string, x: number, y: number, align: "top_left" | "bottom_left"): Element[] {
  const parts: { words: string; blue: boolean }[] = [];
  let rest = value;
  for (let match = CONTROL.exec(rest); match !== null; match = CONTROL.exec(rest)) {
    if (match.index > 0) parts.push({ words: rest.slice(0, match.index), blue: false });
    parts.push({ words: match[0], blue: true });
    rest = rest.slice(match.index + match[0].length);
  }
  if (rest.length > 0) parts.push({ words: rest, blue: false });
  const frame: Element[] = [];
  let at = x;
  for (const part of parts) {
    const words = part.words.replace(/^ +/, "");
    at += smallAdvance(part.words.slice(0, part.words.length - words.length));
    if (words.length === 0) continue;
    const value = words.replace(/ +$/, "");
    frame.push({ id: frame.length === 0 ? id : `${id}${frame.length}`, type: "text", text: value, font: "small", color: part.blue ? BUTTON_BLUE : color, x: at, y, align });
    at += smallAdvance(words);
  }
  return frame;
}

/** True when a text names a control, and so is drawn with `said`. */
export function namesControl(value: string): boolean {
  return CONTROL.test(value);
}
