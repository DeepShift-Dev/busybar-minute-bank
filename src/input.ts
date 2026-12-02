// What a control means. Pure, so the rules can be tested away from the bar.

/** A control used: the wheel turned, or OK, Start or Back pressed (short) or held (long). */
export type Intent =
  | { readonly kind: "turn"; readonly delta: number }
  | { readonly kind: "ok" }
  | { readonly kind: "holdOk" }
  | { readonly kind: "start" }
  | { readonly kind: "holdStart" }
  | { readonly kind: "back" };

/** The part of a BUSY Bar input event the app reads. */
export interface InputEvent {
  readonly key: "encoder" | "ok" | "start" | "back";
  readonly action: string;
  readonly delta?: number;
}

/**
 * A button sends press, then short or long, then release: only the middle one counts as a control used, so one
 * press is never read twice. A long press of Back means nothing.
 */
export function decode(event: InputEvent): Intent | null {
  if (event.key === "encoder") return { kind: "turn", delta: event.delta ?? 0 };
  if (event.action === "short") {
    if (event.key === "ok") return { kind: "ok" };
    return event.key === "start" ? { kind: "start" } : { kind: "back" };
  }
  if (event.action === "long") {
    if (event.key === "ok") return { kind: "holdOk" };
    if (event.key === "start") return { kind: "holdStart" };
  }
  return null;
}

/**
 * A hold where the screen has no hold action: the press it was. Only the board has hold actions, so on every other
 * screen a press held a moment too long (by a child, or in the dark) still does what a short one does.
 */
export function asPress(intent: Intent): Intent {
  if (intent.kind === "holdOk") return { kind: "ok" };
  if (intent.kind === "holdStart") return { kind: "start" };
  return intent;
}

/** A place `steps` along a ring of `count` places, either way, however far one turn of the wheel goes. */
export function wrap(place: number, steps: number, count: number): number {
  return (((place + steps) % count) + count) % count;
}
