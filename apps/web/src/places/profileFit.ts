import type { PackRecord, UserProfile } from "@access/shared";
import { compareMobilityProfile, lengthToMm, parseTransferSide } from "@access-tools/place/mobility";

export type FitAnswer = "yes" | "no" | "unknown" | "not-saved" | "conflict";

export interface ProfileComparison {
  equipment: string | null;
  width: { saved: number | null; recorded: number | null; answer: FitAnswer };
  length: { saved: number | null; recorded: number | null; answer: FitAnswer };
  transfer: { saved: string | null; recorded: string | null; answer: FitAnswer };
}

const TRANSFER_KEYS = ["transfer_side", "toilets:transfer", "wheelchair:transfer"] as const;
const LENGTH_KEYS = ["clear_length_mm", "door_clear_length_mm", "chair_length_mm"] as const;

function fieldText(record: PackRecord, key: string): string | null {
  const value = record.fields[key]?.value;
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text || text.toUpperCase() === "UNKNOWN") return null;
  return text;
}

const DOOR_KEYS = ["door_clear_width_mm", "door_width_mm", "door_width", "door:width", "entrance:width"] as const;

function doorReading(key: string, text: string): { key: string; value: string } {
  if ((key === "door_width" || key === "door:width" || key === "entrance:width") && /^[0-9]+(?:\.[0-9]+)?$/.test(text)) {
    return { key, value: `${text} m` };
  }
  return { key, value: text };
}

function doorReadings(record: PackRecord): Array<{ key: string; value: string }> {
  return DOOR_KEYS.flatMap((key) => {
    const text = fieldText(record, key);
    return text ? [doorReading(key, text)] : [];
  });
}

function lengthMillimetres(record: PackRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const text = fieldText(record, key);
    if (!text) continue;
    const value = lengthToMm(text, key.endsWith("_mm"));
    if (value !== null) return value;
  }
  return null;
}

function verdictAnswer(verdict: "yes" | "no" | "conflict" | "unknown"): FitAnswer {
  if (verdict === "yes" || verdict === "no" || verdict === "conflict") return verdict;
  return "unknown";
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
  const readings = doorReadings(record);
  const compared = compareMobilityProfile(
    {
      chairWidth: widthSaved,
      transferSide: transferSaved && transferSaved !== "prefer_not_to_say" ? transferSaved : undefined,
    },
    { doorWidths: readings, transferSide: TRANSFER_KEYS.map((key) => fieldText(record, key)).find((value) => value) ?? undefined },
  );
  const widthRecorded = readings.map((reading) => lengthToMm(reading.value, reading.key.endsWith("_mm"))).find((value) => value !== null) ?? null;
  const lengthRecorded = lengthMillimetres(record, LENGTH_KEYS);
  const transferRecorded = TRANSFER_KEYS.map((key) => fieldText(record, key)).find((value) => value) ?? null;
  const transferAnswer: FitAnswer = !transferSaved || transferSaved === "prefer_not_to_say"
    ? "not-saved"
    : !transferRecorded || !parseTransferSide(transferRecorded)
      ? "unknown"
      : verdictAnswer(compared.transferSide);
  const widthAnswer: FitAnswer = widthSaved === null ? "not-saved" : verdictAnswer(compared.doorWidth);
  const lengthAnswer: FitAnswer = lengthSaved === null ? "not-saved" : lengthRecorded === null ? "unknown" : lengthRecorded >= lengthSaved ? "yes" : "no";
  return {
    equipment: equipment && equipment !== "prefer_not_to_say" ? equipment : null,
    width: { saved: widthSaved, recorded: compared.doorWidth === "conflict" ? null : widthRecorded, answer: widthAnswer },
    length: { saved: lengthSaved, recorded: lengthRecorded, answer: lengthAnswer },
    transfer: { saved: transferSaved, recorded: parseTransferSide(transferRecorded) ? transferRecorded : null, answer: transferAnswer },
  };
}
