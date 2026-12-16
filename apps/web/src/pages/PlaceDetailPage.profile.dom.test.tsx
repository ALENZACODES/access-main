/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, type UserProfile } from "@access/shared";
import { initI18n } from "../i18n/index.ts";

/**
 * The place page passes the person's saved chair width to the place view, so
 * a recorded door width is compared with it. Before, no profile was passed
 * and the comparison could never run.
 */

const get = vi.fn();
const state = vi.hoisted(() => ({ profile: null as UserProfile | null, seen: [] as unknown[] }));

vi.mock("../modules/linked.ts", () => ({ getModules: () => ({ places: { get } }) }));
vi.mock("../profile/ProfileProvider.tsx", () => ({ useProfileState: () => ({ profile: state.profile }) }));
vi.mock("../shell/useOnline.ts", () => ({ useOnline: () => true }));
vi.mock("@access-tools/place", () => ({
  PackPlaceView: (props: { profile?: unknown }) => {
    state.seen.push(props.profile);
    return <div>pack view</div>;
  },
}));

const { PlaceDetailPage } = await import("./PlaceDetailPage.tsx");
const i18n = initI18n();

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={["/places/hall"]}>
        <Routes><Route path="/places/:id" element={<PlaceDetailPage />} /></Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

beforeAll(async () => {
  i18n.options.react = { ...i18n.options.react, useSuspense: false };
  await i18n.changeLanguage("en");
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.profile = null;
  state.seen = [];
});

function readyRecord() {
  get.mockResolvedValue({
    moduleId: "places", availability: "ready", messageKey: "placeDetail.found", asOf: "2026-11-13", liveStatus: "unavailable",
    items: [{ id: "hall", name: "Hall", record: { id: "hall", tranche: "venue", region: "toronto", fields: {} }, sources: [] }],
  });
}

describe("the place page and the saved profile", () => {
  it("passes the saved chair type and width to the place view", async () => {
    state.profile = { ...createEmptyProfile("2026-12-15T12:00:00.000Z", "en"), equipment_type_general: "power_chair", chair_width_mm: 680 };
    readyRecord();
    renderPage();
    await screen.findByText("pack view");
    expect(state.seen.at(-1)).toEqual({
      schemaVersion: "equipment-profile-1.0.0", chairType: "power", widthMm: 680, stepFreeRequired: false, adultChangeTable: false,
    });
  });

  it("passes nothing when no profile is saved", async () => {
    readyRecord();
    renderPage();
    await screen.findByText("pack view");
    expect(state.seen.at(-1)).toBeNull();
  });
});
