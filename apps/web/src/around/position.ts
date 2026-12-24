/**
 * The one place the App asks a device for its position. It asks only when the person presses
 * "Use my position", asks once, and hands the answer to the page that asked. Nothing here stores
 * the position or sends it anywhere: the near list is sorted on the device.
 */
import { isPoint, type Point } from "./geo.ts";

export type PositionProblem = "denied" | "unavailable" | "unsupported";

export type PositionAnswer =
  | { ok: true; point: Point; accuracyM: number | null }
  | { ok: false; problem: PositionProblem };

interface PositionLike {
  coords: { latitude: number; longitude: number; accuracy?: number };
}

interface LocatorLike {
  getCurrentPosition(done: (position: PositionLike) => void, failed: (error: { code: number }) => void, options?: { enableHighAccuracy?: boolean; maximumAge?: number }): void;
}

/** The browser's locator, or null where there is none. */
export function deviceLocator(): LocatorLike | null {
  return typeof navigator !== "undefined" && "geolocation" in navigator ? (navigator.geolocation as LocatorLike) : null;
}

/** One reading. Resolves with a problem instead of rejecting, so the page always has something to say. */
export function askPosition(locator: LocatorLike | null = deviceLocator()): Promise<PositionAnswer> {
  if (!locator) return Promise.resolve({ ok: false, problem: "unsupported" });
  return new Promise((resolve) => {
    locator.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (!isPoint(latitude, longitude)) {
          resolve({ ok: false, problem: "unavailable" });
          return;
        }
        resolve({ ok: true, point: { lat: latitude, lon: longitude }, accuracyM: typeof accuracy === "number" && Number.isFinite(accuracy) && accuracy > 0 ? accuracy : null });
      },
      // 1 is the browser's code for "the person or the browser said no".
      (error) => resolve({ ok: false, problem: error.code === 1 ? "denied" : "unavailable" }),
      { enableHighAccuracy: true, maximumAge: 60_000 },
    );
  });
}
