/** Entrance and need status shared by the map list. A recorded no is never shown as yes. */

const YES = new Set(["yes", "true", "1", "designated", "accessible"]);
const NO = new Set(["no", "false", "0", "not_accessible"]);

export type RecordedStatus = "yes" | "no" | "unknown";

/** The same yes/no words the place page uses. Anything else, including "limited", stays unknown. */
export function recordedStatus(value: unknown): RecordedStatus {
  if (value === true) return "yes";
  if (value === false) return "no";
  if (value === 1 || value === "1") return "yes";
  if (value === 0 || value === "0") return "no";
  if (typeof value !== "string" && typeof value !== "number") return "unknown";
  const word = String(value).trim().toLowerCase();
  if (YES.has(word)) return "yes";
  if (NO.has(word)) return "no";
  return "unknown";
}

/**
 * Several fields for one need. A recorded no wins over a recorded yes, so
 * wheelchair=yes does not override step_free=no.
 */
export function combinedStatus(values: readonly unknown[]): RecordedStatus {
  let sawYes = false;
  for (const value of values) {
    const status = recordedStatus(value);
    if (status === "no") return "no";
    if (status === "yes") sawYes = true;
  }
  return sawYes ? "yes" : "unknown";
}
