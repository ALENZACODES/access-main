/**
 * "In short": two or three plain sentences made from what a record states. Nothing is guessed, and the
 * count of unknown details is said out loud, so a short summary never reads as a clean bill of access.
 */
import type { PackRecord } from "@access/shared";
import { categoryLabel } from "../places/fieldLabels.ts";
import { ACCESS_WORD, accessLevel, stated, statedSteps } from "./accessWord.ts";
import { tell, type Locale } from "./words.ts";

/** The access details counted as known or unknown, by the kind of record. */
const ACCESS_FIELDS: Record<string, readonly string[]> = {
  venue: ["wheelchair", "step_count", "ramp", "automatic_door", "door_width", "elevator", "kerb", "surface"],
  washroom: ["wheelchair", "adult_changing_table", "changing_table", "access", "opening_hours"],
  transit: ["wheelchair_boarding", "platform_code", "level_name"],
};

export interface PlaceSentence {
  /** Sentences to show, in order. */
  lines: string[];
  known: number;
  total: number;
}

function kindWords(record: PackRecord, locale: Locale): { text: string; lang?: Locale } {
  const raw = stated(record, "category") ?? stated(record, "facility_type");
  if (raw && !["yes", "toilets"].includes(raw.toLowerCase())) {
    const translated = categoryLabel(raw, locale);
    if (translated) return { text: translated };
    const spaced = raw.replace(/_/g, " ");
    return { text: spaced.charAt(0).toUpperCase() + spaced.slice(1), ...(locale === "fr" ? { lang: "en" as const } : {}) };
  }
  return { text: tell(locale, record.tranche === "transit" ? "kindOfTransit" : record.tranche === "washroom" ? "kindOfWashroom" : "kindOfVenue") };
}

export function placeSentence(record: PackRecord, locale: Locale): PlaceSentence {
  const fields = ACCESS_FIELDS[record.tranche] ?? [];
  const known = fields.filter((key) => stated(record, key) !== null).length;
  const kind = kindWords(record, locale);
  const city = stated(record, "addr_city");
  const lines = [city ? tell(locale, "sentenceKindCity", { kind: kind.text, city }) : tell(locale, "sentenceKind", { kind: kind.text })];
  if (stated(record, "status")?.toLowerCase() === "closed") lines.push(tell(locale, "sentenceClosed"));
  lines.push(`${tell(locale, ACCESS_WORD[accessLevel(record)])}.`);
  const steps = statedSteps(record);
  if (steps !== null && steps > 0) lines.push(`${tell(locale, "extraSteps", { count: steps })}.`);
  lines.push(known === 0 ? tell(locale, "sentenceNoneKnown") : tell(locale, "sentenceKnown", { known, total: fields.length }));
  return { lines, known, total: fields.length };
}
