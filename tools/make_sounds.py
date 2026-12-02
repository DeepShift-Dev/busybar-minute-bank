#!/usr/bin/env python3
"""
Makes Minute Bank's sounds: every .snd under src/sounds.

    python3 tools/make_sounds.py

A .snd file is plain sound samples with no header: 16-bit, little-endian, one channel, 44100 a second (what the
BUSY Bar firmware's own converter, scripts/audio.py, writes). The sounds here are simple tones, so they are
computed outright; nothing else is needed, not even the firmware.

start and stop are two notes, up and down; coin is the ring of a coin; warn5 is a rising four-note chime for a
clock's last five minutes, bright and held, loud enough to catch a child mid-game; warn is a short double note for the last minute;
alarm is the bell played again and again when the time is up, struck twice each time,
bright and held, at the top of the alarm range; nope is a low note for an empty bank; edge is a soft, short, low note for a turn of the wheel past what a bank can take.
"""

import math
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"


def tone(hz, seconds, volume=0.6):
    """A tone with a soft start and end, and a little of its octave so a small speaker carries it."""
    count = int(RATE * seconds)
    fade_in, fade_out = int(RATE * 0.004), int(RATE * 0.03)
    samples = []
    for i in range(count):
        envelope = min(1.0, i / fade_in, (count - i) / fade_out)
        wave = math.sin(2 * math.pi * hz * i / RATE) + 0.25 * math.sin(4 * math.pi * hz * i / RATE)
        samples.append(volume * envelope * wave / 1.25)
    return samples


def ring(hz, seconds, volume=0.6):
    """A struck note that dies away, like a coin or a bell."""
    count = int(RATE * seconds)
    fade_in = int(RATE * 0.002)
    samples = []
    for i in range(count):
        envelope = min(1.0, i / fade_in) * math.exp(-4.5 * i / count)
        wave = math.sin(2 * math.pi * hz * i / RATE) + 0.35 * math.sin(2 * math.pi * hz * 2.76 * i / RATE)
        samples.append(volume * envelope * wave / 1.35)
    return samples


# The partials of the bell and the chime: the note, then its octave, twelfth and double octave. A plain tone near
# 1 kHz sounds thin on a small speaker; these upper partials sit at 2 to 6 kHz, where the ear is most sensitive, so the
# sound seems much louder at the same level. All are whole multiples, so it stays sweet, not harsh.
BRIGHT = ((1, 1.0), (2, 0.6), (3, 0.4), (4, 0.25), (5, 0.12))


def strike(hz, seconds, volume=0.6, partials=BRIGHT):
    """A struck, held note: a quick attack, then it stays nearly full, the upper partials fading a little."""
    count = int(RATE * seconds)
    fade_in, fade_out = int(RATE * 0.003), int(RATE * 0.04)
    total = sum(weight for _, weight in partials)
    samples = []
    for i in range(count):
        t = i / RATE
        edge = min(1.0, i / fade_in, (count - i) / fade_out)
        wave = sum(weight * math.exp(-t * (0.1 + 0.2 * n)) * math.sin(2 * math.pi * hz * n * t) for n, weight in partials)
        samples.append(volume * edge * wave / total)
    return samples


def loudest(samples):
    """The highest RMS over any 100 ms window, as .tools/sound_levels.py measures it (a fraction of full scale)."""
    w = RATE // 10
    s = best = sum(v * v for v in samples[:w])
    for i in range(w, len(samples)):
        s += samples[i] ** 2 - samples[i - w] ** 2
        best = max(best, s)
    return math.sqrt(best / min(w, len(samples)))


def level(samples, dbfs):
    """Scales a sound so its loudest 100 ms sits at dbfs."""
    gain = 10 ** (dbfs / 20) / loudest(samples)
    return [v * gain for v in samples]


def at(parts):
    """Lays sounds on a timeline: parts are (start in seconds, samples)."""
    length = max(int(RATE * start) + len(samples) for start, samples in parts)
    out = [0.0] * length
    for start, samples in parts:
        offset = int(RATE * start)
        for i, value in enumerate(samples):
            out[offset + i] += value
    return out


# Button cues sit near the bar's own button click (about -13 dBFS), well under the alarm (-9), so the bell stands out.
CUE = 0.38
# The bell sits at the top of the alarm range (-12 to -8 dBFS); the five-minute chime at the top of the cue range
# (-16 to -11). Both are scaled to these levels after they are built, a little under each limit.
BELL_DB = -8.2
WARN5_DB = -11.2
# The end-of-range note sits in the soft range (-24 to -17 dBFS), well under the cues.
EDGE = 0.15

SOUNDS = {
    "start": at([(0, tone(659.3, 0.12, CUE)), (0.13, tone(880.0, 0.13, CUE))]),
    "stop": at([(0, tone(880.0, 0.12, CUE)), (0.13, tone(659.3, 0.13, CUE))]),
    "coin": at([(0, ring(1568.0, 0.10)), (0.08, ring(2093.0, 0.34))]),
    "warn": at([(0, tone(784.0, 0.18, 0.45)), (0.26, tone(784.0, 0.30, 0.45))]),
    # About 1.3 seconds, rising (G, B, D, then G above), bright and held, at the loud end of the cue range: noticed
    # mid-game, and still under the bell.
    "warn5": level(at([
        (0, strike(784.0, 0.26)), (0.28, strike(987.8, 0.26)), (0.56, strike(1174.7, 0.26)),
        (0.84, strike(1568.0, 0.48)),
    ]), WARN5_DB),
    # Two strikes of the bell, the second a little higher and held, so it carries from another room. About 2.2 s of
    # the 2.5 s between rings.
    "alarm": level(at([
        (0, strike(987.8, 0.24)), (0.27, strike(987.8, 0.24)), (0.54, strike(1318.5, 0.46)),
        (1.04, strike(1318.5, 0.22)), (1.30, strike(1568.0, 0.92)),
    ]), BELL_DB),
    "nope": tone(220.0, 0.24, CUE),
    # Soft, at the level of a wheel tick: the wheel went as far as the bank allows. The screen shows it too.
    "edge": tone(196.0, 0.09, EDGE),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, samples in SOUNDS.items():
        data = b"".join(struct.pack("<h", int(max(-1.0, min(1.0, value)) * 32767)) for value in samples)
        (OUT / f"{name}.snd").write_bytes(data)
        print(f"  src/sounds/{name}.snd: {len(samples) / RATE:.2f} s, {len(data)} bytes")


if __name__ == "__main__":
    main()
