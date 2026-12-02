// The Minutes lists of the settings, which a parent picks from in the BUSY Bar's web page or on its Setup screen: one
// for each child and one for everyone. A list's value is minutes, such as 15, or -10 to take them away (0 is None).
import { MAX_MINUTES } from "./bank.ts";

/** A list's value: whole minutes, a minus to take them away. */
const MINUTES = /^(-?)(\d+)$/;

/** The minutes a list's value asks for; null for None (0) or anything that is not minutes. */
export function readMinutes(text: string): number | null {
  const found = MINUTES.exec(text);
  if (found === null) return null;
  const minutes = Math.min(MAX_MINUTES, Number(found[2]));
  if (minutes === 0) return null;
  return found[1] === "-" ? -minutes : minutes;
}
