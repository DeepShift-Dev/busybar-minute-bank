#!/usr/bin/env python3
"""
Draws Minute Bank's animated icons: every .anim under src/animations.

    python3 tools/make_art.py [--sheets <folder>]

Every icon is drawn by this code, pixel by pixel, and loops without a seam. The frames are packed with the BUSY Bar
firmware's own encoder (scripts/seq2anim.py of github.com/busy-app/busybar-firmware), so the script needs those
scripts and Pillow:

    BUSY_FIRMWARE_SCRIPTS=<path to busybar-firmware/scripts> python3 tools/make_art.py

--sheets also writes each animation as one enlarged picture, a frame after another, to look at without a bar.

    python3 tools/make_art.py --icons [--preview <sheet.png> [--old <folder>]]

draws the two app icons into src/appmeta instead (Pillow only), and with --preview an 8x sheet of them.

Why animation files: the firmware plays a .anim by itself, 25 frames a second, while the app only names the file.
Redrawing a picture from the app's JavaScript would cost a request to the bar for every frame.
"""

import json
import math
import os
import sys
import tempfile
import types
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
APP = HERE.parent
ENCODER = Path(os.environ.get("BUSY_FIRMWARE_SCRIPTS", APP.parent / ".tools/firmware-encoder/scripts"))
OUT = APP / "src/animations"

FPS = 25
WIDTH, HEIGHT = 12, 14

CLEAR = (0, 0, 0, 0)
COLORS = {
    "W": "#FFFFFF", "w": "#C8D4E8", "Y": "#FFE040", "y": "#FFA020", "L": "#FFF6B0",
    "B": "#40A0FF", "b": "#2060C0", "M": "#60F0C0", "C": "#80E8FF",
    "T": "#FF6090", "t": "#C03060", "O": "#FFB040", "o": "#C07010",
    "G": "#40E070", "g": "#209040", "K": "#FFD040", "k": "#C08010",
    "S": "#A0B0C0", "s": "#607080",
    "P": "#B080FF", "R": "#FF5050", "r": "#C02020",
    "H": "#FFD0A0", "F": "#506070", "D": "#3070D0",
    "X": "#000000",
}


def color(letter):
    h = COLORS[letter].lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


class Frame:
    """One frame of an icon: a small grid of letters, '.' for nothing."""

    def __init__(self, width=WIDTH, height=HEIGHT):
        self.width, self.height = width, height
        self.cells = [["."] * width for _ in range(height)]

    def dot(self, x, y, letter):
        if 0 <= x < self.width and 0 <= y < self.height:
            self.cells[y][x] = letter
        return self

    def rows(self, text, dx=0, dy=0):
        """Paints a picture written as rows of letters; '.' leaves what is there."""
        for y, row in enumerate(text.strip("\n").split("\n")):
            for x, letter in enumerate(row):
                if letter != ".":
                    self.dot(x + dx, y + dy, letter)
        return self

    def paste(self, other, dx=0, dy=0):
        """Paints another frame onto this one; its empty cells leave what is there."""
        for y, row in enumerate(other.cells):
            for x, letter in enumerate(row):
                if letter != ".":
                    self.dot(x + dx, y + dy, letter)
        return self

    def image(self):
        im = Image.new("RGBA", (self.width, self.height), CLEAR)
        for y, row in enumerate(self.cells):
            for x, letter in enumerate(row):
                if letter != ".":
                    im.putpixel((x, y), color(letter))
        return im


def sparkle(frame, x, y, size, letter="W"):
    """A twinkle: size 1 is a dot, 2 a plus, 3 a four-pointed star."""
    if size <= 0:
        return
    frame.dot(x, y, letter)
    if size >= 2:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            frame.dot(x + dx, y + dy, letter)
    if size >= 3:
        for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            frame.dot(x + dx, y + dy, "L")


def twinkle(t, start, hold=4):
    """How big a twinkle that starts at frame `start` is at frame t: it grows, holds and shrinks."""
    steps = [1, 2, 3, 3, 2, 1]
    i = (t - start) // hold
    return steps[i] if 0 <= i < len(steps) else 0


# ---------------------------------------------------------------- the jar
#
# A child's bank is a jar of coins, as full as the bank: seven levels, from empty to full. Each level is an
# animation of its own, in which a glint runs along the top of the coins now and then; and for each level there is
# one in which a coin drops in to make it, played once when minutes are added.

