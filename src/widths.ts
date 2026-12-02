// How wide a text comes out on the front display: each printable letter's advance in the BUSY Bar's own small and
// normal fonts (busy-lib's font maps, read once by tools/text_width.py), from the space (32) to the tilde (126). Two
// short strings instead of the library's maps, which would cost several KiB of heap each.
const SMALL = "22464552334423234344444444234444555555555245465555554546444333444444443442342644443434464444245";
const NORMAL = "53466872334634456666666666234646866666666456586666666668666353655555555554454655554555666554346";

function advance(table: string, value: string): number {
  let sum = 0;
  for (let i = 0; i < value.length; i += 1) {
    const at = value.charCodeAt(i) - 32;
    sum += at >= 0 && at < table.length ? table.charCodeAt(at) - 48 : 5;
  }
  return sum;
}

/** Pixels a text moves the pen along, the space after its last letter included. */
export function smallAdvance(value: string): number {
  return advance(SMALL, value);
}

/** Pixels a text covers in the small font, without the space after its last letter. */
export function smallWidth(value: string): number {
  return value.length === 0 ? 0 : advance(SMALL, value) - 1;
}

/** Pixels a text covers in the normal font. */
export function normalWidth(value: string): number {
  return value.length === 0 ? 0 : advance(NORMAL, value) - 1;
}
