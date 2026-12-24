import { describe, expect, it } from "vitest";
import type { PackRecord } from "@access/shared";
import { placeSentence } from "./placeSentence.ts";

const f = (value: string | number) => ({ value, source_id: "fixture", licence: "OGL-Toronto-1.0", retrieved_at: "2026-11-16", tier: 0 as const });
const record = (tranche: PackRecord["tranche"], fields: Record<string, string | number>): PackRecord => ({
  id: "fixture:1", tranche, region: "n43.5_w079.5", fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, f(value)])),
});

describe("a place in short", () => {
  it("says what a place is, where, what is recorded and how much is unknown", () => {
    const library = record("venue", { name: "Albert Campbell", category: "library", addr_city: "Toronto", wheelchair: "yes", step_count: "0", automatic_door: "motion", door_width: "UNKNOWN" });
    const summary = placeSentence(library, "en");
    expect(summary.lines).toEqual([
      "Library in Toronto.",
      "Mobility device access: recorded as yes.",
      "3 of 8 access details are recorded; the rest are unknown.",
    ]);
    expect(summary.known).toBe(3);
    expect(summary.total).toBe(8);
  });

  it("does not turn a record with nothing stated into good news", () => {
    const stop = record("transit", { name: "A stop", wheelchair_boarding: "UNKNOWN" });
    expect(placeSentence(stop, "en").lines).toEqual([
      "Transit stop.",
      "Mobility device access: unknown.",
      "No access detail is recorded for this place yet. Unknown stays unknown.",
    ]);
  });

  it("mentions recorded steps and a recorded closure", () => {
    const shop = record("venue", { category: "restaurant", wheelchair: "yes", step_count: "2", status: "closed" });
    const lines = placeSentence(shop, "en").lines;
    expect(lines).toContain("The record says this place is closed.");
    expect(lines).toContain("Mobility device access: the records disagree.");
    expect(lines).toContain("2 step(s) recorded.");
  });

  it("speaks French with the App's typography", () => {
    const washroom = record("washroom", { facility_type: "toilets", addr_city: "Ottawa", wheelchair: "limited", access: "yes" });
    expect(placeSentence(washroom, "fr").lines).toEqual([
      "Toilettes à Ottawa.",
      "Accès avec une aide à la mobilité\u00a0: noté partiel.",
      "2 détails d’accès sur 5 sont notés\u202f; les autres sont inconnus.",
    ]);
  });
});
