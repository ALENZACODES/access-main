/**
 * One plain access word for a record in the near list. It reads only what the record states.
 * A recorded no is never shown as yes, and a missing or UNKNOWN value stays unknown.
 */
import type { PackRecord } from "@access/shared";
import type { WordKey } from "./words.ts";

export type AccessLevel = "yes" | "limited" | "some" | "no" | "conflict" | "unknown";

const YES = new Set(["yes", "designated"]);
const NO = new Set(["no", "boarding_not_possible"]);

/** A field's text, or null when it is missing, empty or UNKNOWN. */
export function stated(record: PackRecord, key: string): string | null {
  const value = record.fields[key]?.value;
  const text = typeof value === "string" ? value.trim() : typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  return text && text.toUpperCase() !== "UNKNOWN" ? text : null;
}

/** Steps recorded at the entrance, or null when the record does not say. */
export function statedSteps(record: PackRecord): number | null {
  const text = stated(record, "step_count");
  if (text === null || !/^\d{1,3}$/.test(text)) return null;
  return Number(text);
}

export function accessLevel(record: PackRecord): AccessLevel {
  const word = (stated(record, "wheelchair") ?? stated(record, "wheelchair_boarding"))?.toLowerCase() ?? null;
  const steps = statedSteps(record);
  if (word === null) return "unknown";
  if (NO.has(word)) return "no";
  if (word === "limited") return "limited";
  if (word === "some_vehicles_accessible") return "some";
  if (YES.has(word)) return steps !== null && steps > 0 ? "conflict" : "yes";
  return "unknown";
}

export const ACCESS_WORD: Record<AccessLevel, WordKey> = {
  yes: "accessYes",
  limited: "accessLimited",
  some: "accessSome",
  no: "accessNo",
  conflict: "accessConflict",
  unknown: "accessUnknown",
};
