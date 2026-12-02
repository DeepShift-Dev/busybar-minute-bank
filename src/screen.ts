// The app's one way to the displays. It keeps a single request in flight, sends only the elements that changed,
// and takes away the ones a new frame no longer has.
//
// One request swaps the screen: the elements a frame no longer has go in the same draw as the new ones, moved off the
// display (x = OFF_X), so the bar never shows old and new together, nor a moment of neither. They are cleared after;
// being off the display, the clear shows nothing.
//
// A refusal is expected, not an error. Firmware 1.5.1 answers 409 to a draw or a clear while a BUSY or custom timer
// is active or paused. A refused clear leaves the elements off the display, cleared with a later frame; a refused
// draw keeps the newest frame and sends it again, whole, every few seconds until the bar takes it. Neither is logged.
import type { DisplayDrawParams } from "@busy-app/busy-lib";
import type { device } from "@shared/device";
import { createTimer, type Timer } from "./timer.ts";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];

/** The two calls the screen makes to the BUSY Bar. */
export type DisplayClient = Pick<typeof device, "DisplayDraw" | "DisplayClear">;

/** Stands for an element that may still be on the display, as the app does not know: drawn again or cleared. */
const STALE = "";
/** Where an element the frame no longer has waits for its clear: off the display. */
export const OFF_X = -1000;
/** The most elements one draw request carries: big requests run the app out of memory. */
export const PER_REQUEST = 20;
/** How long to wait before sending a refused frame again. */
export const RETRY_MS = 5000;

/** Whether the bar refused because something holds the displays (409), which passes by itself. */
export function isRefusal(err: unknown): boolean {
  return err !== null && typeof err === "object" && (err as { status?: unknown }).status === 409;
}

export interface Screen {
  /**
   * Shows this frame. Frames asked for while one is being sent are skipped, except the newest.
   * With `led`, the status lights blink in that color (#RRGGBBAA) as the frame goes out.
   */
  show(frame: Element[], led?: string): void;
  /** Forgets what is on the displays: the next frame is sent whole, and what it no longer has is moved off. */
  reset(): void;
  /** Stops sending. */
  close(): void;
  /** Resolves when no frame is waiting or being sent (for tests). */
  idle(): Promise<void>;
}

/** `retry` waits before a refused frame goes again (a made-up one in tests). */
export function createScreen(
  app: string,
  client: DisplayClient,
  report: (err: unknown) => void,
  retry: Timer = createTimer(),
): Screen {
  /** What the displays show, as far as the app knows: element id to the JSON last sent. */
  let shown = new Map<string, string>();
  let wanted: Element[] | null = null;
  let busy = false;
  let sending: Promise<void> = Promise.resolve();
  let closed = false;
  let clearFirst = false;
  /** After a reset: the next frame is sent whole, as the bar may have cleared it (1.3.1, on a short Back). */
  let whole = false;
  let blink: string | undefined;
  /** True after a failed clear: the next failures in a row are not logged again. */
  let refused = false;
  /** True while a refused frame waits for `retry`: new frames wait with it. */
  let waiting = false;

  /** Clears the elements named, or all of the app's; false when the bar refused. */
  async function clear(ids?: string[]): Promise<boolean> {
    try {
      await client.DisplayClear(ids === undefined ? { application_name: app } : { application_name: app, element_ids: ids });
      refused = false;
      return true;
    } catch (err) {
      if (!refused && !isRefusal(err)) report(err);
      refused = true;
      return false;
    }
  }

  async function draw(elements: Element[], led?: string): Promise<void> {
    const params = { application_name: app, priority: 50, elements };
    await client.DisplayDraw(led === undefined ? params : { ...params, led_notification_color: led });
  }

  async function send(frame: Element[]): Promise<void> {
    // Only after a failed draw, when nothing is known of the display: start from a clean one.
    if (clearFirst) {
      clearFirst = false;
      if (await clear()) shown = new Map();
      else shown.forEach((_json, id) => shown.set(id, STALE));
    }
    const resend = whole;
    whole = false;
    const next = new Map<string, string>();
    const changed: Element[] = [];
    for (const element of frame) {
      const json = JSON.stringify(element);
      next.set(element.id, json);
      if (resend || shown.get(element.id) !== json) changed.push(element);
    }
    // What the frame no longer has: moved off the display in the same request, unless it is off already.
    const gone: string[] = [];
    const away: Element[] = [];
    shown.forEach((json, id) => {
      if (next.has(id)) return;
      gone.push(id);
      if (json === STALE) return;
      const element = JSON.parse(json) as Element;
      if (element.x === OFF_X && !resend) {
        next.set(id, json);
        return;
      }
      const off = { ...element, x: OFF_X } as Element;
      away.push(off);
      next.set(id, JSON.stringify(off));
    });
    const led = blink;
    blink = undefined;
    const elements = [...away, ...changed];
    // The blink rides on a draw: send one even when nothing changed.
    if (elements.length === 0 && led !== undefined && frame.length > 0) elements.push(frame[0]);
    for (let at = 0; at < elements.length; at += PER_REQUEST) {
      await draw(elements.slice(at, at + PER_REQUEST), at === 0 ? led : undefined);
    }
    shown = next;
    if (gone.length > 0 && (await clear(gone))) for (const id of gone) shown.delete(id);
  }

  async function pump(): Promise<void> {
    while (wanted !== null && !closed) {
      const frame = wanted;
      wanted = null;
      try {
        await send(frame);
      } catch (err) {
        if (isRefusal(err)) {
          // The bar is held for now: the newest frame goes again later, whole, as part of it may have gone. A blink
          // belongs to its moment, which has passed.
          if (wanted === null) wanted = frame;
          whole = true;
          blink = undefined;
          waiting = true;
          retry.start(RETRY_MS, () => {
            waiting = false;
            if (busy || closed) return;
            busy = true;
            sending = pump();
          });
          break;
        }
        // A draw failed and the displays are in an unknown state: start clean with the next frame.
        clearFirst = true;
        report(err);
      }
    }
    busy = false;
  }

  return {
    show(frame: Element[], led?: string): void {
      if (led !== undefined) blink = led;
      wanted = frame;
      if (!busy && !waiting) {
        busy = true;
        sending = pump();
      }
    },
    reset(): void {
      whole = true;
    },
    close(): void {
      closed = true;
      retry.cancel();
    },
    idle: () => sending,
  };
}
