// When a setting changed in the BUSY Bar's web page is ready to carry out. The page saves a text box by itself about a
// second after typing stops, so a parent who pauses halfway through "reset" saves "res" first. A new text is
// therefore carried out only once it has read the same twice, at least SETTLE_MS apart: a parent still typing has
// changed it by then. A pick-list cannot be half-picked, so a new pick is carried out as soon as it is read.

/** How long a new text must stay the same before it is carried out. */
export const SETTLE_MS = 4000;

export interface Settle {
  /**
   * Takes the text just read at `now` (ms); true when it is new since the last text carried out and has stayed the
   * same long enough. A text is carried out once: the same text read again is not new.
   */
  read(text: string, now: number): boolean;
}

/** `last` is the text carried out before (null when none ever was); `mark` remembers each text carried out. */
export function createSettle(last: string | null, mark: (text: string) => void): Settle {
  let done = last ?? "";
  let pending: string | null = null;
  let since = 0;
  return {
    read(text, now) {
      if (text === done) {
        pending = null;
        return false;
      }
      if (text !== pending) {
        pending = text;
        since = now;
        return false;
      }
      if (now - since < SETTLE_MS) return false;
      done = text;
      pending = null;
      mark(text);
      return true;
    },
  };
}

/** Like createSettle, for a pick-list: a new value counts on its first read, so a None between two picks always counts. */
export function createPick(last: string | null, mark: (value: string) => void): Settle {
  let done = last ?? "";
  return {
    read(value) {
      if (value === done) return false;
      done = value;
      mark(value);
      return true;
    },
  };
}
