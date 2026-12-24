/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import type { PackRecord } from "@access/shared";
import { PlaceOutside } from "./PlaceOutside.tsx";

/** Labelled test data, not a real place or a real accessibility fact. */
const f = (value: string | number) => ({ value, source_id: "fixture", licence: "OGL-Toronto-1.0", retrieved_at: "2026-11-16", tier: 0 as const });
const library: PackRecord = {
  id: "fixture:ACD", tranche: "venue", region: "n43.5_w079.5",
  fields: { name: f("Fixture Library"), category: f("library"), addr_city: f("Toronto"), lat: f(43.70814), lon: f(-79.26911), wheelchair: f("yes"), step_count: f("0") },
};
const noPoint: PackRecord = { id: "fixture:2", tranche: "venue", region: "n43.5_w079.5", fields: { name: f("No position"), lat: f("UNKNOWN"), lon: f("UNKNOWN") } };

afterEach(cleanup);
const show = (record: PackRecord, locale: "en" | "fr") => render(<MemoryRouter><PlaceOutside record={record} locale={locale} /></MemoryRouter>);

describe("PlaceOutside", () => {
  it("sums the record up in plain sentences, counting what is unknown", () => {
    show(library, "en");
    const short = screen.getByRole("region", { name: "In short" });
    expect(within(short).getByText("Library in Toronto. Mobility device access: recorded as yes. 2 of 8 access details are recorded; the rest are unknown.")).toBeTruthy();
  });

  it("links out with the place's position only, in a new tab, and says what a link carries", async () => {
    const { container } = show(library, "en");
    const outside = screen.getByRole("region", { name: "See it and get there" });
    const links = within(outside).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "What is near this place",
      "Street-level photos of this spot (opens Google Maps)",
      "Photos taken near this spot (opens Wikimedia Commons)",
      "Directions to here by transit (opens Google Maps)",
      "Directions to here on foot or rolling (opens Google Maps)",
      "This spot on the map (opens OpenStreetMap)",
      "Open this spot in your maps app",
    ]);
    // The record id travels with the navigation, not in the address.
    expect(links[0]!.getAttribute("href")).toBe("/near");
    for (const link of links.slice(1, 6)) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.getAttribute("href")).toContain("43.70814");
      expect(link.getAttribute("href")).toContain("-79.26911");
    }
    expect(links[6]!.getAttribute("href")).toBe("geo:43.70814,-79.26911");
    expect(within(outside).getByText("Each link opens another service in your browser. The link carries this place’s position, not yours. The App does not check what that service shows.")).toBeTruthy();
    const run = await axe.run(container, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } });
    expect(run.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("makes no outside link for a record with no position", () => {
    show(noPoint, "en");
    const outside = screen.getByRole("region", { name: "See it and get there" });
    expect(within(outside).queryAllByRole("link")).toEqual([]);
    expect(within(outside).getByText("This record has no position, so no outside link can be made.")).toBeTruthy();
  });

  it("speaks French", () => {
    show(library, "fr");
    expect(screen.getByRole("region", { name: "En bref" }).textContent).toContain("Accès avec une aide à la mobilité\u00a0: noté oui.");
    const outside = screen.getByRole("region", { name: "Voir le lieu et s’y rendre" });
    expect(within(outside).getByRole("link", { name: "Itinéraire jusqu’ici en transport en commun (ouvre Google Maps)" })).toBeTruthy();
  });
});
