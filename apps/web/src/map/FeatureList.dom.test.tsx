/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { initI18n } from "../i18n/index.ts";
import { FeatureList, type ListFeature } from "./FeatureList.tsx";

const i18n = initI18n();

function feature(id: string, osmCredit: boolean): ListFeature {
  return {
    id, name: id, statusCode: "unknown", status: "Unknown",
    source: osmCredit ? "OpenStreetMap" : "City open data",
    licence: osmCredit ? "ODbL-1.0" : "OGL-Toronto-1.0",
    retrievedAt: "2026-11-13", retrievedOn: "2026-11-13", tier: "0", osmCredit,
  };
}

beforeAll(() => { i18n.options.react = { ...i18n.options.react, useSuspense: false }; });
afterEach(cleanup);

describe("map list keyboard and credits", () => {
  it("keeps one tab stop when the selected place is filtered out", async () => {
    await i18n.changeLanguage("en");
    render(
      <I18nextProvider i18n={i18n}>
        <FeatureList features={[feature("kept", false)]} locale="en" selectedId="gone" onSelect={() => undefined} listId="map-place-list" />
      </I18nextProvider>,
    );
    const buttons = screen.getAllByRole("button", { name: /kept/ });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.tabIndex).toBe(0);
  });

  it("credits OpenStreetMap only on an ODbL record", async () => {
    await i18n.changeLanguage("en");
    render(
      <I18nextProvider i18n={i18n}>
        <FeatureList
          features={[feature("osm-place", true), feature("city-place", false)]}
          locale="en"
          selectedId={null}
          onSelect={() => undefined}
          listId="map-place-list"
        />
      </I18nextProvider>,
    );
    expect(screen.getByRole("button", { name: /osm-place/ }).textContent).toContain("© OpenStreetMap contributors");
    expect(screen.getByRole("button", { name: /city-place/ }).textContent).not.toContain("© OpenStreetMap contributors");
    const city = screen.getByRole("button", { name: /city-place/ }).textContent ?? "";
    expect(city).toContain("OGL-Toronto-1.0");
    expect(city).toContain("2026-11-13");
    expect(city).toContain("0");
    expect(city).not.toContain("Tier Tier");
    expect(screen.getByRole("button", { name: /osm-place/ }).textContent).not.toContain("© OpenStreetMap contributors: © OpenStreetMap contributors");
  });
});