# How many rows of coins each level has, of the nine the jar holds.
PILE = [0, 1, 2, 4, 5, 7, 9]
JAR_FLOOR = 12
INSIDE = range(2, 10)


def glass(frame):
    frame.rows("""
...SSSSSS...
...ssssss...
..s......s..
.s........s.
.s........s.
.s........s.
.s........s.
.s........s.
.s........s.
.s........s.
.s........s.
.s........s.
..ssssssss..
""", 0, 1)
    return frame


def coins(frame, rows):
    """A pile of coins `rows` high: each coin three pixels wide, lit on its left, laid like bricks."""
    for row in range(rows):
        y = JAR_FLOOR - row
        for x in INSIDE:
            frame.dot(x, y, "k" if (x + row * 2) % 4 == 1 else "K")
    return frame


def jar(level):
    def draw():
        rows = PILE[level]
        frames = []
        for t in range(75):
            f = coins(Frame(), rows)
            if rows > 0 and t < 16:
                # The glint: a bright pixel that runs along the top of the pile.
                f.dot(2 + t // 2, JAR_FLOOR - rows + 1, "L")
            glass(f)
            frames.append(f)
        return frames, []
    return draw


def drop(level):
    def draw():
        before, after = PILE[level - 1], PILE[level]
        land = JAR_FLOOR - before - 1
        frames = []
        for t in range(25):
            fall = min(1.0, t / 11)
            y = round(3 + (land - 3) * fall * fall)
            landed = t >= 11
            f = coins(Frame(), after if landed else before)
            if not landed:
                f.rows("LKK\nKKk", 5, y - 1)
            elif t < 23:
                # It lands with a glint that grows and goes.
                sparkle(f, 6, JAR_FLOOR - after + 1, twinkle(t, 11, 2), "L")
            glass(f)
            frames.append(f)
        return frames, []
    return draw


# ---------------------------------------------------------------- the bell


SWING = [-1, -1, 0, 1, 1, 0]


def bell_frame(t):
    """The bell at frame t: it swings, with its clapper going the other way."""
    dx = SWING[(t // 3) % len(SWING)]
    f = Frame()
    f.rows("""
....KK....
...LKKk...
..LKKKKk..
..LKKKKk..
.LKKKKKKk.
.LKKKKKKk.
.LKKKKKKk.
LKKKKKKKKk
kkkkkkkkkk
""", 1 + dx, 1)
    f.rows("yy", 5 - dx * 2, 10)
    f.rows("yy", 5 - dx * 2, 11)
    if dx != 0:
        # It rings on the side it swings to.
        side = 11 if dx > 0 else 0
        f.dot(side, 2, "W").dot(side, 5, "W").dot(side - dx, 0, "w")
    return f


# ---------------------------------------------------------------- the padlock

LOCK_BODY = """
LKKKKKKKKk
LKKKKKKKKk
LKKKkkKKKk
LKKKkkKKKk
LKKKKKKKKk
kkkkkkkkkk
"""
SHACKLE = """
...SSSS...
..S....S..
..S....S..
..s....s..
"""
# The shackle lifted out of the body on its left: the right leg stays in.
SHACKLE_UP1 = """
...SSSS...
..S....S..
..S....S..
.......s..
.......s..
"""
SHACKLE_UP2 = """
...SSSS...
..S....S..
..S....S..
.......S..
.......s..
.......s..
"""


def padlock(frame, dx=0, lift=0):
    frame.rows(LOCK_BODY, 1 + dx, 6)
    frame.rows([SHACKLE, SHACKLE_UP1, SHACKLE_UP2][lift], 1 + dx, 2 - lift)
    return frame


def unlock():
    """The right code: the shackle jumps out of the padlock, with a green twinkle. Played once; it ends open."""
    frames = []
    for t in range(22):
        lift = 0 if t < 4 else 1 if t < 7 else 2
        f = padlock(Frame(), 0, lift)
        if lift == 2:
            # The keyhole lights up, and a twinkle where the shackle came out.
            f.dot(5, 8, "G").dot(6, 8, "G").dot(5, 9, "G").dot(6, 9, "G")
            sparkle(f, 3, 4, twinkle(t, 7, 2), "M")
        frames.append(f)
    return frames, []


def shake():
    """The wrong code: the padlock shakes its head, its keyhole red. Played once; it ends at rest."""
    frames = []
    moves = [-1, -1, 1, 1, -1, -1, 1, 1, -1, 1, 0, 0]
    for t in range(18):
        f = padlock(Frame(), moves[t] if t < len(moves) else 0)
        if t < 14:
            dx = moves[t] if t < len(moves) else 0
            for x, y in ((5, 8), (6, 8), (5, 9), (6, 9)):
                f.dot(x + dx, y, "R")
        frames.append(f)
    return frames, []


def lock():
    """The parent code: a padlock, with a glint that runs across it now and then."""
    frames = []
    for t in range(75):
        f = padlock(Frame())
        if t < 20:
            x = 1 + t // 2
            for y in (6, 7):
                if f.cells[y][x] == "K":
                    f.dot(x, y, "L")
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- the warning
#
# Five minutes left, and one minute left: an animation as large as the whole display, played once over the names of
# the children it is for. A band of amber stripes sweeps across the display, an hourglass runs at the left while
# the words are read, and the band sweeps across once more.

SCREEN = (72, 16)
GLASS = """
SSSSSSSSSS
.s......s.
.s......s.
..s....s..
...s..s...
...s..s...
...s..s...
..s....s..
.s......s.
.s......s.
SSSSSSSSSS
"""
# The sand, as (x, y) in the hourglass: what is above the neck to begin with, in the order it runs out, and what
# is below, with the places the running sand comes to rest in.
ABOVE_STAYS = [(4, 3), (5, 3), (4, 4), (5, 4)]
ABOVE_RUNS = [(4, 2), (5, 2), (3, 3), (6, 3)]
BELOW = [(x, 9) for x in range(2, 8)] + [(x, 8) for x in range(3, 7)]
BELOW_COMES = [(2, 8), (7, 8), (4, 7), (5, 7)]


def stripes(frame, lead, letters="LOo", leftward=False):
    """
    A band of four stripes, leaning the way they go, whose front is at x = lead; the first is the brightest.
    Amber unless other letters are given; `leftward` turns it round, to go from right to left.
    """
    width, height = SCREEN
    for y in range(height):
        for x in range(width):
            behind = lead - (x - (height - 1 - y) // 2)
            if 0 <= behind < 28 and behind % 7 < 4:
                at = width - 1 - x if leftward else x
                frame.dot(at, y, letters[0] if behind < 4 else letters[1] if behind < 18 else letters[2])


def warn():
    frames = []
    total = 75
    for t in range(total):
        f = Frame(*SCREEN)
        f.rows(GLASS, 2, 2)
        ran = min(len(ABOVE_RUNS), t * (len(ABOVE_RUNS) + 1) // total)
        for x, y in ABOVE_STAYS + ABOVE_RUNS[ran:] + BELOW + BELOW_COMES[:ran]:
            f.dot(2 + x, 2 + y, "O")
        # The sand that falls: a grain in the neck, and one on its way down.
        f.dot(2 + 4 + (t // 3) % 2, 2 + 5 + (t // 2) % 2, "y")
        if t < 18:
            stripes(f, -8 + t * 7)
        elif t >= total - 18:
            stripes(f, -8 + (t - (total - 18)) * 7)
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- the alarm
#
# Time is up: every ring, a band of red stripes sweeps across the whole display, over the names, while the bell
# swings at the left. Played once for each ring; it is as long as the time between two rings.


def ring():
    frames = []
    for t in range(62):
        f = Frame(*SCREEN)
        f.paste(bell_frame(t), 1, 1)
        if t < 18:
            stripes(f, -8 + t * 7, "HRr")
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- a new day
#
# The day's minutes arrive: coins rain across the display and a jar at the left fills up.

RAIN = [(18, 0), (30, 3), (44, 1), (58, 5), (66, 8), (24, 10), (38, 12), (52, 9), (62, 14), (34, 17), (48, 19), (20, 21)]
RAIN_ROWS = 7


def rain():
    frames = []
    for t in range(62):
        f = Frame(*SCREEN)
        rows = min(RAIN_ROWS, t // 6)
        j = coins(Frame(), rows)
        # A coin on its way into the jar, one every six frames until it is as full as it gets.
        if rows < RAIN_ROWS:
            land = JAR_FLOOR - rows - 1
            j.rows("LKK\nKKk", 5, min(land, 2 + (t % 6) * 2) - 1)
        else:
            sparkle(j, 6, JAR_FLOOR - rows + 1, twinkle(t, RAIN_ROWS * 6, 3), "L")
        glass(j)
        f.paste(j, 1, 1)
        for x, start in RAIN:
            y = round(-2 + (t - start) * 1.3)
            if t >= start and y < SCREEN[1] + 1:
                f.rows("LKK\nKKk", x, y)
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- everyone at once
#
# Start, held: a band sweeps across the board, with a badge in the middle that says what happened. Amber, right to
# left, and two bars for a pause; green, left to right, and a triangle for a start. It ends with nothing on it.

BADGE_PAUSE = """
XXXXXXXXXXXX
XXXXXXXXXXXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXOOOXXOOOXX
XXXXXXXXXXXX
XXXXXXXXXXXX
"""
BADGE_GO = """
XXXXXXXXXXXX
XXXXXXXXXXXX
XXXGGXXXXXXX
XXXGGGGXXXXX
XXXGGGGGGXXX
XXXGGGGGGGGX
XXXGGGGGGGGX
XXXGGGGGGXXX
XXXGGGGXXXXX
XXXGGXXXXXXX
XXXXXXXXXXXX
XXXXXXXXXXXX
"""


def wipe(badge, letters, leftward):
    def draw():
        frames = []
        for t in range(25):
            f = Frame(*SCREEN)
            if t < 18:
                stripes(f, -8 + t * 7, letters, leftward)
            if 5 <= t < 22:
                f.rows(badge, 30, 2)
            frames.append(f)
        return frames, []
    return draw


WIDE = {
    "warn": warn,
    "ring": ring,
    "rain": rain,
    "pause": wipe(BADGE_PAUSE, "LOo", True),
    "go": wipe(BADGE_GO, "MGg", False),
}

ICONS = {"lock": lock, "unlock": unlock, "shake": shake}
for level in range(len(PILE)):
    ICONS[f"jar{level}"] = jar(level)
for level in range(1, len(PILE)):
    ICONS[f"drop{level}"] = drop(level)

# ---------------------------------------------------------------- app icons
#
# The two icons of the BUSY Bar's app menu: the jar of coins that stands for a child's bank, half full, drawn to
# BUSY's rules. The front icon is a filled object on clear pixels in three materials, each in three tones lit from the
# top right: a metal lid, pale glass and gold coins. The back icon is the same jar in one gray, #888888, its thin glass
# drawn as lines and its coins filled.

APP_ICON_COLORS = {
    # Metal lid: light, base, shade.
    "H": "#D8E2EC", "M": "#8C9CAC", "m": "#4C5A6A",
    # Glass.
    "G": "#D8F6FF", "g": "#86CCE8", "q": "#36708E",
    # Gold coins.
    "Y": "#FFF07A", "K": "#FFC21E", "k": "#A86A08",
    # The back icon's one gray.
    "#": "#888888",
}

APP_ICON_FRONT = """
.mMMMMH.
.qggggG.
qggggggG
qggggggG
qKYYYYYG
qKKkKKYG
qkkKkkKG
.qqqqqq.
"""

APP_ICON_BACK = """
..#######..
..#######..
..#.....#..
.##.....##.
##.......##
#.#######.#
#.#######.#
#.#######.#
#.#######.#
#.........#
.#########.
"""


def app_icon(text):
    rows = text.strip("\n").split("\n")
    im = Image.new("RGBA", (len(rows[0]), len(rows)), CLEAR)
    for y, row in enumerate(rows):
        for x, letter in enumerate(row):
            if letter != ".":
                h = APP_ICON_COLORS[letter].lstrip("#")
                im.putpixel((x, y), (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255))
    return im


def save_app_icons(preview=None, old=None):
    """Writes both icons into src/appmeta; `preview` also writes an 8x sheet, the old icons beside the new if given."""
    folder = APP / "src/appmeta"
    front, back = app_icon(APP_ICON_FRONT), app_icon(APP_ICON_BACK)
    front.save(folder / "icon_front_8x8.png")
    back.convert("LA").save(folder / "icon_back_11x11.png")
    print("  src/appmeta/icon_front_8x8.png, src/appmeta/icon_back_11x11.png")
    if preview is None:
        return
    pairs = [("new", front, back)]
    if old is not None:
        pairs.insert(0, ("old", Image.open(old / "icon_front_8x8.png").convert("RGBA"),
                         Image.open(old / "icon_back_11x11.png").convert("RGBA")))
    scale, cell = 8, 13
    sheet = Image.new("RGBA", (len(pairs) * 2 * cell * scale, cell * scale), (0, 0, 0, 255))
    for i, (_, f, b) in enumerate(pairs):
        for j, icon in enumerate((f, b)):
            big = icon.resize((icon.width * scale, icon.height * scale), Image.NEAREST)
            x = (i * 2 + j) * cell * scale + (cell - icon.width) * scale // 2
            sheet.alpha_composite(big, (x, (cell - icon.height) * scale // 2))
    sheet.save(preview)
    print(f"  {preview}: {' then '.join(name for name, _, _ in pairs)}, front then back icon")

# ---------------------------------------------------------------- packing


def encoder():
    """The firmware's converter. Its command line part wants colorlog, which the converter itself does not use."""
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, str(ENCODER))
    try:
        from seq2anim import BSBAnimConverter
    except ImportError as e:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({e}). Set BUSY_FIRMWARE_SCRIPTS.")
    return BSBAnimConverter()


def save_anim(convert, name, frames, sections):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.anim"
    with tempfile.TemporaryDirectory(prefix="minute-bank-art-") as tmp:
        folder = Path(tmp)
        for i, frame in enumerate(frames):
            frame.image().save(folder / f"frame_{i}.png")
        meta = {"fps": FPS, "color_mode": "argb8888", "sections": [{"name": n, "start": a, "end": b} for n, a, b in sections]}
        (folder / "meta.json").write_text(json.dumps(meta))
        convert.convert_dir(folder, path)
    print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size} bytes")


def save_sheet(folder, name, frames, scale=8, step=2):
    """Every `step`-th frame side by side on black, enlarged."""
    shown = frames[::step]
    per_row = 12
    rows = math.ceil(len(shown) / per_row)
    sheet = Image.new("RGBA", (per_row * (WIDTH + 1) * scale, rows * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for i, frame in enumerate(shown):
        im = frame.image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
        sheet.alpha_composite(im, ((i % per_row) * (WIDTH + 1) * scale, (i // per_row) * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def save_strip(folder, name, frames, scale=4, step=3):
    """Every `step`-th frame of an animation as large as the display, one under another, enlarged."""
    shown = frames[::step]
    width, height = shown[0].width, shown[0].height
    sheet = Image.new("RGBA", (width * scale, len(shown) * (height + 1) * scale), (40, 40, 40, 255))
    for i, frame in enumerate(shown):
        im = Image.new("RGBA", (width, height), (0, 0, 0, 255))
        im.alpha_composite(frame.image())
        sheet.paste(im.resize((width * scale, height * scale), Image.NEAREST), (0, i * (height + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def save_overview(folder, drawn, scale=6, shown=6):
    """Every icon on one sheet: a row each, `shown` frames spread over its loop."""
    sheet = Image.new("RGBA", (shown * (WIDTH + 1) * scale, len(drawn) * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for row, frames in enumerate(drawn.values()):
        for i in range(shown):
            im = frames[i * len(frames) // shown].image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
            sheet.alpha_composite(im, (i * (WIDTH + 1) * scale, row * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / "overview.png")


def main():
    args = sys.argv[1:]
    if "--icons" in args:
        preview = Path(args[args.index("--preview") + 1]) if "--preview" in args else None
        old = Path(args[args.index("--old") + 1]) if "--old" in args else None
        save_app_icons(preview, old)
        return
    sheets = Path(args[args.index("--sheets") + 1]) if "--sheets" in args else None
    convert = encoder()
    drawn = {}
    for name, draw in ICONS.items():
        frames, sections = draw()
        drawn[name] = frames
        save_anim(convert, name, frames, sections)
        if sheets:
            save_sheet(sheets, name, frames)
    if sheets:
        save_overview(sheets, drawn)
    for name, draw in WIDE.items():
        frames, sections = draw()
        save_anim(convert, name, frames, sections)
        if sheets:
            save_strip(sheets, name, frames)


if __name__ == "__main__":
    main()
