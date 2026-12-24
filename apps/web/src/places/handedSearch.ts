/**
 * A search the home page hands to the Places page. It travels with the navigation (the router's own state),
 * never in the address, so words a person typed do not end up in a link.
 */
export const HANDED_SEARCH_MAX = 100;

/** The handed-over search text, or "" when the navigation carried none. */
export function handedSearch(state: unknown): string {
  const text = state && typeof state === "object" ? (state as { search?: unknown }).search : null;
  return typeof text === "string" ? text.trim().slice(0, HANDED_SEARCH_MAX) : "";
}

/** The record id a place page hands to the near page as its centre, or null. */
export function handedPlace(state: unknown): string | null {
  const id = state && typeof state === "object" ? (state as { place?: unknown }).place : null;
  return typeof id === "string" && id.length > 0 && id.length <= 200 ? id : null;
}
