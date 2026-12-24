import { describe, expect, it } from "vitest";
import type { PackRecord } from "@access/shared";
import { ACCESS_WORD, accessLevel, stated, statedSteps } from "./accessWord.ts";
import { tell } from "./words.ts";

const f = (value: string | number) => ({ value, source_id: "fixture", licence: "ODbL-1.0", retrieved_at: "2026-11-16", tier: 0 as const });
const record = (fields: Record<string, string | number>, tranche: PackRecord["tranche"] = "venue"): PackRecord => ({
  id: "fixture:1", tranche, region: "n43.5_w079.5", fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, f(value)])),
});

describe("the access word for a record", () => {
  it("reads a missing, empty or UNKNOWN value as nothing stated", () => {
    expect(stated(record({}), "wheelchair")).toBeNull();
    expect(stated(record({ wheelchair: "UNKNOWN" }), "wheelchair")).toBeNull();
    expect(stated(record({ wheelchair: "  " }), "wheelchair")).toBeNull();
    expect(stated(record({ wheelchair: " yes " }), "wheelchair")).toBe("yes");
  });

  it("keeps unknown as unknown", () => {
    expect(accessLevel(record({}))).toBe("unknown");
    expect(accessLevel(record({ wheelchair: "UNKNOWN" }))).toBe("unknown");
    expect(accessLevel(record({ wheelchair: "maybe" }))).toBe("unknown");
  });

  it("never shows a recorded no as yes", () => {
    expect(accessLevel(record({ wheelchair: "no" }))).toBe("no");
    expect(accessLevel(record({ wheelchair: "no", step_count: "0" }))).toBe("no");
    expect(accessLevel(record({ wheelchair_boarding: "boarding_not_possible" }, "transit"))).toBe("no");
  });

  it("reads yes, partial and some-vehicles as the record states them", () => {
    expect(accessLevel(record({ wheelchair: "yes" }))).toBe("yes");
    expect(accessLevel(record({ wheelchair: "designated" }))).toBe("yes");
    expect(accessLevel(record({ wheelchair: "limited" }))).toBe("limited");
    expect(accessLevel(record({ wheelchair_boarding: "some_vehicles_accessible" }, "transit"))).toBe("some");
  });

  it("says the records disagree when yes sits beside recorded steps", () => {
    expect(accessLevel(record({ wheelchair: "yes", step_count: "2" }))).toBe("conflict");
    expect(accessLevel(record({ wheelchair: "yes", step_count: "0" }))).toBe("yes");
    expect(statedSteps(record({ step_count: "2" }))).toBe(2);
    expect(statedSteps(record({ step_count: "a few" }))).toBeNull();
    expect(statedSteps(record({}))).toBeNull();
  });

  it("has a sentence for every level in both languages", () => {
    for (const key of Object.values(ACCESS_WORD)) {
      expect(tell("en", key)).not.toBe("");
      expect(tell("fr", key)).not.toBe("");
    }
    expect(tell("en", ACCESS_WORD.unknown)).toBe("Mobility device access: unknown");
    expect(tell("fr", ACCESS_WORD.no)).toBe("Accès avec une aide à la mobilité\u00a0: noté non");
  });
});
