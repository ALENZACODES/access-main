import type { LoadPhase, PackManifest, PackRecord, PackSource, SearchHit } from "@access-main/data-client";
import { cellOf } from "./placeHints.ts";

const TRANCHES = ["venue", "washroom", "transit"] as const;

export interface ListedPlace {
  id: string;
  name: string;
  tranche: string;
  category: string;
  city: string;
  provenance: {
    source_name: string;
    source_url: null;
    licence: string;
    licence_url: null;
    source_date: string;
    retrieved_at: string;
    tier: 0 | 1;
    prototype_label: "SEEDED-OPEN-DATA" | "PROTOTYPE-UNVERIFIED";
    freshness: "unknown";
  };
}

function dayOf(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : "1970-01-01";
}

function textField(record: PackRecord, key: string): string {
  const value = record.fields[key]?.value;
  return typeof value === "string" && value.trim() && value !== "UNKNOWN" ? value.trim() : "UNKNOWN";
}

/** A list row from a record already on the device. Does not invent a licence. */
export function listedFromRecord(record: PackRecord, sourceName: string): ListedPlace | null {
  const name = record.fields.name;
  const written = typeof name?.value === "string" ? name.value.trim() : "";
  if (!name || !written || written === "UNKNOWN" || !name.licence || !name.retrieved_at) return null;
  const tierText = String(name.tier);
  const tier = tierText === "0" ? 0 : tierText === "1" ? 1 : null;
  if (tier === null) return null;
  const date = dayOf(name.retrieved_at);
  return {
    id: record.id,
    name: written,
    tranche: record.tranche,
    category: textField(record, "category"),
    city: textField(record, "addr_city"),
    provenance: {
      source_name: sourceName || name.source_id || "UNKNOWN",
      source_url: null,
      licence: name.licence,
      licence_url: null,
      source_date: date,
      retrieved_at: name.retrieved_at.length === 10 ? `${date}T00:00:00.000Z` : name.retrieved_at,
      tier,
      prototype_label: tier === 0 ? "SEEDED-OPEN-DATA" : "PROTOTYPE-UNVERIFIED",
      freshness: "unknown",
    },
  };
}

/** Index row. Licence stays Unknown unless the pack publishes exactly one source. */
export function listedFromIndex(hit: SearchHit, pack: PackManifest): ListedPlace | null {
  if (!hit.name?.trim()) return null;
  const published = pack.sources.filter((entry) => entry.inWebPack && !entry.heldReason);
  const only = published.length === 1 ? published[0] : undefined;
  const date = dayOf(only?.retrieved ?? pack.builtAt);
  const retrieved = /^\d{4}-\d{2}-\d{2}T/.test(pack.builtAt) ? pack.builtAt : `${date}T00:00:00.000Z`;
  return {
    id: hit.id,
    name: hit.name,
    tranche: hit.tranche,
    category: "UNKNOWN",
    city: "UNKNOWN",
    provenance: {
      source_name: only?.name ?? "UNKNOWN",
      source_url: null,
      licence: only?.licence ?? "UNKNOWN",
      licence_url: null,
      source_date: date,
      retrieved_at: retrieved,
      tier: 0,
      prototype_label: "PROTOTYPE-UNVERIFIED",
      freshness: "unknown",
    },
  };
}

export interface PlaceSearchReport {
  phase: LoadPhase;
  items: ListedPlace[];
}

/**
 * Name search over the search index. Detail files are read only when they are
 * already stored, so a cold search does not download record blobs.
 */
export async function searchPlaceIndex(
  source: PackSource,
  text: string,
  opts: { signal?: AbortSignal; region?: string } = {},
): Promise<PlaceSearchReport> {
  if (!text.trim()) return { phase: "empty", items: [] };
  const options = { region: opts.region, limit: 50, signal: opts.signal, tranches: [...TRANCHES] as Array<"venue" | "washroom" | "transit"> };
  const report = source.searchReport
    ? await source.searchReport(text, options)
    : { phase: "loaded" as const, items: await source.search(text, options), fault: null };
  const pack = await source.manifest() as PackManifest;
  const items: ListedPlace[] = [];
  for (const hit of report.items) {
    if (opts.signal?.aborted) throw new DOMException("aborted", "AbortError");
    const cell = cellOf(hit.lat, hit.lon);
    const stored = await source.get(hit.id, {
      tranche: hit.tranche,
      cells: cell ? [cell] : [],
      storedOnly: true,
    }).catch(() => null);
    const named = stored ? listedFromRecord(stored, source.sourcesFor(stored)[0]?.name ?? "") : null;
    const row = named ?? listedFromIndex(hit, pack);
    if (row) items.push(row);
  }
  const phase: LoadPhase = report.phase === "partial" ? "partial" : items.length > 0 ? "loaded" : "empty";
  return { phase, items };
}
