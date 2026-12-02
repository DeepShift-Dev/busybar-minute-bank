// The app's sounds, made by tools/make_sounds.py.
import { device } from "@shared/device";

/**
 * start, stop: a clock was started or stopped; coin: minutes were added; warn5: five minutes are left (a longer
 * chime, to catch a child mid-game); warn: one minute is left; alarm: the time is up (played again and again until Start or Back is pressed); nope: there is nothing to start;
 * edge: the wheel turned past the most or least a bank can take.
 */
export type Sound = "start" | "stop" | "coin" | "warn5" | "warn" | "alarm" | "nope" | "edge";

/** How long each sound lasts, in ms: the lengths tools/make_sounds.py prints. */
const LASTS: Record<Sound, number> = { start: 260, stop: 260, coin: 420, warn5: 1320, warn: 560, alarm: 2220, nope: 240, edge: 90 };
/** A sound this close to its end is left to end: a stop that comes too late is refused. */
const NEARLY_OVER_MS = 80;

export interface Player {
  play(sound: Sound): void;
  /** Stops the sound, if one is still playing. */
  stop(): void;
}

/** `enabled` is the Sounds setting: it covers the button and feedback sounds. The alarm always rings. */
export function createPlayer(app: string, enabled: () => boolean, report: (err: unknown) => void): Player {
  /** When the sound that plays now ends, in ms since 1970. */
  let until = 0;
  return {
    play(sound: Sound): void {
      if (sound !== "alarm" && !enabled()) return;
      until = Date.now() + LASTS[sound];
      void device.AudioPlay({ application_name: app, path: `sounds/${sound}.snd` }).catch(report);
    },
    stop(): void {
      // The BUSY Bar refuses a stop when no sound plays: ask only while one does.
      if (Date.now() >= until - NEARLY_OVER_MS) return;
      until = 0;
      void device.AudioStop().catch(() => undefined);
    },
  };
}
