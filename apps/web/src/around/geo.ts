/** Geometry for the near list. On-device arithmetic only: no request, no storage. */
import { tell, type Locale, type WordKey } from "./words.ts";

export interface Point {
  lat: number;
  lon: number;
}

export function isPoint(lat: unknown, lon: unknown): boolean {
  return typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** Initial compass bearing from one point to another, 0 to 360, 0 is north. */
export function bearingDegrees(from: Point, to: Point): number {
  const dLon = rad(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(rad(to.lat));
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const COMPASS: readonly WordKey[] = ["dirN", "dirNE", "dirE", "dirSE", "dirS", "dirSW", "dirW", "dirNW"];

/** "north-east", "au sud": one of eight directions. */
export function compassWords(locale: Locale, degrees: number): string {
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return tell(locale, COMPASS[index] ?? "dirN");
}

/** "40 m", "1.2 km"; French uses a decimal comma and a no-break space before the unit. */
export function distanceText(locale: Locale, metres: number): string {
  const gap = locale === "fr" ? "\u00a0" : " ";
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)}${gap}m`;
  const km = (Math.round(metres / 100) / 10).toFixed(1);
  return `${locale === "fr" ? km.replace(".", ",") : km}${gap}km`;
}
