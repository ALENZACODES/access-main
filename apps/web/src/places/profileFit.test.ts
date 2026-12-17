import { describe, expect, it } from "vitest";
import { createEmptyProfile } from "@access/shared";
import type { PackRecord } from "@access/shared";
import { compareProfile } from "./profileFit.ts";

const field = (value: string | number) => ({ value, source_id: "fixture", licence: "ODbL-1.0", retrieved_at: "2026-11-16", tier: 0 as const });

function record(fields: PackRecord["fields"]): PackRecord {
  return { id: "fixture", tranche: "venue", region: "toronto", fields };
}

describe("saved profile compared with a place", () => {
  it("compares width, length and transfer side, and leaves a missing measurement unknown", () => {
    const profile = {
      ...createEmptyProfile("2026-12-15T12:00:00.000Z", "en"),
      equipment_type_general: "power_chair" as const,
      chair_width_mm: 700,
      chair_length_mm: 1200,
      transfer_side_preference: "left" as const,
    };
    const fit = compareProfile(profile, record({
      door_clear_width_mm: field(750),
      clear_length_mm: field(1100),
      transfer_side: field("right"),
    }));
    expect(fit?.width.answer).toBe("yes");
    expect(fit?.length.answer).toBe("no");
    expect(fit?.transfer.answer).toBe("no");
    expect(fit?.equipment).toBe("power_chair");
  });

  it("does not treat a missing door length as a fit", () => {
    const profile = { ...createEmptyProfile("2026-12-15T12:00:00.000Z", "en"), chair_length_mm: 1100 };
    expect(compareProfile(profile, record({}))?.length).toMatchObject({ recorded: null, answer: "unknown" });
  });
});
