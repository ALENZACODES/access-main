/** Folding and identical-result rules for place search. */

const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["library", "bibliotheque"],
  ["washroom", "toilet", "toilettes", "restroom", "bathroom"],
];

/** Lower case, accents removed, punctuation turned into spaces. */
export function foldQuery(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * The typed query, plus a folded synonym when the words are the same place kind
 * in the other language. "bibliothèque" also searches "library".
 */
export function queryAliases(text: string): string[] {
  const folded = foldQuery(text);
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (value: string) => {
    const key = foldQuery(value);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(key === folded ? text : value);
  };
  push(text);
  if (!folded) return out;
  const words = folded.split(" ");
  for (const group of SYNONYM_GROUPS) {
    const hit = group.find((word) => words.includes(word));
    if (!hit) continue;
    for (const alt of group) {
      if (alt === hit) continue;
      push(words.map((word) => (word === hit ? alt : word)).join(" "));
    }
  }
  return out;
}

export interface DedupedPlace {
  id: string;
  name?: string | null;
  category?: string | null;
  city?: string | null;
  tranche?: string | null;
  provenance?: { source_name?: string | null; tier?: number | string | null } | null;
}

/**
 * Drops a repeated copy of the same record id.
 * Distinct ids stay, even when the name, city and source match: two entrances
 * can share a name and still be different places.
 */
export function dedupePlaces<T extends DedupedPlace>(items: readonly T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}
