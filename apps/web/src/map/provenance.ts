/** Licence, date and tier for one map feature, taken only from the feature or its tile file. */

export interface SourceCatalogueEntry {
  sourceId: string;
  name: string;
  licence: string;
  retrieved: string;
}

export interface TileFileMeta {
  licence: string;
  family: "open" | "odbl";
}

export interface FeatureProvenance {
  source: string;
  licence: string;
  retrieved: string;
  tier: string;
  /** True when this feature's licence is the Open Database Licence. */
  osmCredit: boolean;
}

function textOf(value: unknown): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed.toUpperCase() === "UNKNOWN") return "";
    return trimmed;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function day(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value;
}

/**
 * Source, licence, retrieval date and tier for a map feature.
 * A missing value stays empty. A tile file's licence is the licence recorded for that file.
 * A tier is used only when the feature itself states one, and only one.
 */
export function provenanceFromFeature(
  props: Record<string, unknown>,
  file: TileFileMeta | null,
  catalogue: readonly SourceCatalogueEntry[],
): FeatureProvenance {
  let parsed: Record<string, unknown> = {};
  try {
    if (typeof props.fields === "string") parsed = JSON.parse(props.fields) as Record<string, unknown>;
    else parsed = asRecord(props.fields) ?? {};
  } catch {
    parsed = {};
  }
  const bag = { ...props, ...parsed };
  let sourceId = textOf(bag.source_id) || textOf(bag.sourceId);
  let source = textOf(bag.source_name) || textOf(bag.source);
  let licence = textOf(bag.licence) || textOf(bag.license);
  let retrieved = textOf(bag.retrieved_at) || textOf(bag.retrieved) || textOf(bag.source_date);
  const tiers = new Set<string>();
  const directTier = textOf(bag.tier);
  if (directTier) tiers.add(directTier);
  for (const value of Object.values(bag)) {
    const fact = asRecord(value);
    if (!fact || !("value" in fact)) continue;
    sourceId ||= textOf(fact.source_id);
    licence ||= textOf(fact.licence);
    retrieved ||= textOf(fact.retrieved_at);
    const factTier = textOf(fact.tier);
    if (factTier) tiers.add(factTier);
  }
  if (!licence && file?.licence) licence = file.licence;
  const matches = catalogue.filter((entry) => {
    if (sourceId && entry.sourceId === sourceId) return true;
    return !sourceId && Boolean(licence) && entry.licence.toLowerCase() === licence.toLowerCase();
  });
  const names = [...new Set(matches.map((entry) => entry.name.trim()).filter(Boolean))];
  if (!source && names.length === 1) source = names[0] ?? "";
  if (!source && sourceId) source = sourceId;
  const dates = [...new Set(matches.map((entry) => day(entry.retrieved)).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))];
  if (!retrieved && dates.length === 1) retrieved = dates[0] ?? "";
  const tier = tiers.size === 1 ? [...tiers][0] ?? "" : "";
  return { source, licence, retrieved, tier, osmCredit: /odbl/i.test(licence) };
}
