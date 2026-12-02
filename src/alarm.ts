// The alarm: a bell every few seconds until Start or Back answers it. Nobody may be home to hear it, so after two minutes
// the bell sounds once a minute; the display keeps flashing with every ring. An hour after the time ran out it goes
// quiet, with no more sound or light, and leaves a note of when the time was up, put away by any control.
import type { Player } from "./sound.ts";
import { createTimer } from "./timer.ts";
import { RED } from "./views.ts";

const RING_EVERY_MS = 2500;
const QUIET_AFTER_MS = 120000;
const RINGS_A_MINUTE = Math.round(60000 / RING_EVERY_MS);
/** How long the alarm rings for, counted from the moment the time ran out. */
export const RING_FOR_MS = 3600000;

/** Whether an alarm for a time that ran out at `since` is still to ring at `now`, or only to be told of. */
export function stillRinging(since: number, now: number): boolean {
  return now - since < RING_FOR_MS;
}

export interface Alarm {
  /** Starts ringing, from the first ring; quiet at once when the time ran out an hour ago or more. */
  start(): void;
  /** Stops ringing and the bell that sounds. */
  stop(): void;
  /** How many times it has rung since it started: the display alternates its words with them. */
  readonly rings: number;
  /** True once the hour is over: the alarm no longer rings, and only the note shows. */
  readonly quiet: boolean;
}

/**
 * `ranOut` is when the latest of the times it rings for ran out, so a clock that runs out while it rings gets its
 * own hour; `ring` draws each ring; `hushed` runs once when the hour is over.
 */
export function createAlarm(player: Player, ranOut: () => number, ring: () => void, hushed: () => void): Alarm {
  const timer = createTimer();
  let rings = 0;
  let began = 0;
  let quiet = false;

  const hush = (): void => {
    timer.cancel();
    player.stop();
    quiet = true;
    hushed();
  };

  const next = (): void => {
    const now = Date.now();
    if (!stillRinging(ranOut(), now)) {
      hush();
      return;
    }
    rings += 1;
    const loud = now - began < QUIET_AFTER_MS || rings % RINGS_A_MINUTE === 0;
    if (loud) player.play("alarm");
    ring();
    timer.start(RING_EVERY_MS, next);
  };

  return {
    start(): void {
      rings = 0;
      began = Date.now();
      quiet = false;
      next();
    },
    stop(): void {
      timer.cancel();
      player.stop();
      quiet = false;
    },
    get rings(): number {
      return rings;
    },
    get quiet(): boolean {
      return quiet;
    },
  };
}

/** What the alarm's screens need from the app. */
export interface AlarmHost {
  readonly player: Player;
  /** Whether the alarm owns the screen now: "alarm" while it rings, "quiet" while its note shows. */
  readonly mode: () => string;
  readonly setMode: (mode: "alarm" | "quiet" | "board") => void;
  /** When the latest time it rings for ran out (ms), and the places of the children it rings for. */
  readonly ranOutAt: () => number;
  readonly ringing: () => readonly number[];
  /** Answers the alarm for every child it rang for; their places. */
  readonly answer: () => readonly number[];
  /** Puts the board's cursor on a child. */
  readonly pick: (place: number) => void;
  /** Puts away what was open, as the alarm takes the screen (the tips, a bank, the cards). */
  readonly clearForAlarm: () => void;
  readonly draw: (led?: string) => void;
}

export interface AlarmScreen {
  /** True while the alarm rings, or its note shows: it keeps the display. */
  readonly shows: boolean;
  /** How many times it has rung since it started. */
  readonly rings: number;
  /** True after OK or a turn while it rings: its bottom line says "Start or Back", until the next ring. */
  readonly nudged: boolean;
  /** After the banks were brought up to now: rings for a clock that ran out, or stops once none is left. */
  settle(): void;
  /** A control while the alarm shows; false when the alarm does not show and the control is for the screen under it. */
  input(kind: string): boolean;
  /** Stops it, as the app leaves. */
  stop(): void;
}

/** The alarm's place in the app: when it rings, what each control does while it shows, and its quiet note. */
export function createAlarmScreen(host: AlarmHost): AlarmScreen {
  let nudged = false;
  const alarm = createAlarm(
    host.player,
    host.ranOutAt,
    () => {
      nudged = false;
      host.draw(RED);
    },
    () => {
      host.setMode("quiet");
      host.draw();
    },
  );
  const shows = (): boolean => host.mode() === "alarm" || host.mode() === "quiet";

  const start = (): void => {
    // The alarm is more important than the first launch's tips: they stop, and show again at the next launch.
    host.clearForAlarm();
    host.setMode("alarm");
    // A time that ran out an hour ago or more (while the app was closed) does not ring: its note shows at once.
    alarm.start();
  };

  /** Start or Back while it rings, or any control on its note: it stops, for every child it rang for. */
  const answer = (): void => {
    const places = host.answer();
    if (places.length > 0) host.pick(places[0]);
    alarm.stop();
    host.setMode("board");
    host.draw();
  };

  return {
    get shows() {
      return shows();
    },
    get rings() {
      return alarm.rings;
    },
    get nudged() {
      return nudged;
    },
    settle() {
      const ringing = host.ringing().length > 0;
      // Another clock that runs out while the note of a quiet alarm shows rings again.
      const fresh = host.mode() === "quiet" && stillRinging(host.ranOutAt(), Date.now());
      if ((!shows() || fresh) && ringing) start();
      // The settings may have taken away the child it rang for.
      else if (shows() && !ringing) answer();
    },
    input(kind) {
      if (host.mode() === "quiet") {
        // The first control only puts the note away.
        answer();
        return true;
      }
      if (host.mode() !== "alarm") return false;
      // Start or Back answers it (Back does nothing else: it does not leave); OK or the wheel is told so.
      if (kind === "start" || kind === "back") answer();
      else {
        nudged = true;
        host.draw();
      }
      return true;
    },
    stop() {
      alarm.stop();
    },
  };
}
