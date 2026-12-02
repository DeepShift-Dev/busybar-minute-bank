// The app's client for the BUSY Bar it runs on: the seven calls the app makes, under the device library's names.
//
// It stands in for the library's client (`new BusyBar()` from @busy-app/busy-lib), which loads all 52 of the bar's
// API calls and a general request layer: about 27 KiB of code, held in memory the whole time the app runs. With it
// the app needed a 160 KiB heap; without it, the default 128 KiB. The requests are the ones the library sends: POST
// and DELETE /api/display/draw, GET /api/apps/settings, POST and DELETE /api/audio/play, GET /api/wifi/status and GET /api/time.
// The library also asks the bar for its API version first and sends it back in an X-API-Sem-Ver header, which
// protects nothing; the bar takes requests without it.
//
// The library's types still describe the requests, so the elements are checked as before. No timeout is set here:
// the runtime's fetch gives up by itself after 5 seconds without an answer.
import type { AppSettingsDocument, AppsSettingsGetParams, AudioPlayParams, DisplayClearParams, DisplayDrawParams } from "@busy-app/busy-lib";

/** The bar's HTTP API: the bar the app runs on, unless the app was built for another (`busy-cli build --addr`). */
const API = `${/^https?:\/\//i.test(__BUSY_ADDR__) ? "" : "http://"}${__BUSY_ADDR__.trim().replace(/\/+$/, "")}/api`;

/** What the bar said was wrong, from an answer like {"error":"..."}; null when it said nothing readable. */
function complaint(text: string): string | null {
  try {
    const said: unknown = JSON.parse(text);
    if (said !== null && typeof said === "object") {
      const { error, message } = said as { error?: unknown; message?: unknown };
      if (typeof error === "string") return error;
      if (typeof message === "string") return message;
    }
    return null;
  } catch {
    return text === "" ? null : text;
  }
}

/**
 * Sends one request and gives the answer's text. An answer other than 2xx is thrown as an Error with the bar's words
 * and the answer's `status` (409: something holds the displays, as a running BUSY or custom timer does).
 */
async function send(method: "GET" | "POST" | "DELETE", path: string, body?: object): Promise<string> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, init);
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(complaint(text) ?? `HTTP ${res.status}`), { status: res.status });
  return text;
}

export const device = {
  /** Draws elements (an element drawn again under its id replaces it). Priority 50 unless given, as in the library. */
  async DisplayDraw(params: DisplayDrawParams): Promise<void> {
    await send("POST", "/display/draw", { ...params, priority: params.priority ?? 50 });
  },

  /** Takes away the app's elements: the ones named, or all of them. */
  async DisplayClear(params: DisplayClearParams = {}): Promise<void> {
    await send("DELETE", "/display/draw", params);
  },

  /** The app's settings: every field's saved value, or its default while nothing is saved. */
  async AppsSettingsGet(params: AppsSettingsGetParams): Promise<AppSettingsDocument> {
    return JSON.parse(await send("GET", `/apps/settings?app_id=${encodeURIComponent(params.app_id)}`)) as AppSettingsDocument;
  },

  /** Plays one of the app's sounds (`path`, in its package) or one of the bar's own (`stock_path`). */
  async AudioPlay(params: AudioPlayParams): Promise<void> {
    const source = "path" in params ? { path: params.path } : { stock_path: params.stock_path };
    await send("POST", "/audio/play", { application_name: params.application_name, ...source });
  },

  /** Stops the sound playing; the bar refuses when none plays. */
  async AudioStop(): Promise<void> {
    await send("DELETE", "/audio/play");
  },

  /** The bar's Wi-Fi: its address on the home network is in `ip_config.address` while it is connected. */
  async WifiStatusGet(): Promise<{ ip_config?: { address?: string } }> {
    return JSON.parse(await send("GET", "/wifi/status")) as { ip_config?: { address?: string } };
  },

  /** The bar's own time, in whole seconds: `timestamp` is an ISO date and time. */
  async TimeGet(): Promise<{ timestamp?: string }> {
    return JSON.parse(await send("GET", "/time")) as { timestamp?: string };
  },
};
