/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PackPlaceView } from "@access-tools/place";
import { createEmptyProfile, type PackRecord, type PackSourceEntry } from "@access/shared";
import { toPlaceEquipmentProfile } from "./equipmentProfile.ts";

/**
 * With the real place package from the lane: a door width the record gives
 * with an explicit unit is compared with the saved chair width. Without a
 * width on either side the result stays Unknown. The record below is test
 * data in the pack's shape, not a real place.
 */

const source: PackSourceEntry = {
  sourceId: "osm-ontario", name: "OpenStreetMap", licence: "ODbL-1.0", licenceUrl: "https://opendatacommons.org/licenses/odbl/",
  attribution: "© OpenStreetMap contributors, ODbL", retrieved: "2026-11-13", shareAlike: true, inWebPack: true, heldReason: null,
};
const field = (value: string) => ({ value, source_id: "osm-ontario", licence: "ODbL-1.0", retrieved_at: "2026-11-13", tier: 0 as const });
const record: PackRecord = {
  id: "test:door", tranche: "venue", region: "toronto",
  fields: { name: field("Test entrance"), "door:width": field("0.9 m") },
};

function withWidth(width: number | null) {
  return toPlaceEquipmentProfile({ ...createEmptyProfile("2026-12-15T12:00:00.000Z", "en"), equipment_type_general: "manual_chair", chair_width_mm: width });
}

function fitText() {
  const heading = screen.getByRole("heading", { name: "Fit with your profile" });
  return within(heading.closest("section") as HTMLElement).getAllByRole("listitem").map((item) => item.textContent ?? "");
}

afterEach(cleanup);

describe("door width against the saved chair width, with the real place view", () => {
  it("is a known yes when the chair is narrower than the recorded door", () => {
    render(<PackPlaceView record={record} sources={[source]} locale="en" profile={withWidth(680)} />);
    expect(fitText().find((line) => /door/i.test(line))).toMatch(/Known yes/);
  });

  it("is a known no when the chair is wider than the recorded door", () => {
    render(<PackPlaceView record={record} sources={[source]} locale="en" profile={withWidth(950)} />);
    expect(fitText().find((line) => /door/i.test(line))).toMatch(/Known no/);
  });

  it("stays Unknown with no saved width", () => {
    render(<PackPlaceView record={record} sources={[source]} locale="en" profile={withWidth(null)} />);
    expect(fitText().find((line) => /door/i.test(line))).toMatch(/Unknown/);
  });
});
