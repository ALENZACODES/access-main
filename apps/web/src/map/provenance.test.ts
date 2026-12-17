import { describe, expect, it } from "vitest";
import { provenanceFromFeature } from "./provenance.ts";

const catalogue = [
  { sourceId: "osm-ontario", name: "OpenStreetMap", licence: "ODbL-1.0", retrieved: "2026-11-13" },
  { sourceId: "tpl", name: "Toronto Public Library", licence: "OGL-Toronto-1.0", retrieved: "2026-11-16" },
];

describe("map feature provenance", () => {
  it("uses the tile file licence and the one catalogue source that carries that licence", () => {
    const found = provenanceFromFeature({ name: "Library" }, { licence: "ODbL-1.0", family: "odbl" }, catalogue);
    expect(found).toMatchObject({ source: "OpenStreetMap", licence: "ODbL-1.0", retrieved: "2026-11-13", tier: "", osmCredit: true });
  });

  it("reads licence, date and tier from the feature when they are recorded", () => {
    const found = provenanceFromFeature({
      source_id: "tpl",
      fields: JSON.stringify({ wheelchair: { value: "yes", licence: "OGL-Toronto-1.0", retrieved_at: "2026-11-16", tier: 0, source_id: "tpl" } }),
    }, null, catalogue);
    expect(found).toMatchObject({ source: "Toronto Public Library", licence: "OGL-Toronto-1.0", retrieved: "2026-11-16", tier: "0", osmCredit: false });
  });

  it("does not invent a tier, and does not add the OpenStreetMap credit to another licence", () => {
    const found = provenanceFromFeature({ name: "Hall" }, { licence: "OGL-Toronto-1.0", family: "open" }, [
      { sourceId: "a", name: "One", licence: "OGL-Toronto-1.0", retrieved: "2026-11-01" },
      { sourceId: "b", name: "Two", licence: "OGL-Toronto-1.0", retrieved: "2026-11-02" },
    ]);
    expect(found.tier).toBe("");
    expect(found.source).toBe("");
    expect(found.retrieved).toBe("");
    expect(found.osmCredit).toBe(false);
    expect(found.licence).toBe("OGL-Toronto-1.0");
  });
});
