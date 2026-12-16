/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, type JourneyPlan, type UserProfile } from "@access/shared";
import { initI18n } from "../i18n/index.ts";

/**
 * A planned trip ends with the way in at the destination: the route checks no
 * entrance, so the plan sends the person to the place page, which compares
 * the record's door width with their saved chair width.
 */

let current: UserProfile | null = null;
vi.mock("../profile/ProfileProvider.tsx", () => ({ useProfileState: () => ({ profile: current }) }));

const { JourneyPlanDetails } = await import("./JourneyForm.tsx");
const i18n = initI18n();

const position = { source_id: "osm-ontario", source_name: "OpenStreetMap", licence: "ODbL-1.0", retrieved_at: "2026-11-13", tier: 0 as const };
const plan: JourneyPlan = {
  id: "plan-1",
  summary: "Rolling route",
  provenance: {
    source_name: "OpenStreetMap", source_url: null, licence: "ODbL-1.0", licence_url: null, source_date: "2026-11-13",
    retrieved_at: "2026-11-13", tier: 0, prototype_label: null, freshness: "unknown",
  } as JourneyPlan["provenance"],
  liveStatus: "unavailable",
  endpoints: [
    { role: "origin", id: "osm:node/1", name: "Union Station", position },
    { role: "destination", id: "osm:way/2 b", name: "Harbourfront Centre", position },
  ],
};

async function view(language: "en" | "fr", items: readonly JourneyPlan[] = [plan]) {
  await i18n.changeLanguage(language);
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter><JourneyPlanDetails items={items} /></MemoryRouter>
    </I18nextProvider>,
  );
}

beforeAll(() => {
  i18n.options.react = { ...i18n.options.react, useSuspense: false };
});
afterEach(() => {
  cleanup();
  current = null;
});

describe("the way in at the destination", () => {
  it("links to the destination's place page, for the destination only", async () => {
    await view("en");
    const step = screen.getByTestId("journey-way-in");
    expect(within(step).getByRole("heading", { level: 2 }).textContent).toBe("The way in at Harbourfront Centre");
    const link = within(step).getByRole("link", { name: "Check the way in at Harbourfront Centre against your saved profile" });
    expect(link.getAttribute("href")).toBe("/places/osm%3Away%2F2%20b");
    expect(screen.getAllByTestId("journey-way-in")).toHaveLength(1);
    expect(step.textContent).toContain("does not check");
  });

  it("asks for a chair width only when none is saved", async () => {
    await view("en");
    expect(screen.getByTestId("journey-way-in").textContent).toContain("Save your chair width");
    cleanup();
    current = { ...createEmptyProfile("2026-12-15T12:00:00.000Z", "en"), equipment_type_general: "manual_chair", chair_width_mm: 640 };
    await view("en");
    expect(screen.getByTestId("journey-way-in").textContent).not.toContain("Save your chair width");
  });

  it("is in French with French spacing", async () => {
    await view("fr");
    const step = screen.getByTestId("journey-way-in");
    expect(within(step).getByRole("heading", { level: 2 }).textContent).toBe("L’entrée de Harbourfront Centre");
    expect(within(step).getByRole("link").textContent).toBe("Vérifier l’entrée de Harbourfront Centre selon votre profil enregistré");
  });

  it("shows nothing for a plan without a destination endpoint", async () => {
    await view("en", [{ ...plan, endpoints: [] }]);
    expect(screen.queryByTestId("journey-way-in")).toBeNull();
  });
});
