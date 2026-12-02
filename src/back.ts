// The back display: the day's ledger, for the owner, who sits behind the bar. Each child's time left and used today,
// a bar for each child's day, a mark for a running or paused clock, and every control of the screen in words. All
// text is in the small font (BUSY's guidelines keep the tiny one off the back display).
import type { Element } from "./screen.ts";
import { DIM, FAINT, SOFT, WHITE, minutesText, type ChildView, type Mode } from "./views.ts";

/** The back display is 160x80; its right 12 px are the BUSY Bar's own status bar. */
const BACK_LEFT = 4;
const BACK_RIGHT = 144;
/** The help lines may run up to here: a pixel short of the status bar. */
export const HELP_ROOM = 160 - 12 - 1 - BACK_LEFT;
const LEFT_RIGHT = 98;
const NAME_X = 16;
/** The mark of a running or paused clock, between the cursor and the name. */
const MARK_X = 10;
// Four rows of ten pixels end at 56, above the board's three help lines (their capitals from 58 down to 78).
const ROW_Y = 17;
const ROW_H = 10;
/** The bar under each row: today's time used, then what is left, across the width of the ledger. */
const DAY_BAR_Y = 9;
const DAY_BAR_WIDTH = BACK_RIGHT - NAME_X;

type BackAlign = "top_left" | "top_right" | "bottom_left";

function backText(id: string, value: string, color: string, x: number, y: number, align: BackAlign = "top_left"): Element {
  return { id, type: "text", display: "back", text: value, font: "small", color, x, y, align };
}

function backBar(id: string, x: number, y: number, width: number, height: number, color: string): Element {
  return { id, type: "rectangle", display: "back", x, y, width, height, fill: "solid", fill_colors: [color], border_width: 0, align: "top_left" };
}

/**
 * The controls in words, named as the BUSY Bar labels them, in the format every app shares: Start/Pause first, then
 * OK, then the wheel (TURN); holds and Back after them. Every control that does something on the screen is named,
 * and Back always is: during the alarm it stops the bell, as Start/Pause does. A line too wide moves its last
 * pair down (tests/views.test.ts measures them in the bar's own font).
 */
export const HELP: Record<Mode, readonly string[]> = {
  board: ["START: START/STOP   OK: BANK", "TURN: PICK   HOLD START: PAUSE ALL", "HOLD OK: CODE   BACK: LEAVE"],
  bank: ["START: START/STOP   OK: PUT IN", "TURN: ADD OR TAKE   BACK: BOARD"],
  alarm: ["START: STOP   BACK: STOP"],
  quiet: ["ANY BUTTON OR TURN: CLEAR"],
  code: ["START: NEXT   OK: NEXT   TURN: DIGIT", "BACK: UNDO"],
  menu: ["START: CHOOSE   OK: CHOOSE", "TURN: PICK   BACK: BOARD"],
  confirm: ["START: YES   BACK: NO"],
};
// Small capitals: BUSY's guidelines keep the tiny font off the back display. Capitals only, so the last line sits
// low: its capitals end at row 78, a pixel above the edge.
const HELP_TOP = 72;
const HELP_LINE = 8;

/**
 * A clock's state as a shape, beside the colour: a dot while it runs, two bars while a long press of Start paused
 * it, nothing while it is stopped.
 */
function mark(row: number, y: number, child: ChildView): Element[] {
  if (child.due > 0) return [backBar(`b_m${row}`, MARK_X, y + 3, 3, 3, WHITE)];
  if (child.paused) return [backBar(`b_m${row}`, MARK_X, y + 3, 1, 3, SOFT), backBar(`b_p${row}`, MARK_X + 2, y + 3, 1, 3, SOFT)];
  return [];
}

/** Today at a glance: a faint bar for the time used, a brighter one for what is left. */
function dayBar(row: number, y: number, child: ChildView): Element[] {
  const total = child.used + child.left;
  if (total <= 0) return [];
  const used = Math.round((DAY_BAR_WIDTH * child.used) / total);
  const frame: Element[] = [];
  if (used > 0) frame.push(backBar(`b_du${row}`, NAME_X, y + DAY_BAR_Y, used, 1, FAINT));
  if (used < DAY_BAR_WIDTH) frame.push(backBar(`b_dl${row}`, NAME_X + used, y + DAY_BAR_Y, DAY_BAR_WIDTH - used, 1, child.due > 0 ? SOFT : DIM));
  return frame;
}

/** The ledger's title, also shown alone while the app starts. */
export function ledgerTitle(): Element[] {
  return [
    backText("b_title", "Minute Bank", WHITE, BACK_LEFT, 0),
    // What the app is for, said plainly under its name: a description, not a product name.
    backText("b_sub", "Screen time for kids", DIM, BACK_LEFT, 8),
  ];
}

/** The day's ledger: each child's time left and time used today, with the controls of the screen showing. */
export function ledgerBack(children: readonly ChildView[], cursor: number, mode: Mode, where = ""): Element[] {
  const help = HELP[mode];
  const frame: Element[] = [
    ...ledgerTitle(),
    backText("b_left", "left", DIM, LEFT_RIGHT, 6, "top_right"),
    backText("b_used", "used", DIM, BACK_RIGHT, 6, "top_right"),
    backBar("b_rule", BACK_LEFT, 16, BACK_RIGHT - BACK_LEFT, 1, FAINT),
    ...help.map((words, at) => backText(`b_help${at}`, words, DIM, BACK_LEFT, HELP_TOP - (help.length - 1 - at) * HELP_LINE)),
  ];
  // Where to type what the bar cannot (names, minutes), under the rows when there is room above the help lines.
  if (where !== "" && children.length < 4) {
    frame.push(backText("b_where", where, DIM, BACK_LEFT, ROW_Y + children.length * ROW_H));
  }
  children.forEach((child, row) => {
    const y = ROW_Y + row * ROW_H;
    const color = child.due > 0 ? WHITE : DIM;
    frame.push(
      backText(`b_k${row}`, row === cursor ? ">" : "", WHITE, BACK_LEFT, y),
      ...mark(row, y, child),
      backText(`b_n${row}`, child.name, color, NAME_X, y),
      backText(`b_l${row}`, minutesText(child.left), color, LEFT_RIGHT, y, "top_right"),
      backText(`b_u${row}`, minutesText(Math.floor(child.used / 60) * 60), color, BACK_RIGHT, y, "top_right"),
      ...dayBar(row, y, child),
    );
  });
  return frame;
}
