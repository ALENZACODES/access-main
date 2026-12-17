import type { PackRecord, UserProfile } from "@access/shared";

export type FitAnswer = "yes" | "no" | "unknown" | "not-saved";

export interface ProfileComparison {
  equipment: string | null;
  width: { saved: number | null; recorded: number | null; answer: FitAnswer };
  length: { saved: number | null; recorded: number | null; answer: FitAnswer };
  transfer: { saved: string | null; recorded: string | null; answer: FitAnswer };
}

const TRANSFER_KEYS = ["transfer_side", "toilets:transfer", "wheelchair:transfer"] as const;
const LENGTH_KEYS = ["clear_length_mm", "door_clear_length_mm", "chair_length_mm"] as const;
const WIDTH_KEYS = ["door_clear_width_mm", "door_width_mm"] as const;

function fieldText(record: PackRecord, key: string): string | null {
  const value = record.fields[key]?.value;
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text || text.toUpperCase() === "UNKNOWN") return null;
  return text;
}

function millimetres(record: PackRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const text = fieldText(record, key);
    if (!text) continue;
    const value = Number(text);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

function compareSize(saved: number | null, recorded: number | null): FitAnswer {
  if (saved === null) return "not-saved";
  if (recorded === null) return "unknown";
  return recorded >= saved ? "yes" : "no";
}

function transferMatches(saved: string, recorded: string): boolean {
  const want = saved.toLowerCase();
  const got = recorded.toLowerCase();
  if (want === "prefer_not_to_say") return false;
  if (want === "both" || got === "both") return true;
  return want === got;
}

/** What the saved profile can be compared with on this record. Missing measurements stay unknown. */
export function compareProfile(profile: UserProfile | null | undefined, record: PackRecord): ProfileComparison | null {
  if (!profile) return null;
  const equipment = profile.equipment_type_general;
  const widthSaved = typeof profile.chair_width_mm === "number" && profile.chair_width_mm > 0 ? profile.chair_width_mm : null;
  const lengthSaved = typeof profile.chair_length_mm === "number" && profile.chair_length_mm > 0 ? profile.chair_length_mm : null;
  const transferSaved = profile.transfer_side_preference;
  const useful = Boolean(equipment) || widthSaved !== null || lengthSaved !== null || (transferSaved !== null && transferSaved !== "prefer_not_to_say");
  if (!useful) return null;
  const widthRecorded = millimetres(record, WIDTH_KEYS);
  const lengthRecorded = millimetres(record, LENGTH_KEYS);
  const transferRecorded = TRANSFER_KEYS.map((key) => fieldText(record, key)).find((value) => value) ?? null;
  const transferAnswer: FitAnswer = !transferSaved || transferSaved === "prefer_not_to_say"
    ? "not-saved"
    : transferRecorded === null
      ? "unknown"
      : transferMatches(transferSaved, transferRecorded) ? "yes" : "no";
  return {
    equipment: equipment && equipment !== "prefer_not_to_say" ? equipment : null,
    width: { saved: widthSaved, recorded: widthRecorded, answer: compareSize(widthSaved, widthRecorded) },
    length: { saved: lengthSaved, recorded: lengthRecorded, answer: compareSize(lengthSaved, lengthRecorded) },
    transfer: { saved: transferSaved, recorded: transferRecorded, answer: transferAnswer },
  };
}
