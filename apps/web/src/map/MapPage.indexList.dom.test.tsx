/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/index.ts";

/**
 * The text list is filled from the search index when the map library cannot start.
 * It does not wait for a canvas or for queryRenderedFeatures.
 */
vi.mock("../shell/useOnline.ts", () => ({ useOnline: () => true }));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));
vi.mock("./map.css", () => ({}));
vi.mock("maplibre-gl", () => ({
  default: undefined,
  Map: class {
    constructor() {
      throw new Error("webgl unavailable");
    }
  },
  addProtocol: () => undefined,
  removeProtocol: () => undefined,
}));
vi.mock("./tileCache.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./tileCache.ts")>()),
  readTileList: async () => ({ files: [], rejected: [] }),
}));
vi.mock("pmtiles", () => {
  class PMTiles { async getMetadata() { return { vector_layers: [] }; } }
  class Protocol { add() {} tile() {} }
  return { PMTiles, Protocol };
});
vi.mock("../modules/linked.ts", () => ({
  getPackSource: () => ({
    manifest: async () => ({ sources: [] }),
    listIndexed: async () => [{
      id: "library-1",
      tranche: "venue",
      name: "Toronto Reference Library",
      nameNorm: "toronto reference library",
      lat: 43.67,
      lon: -79.39,
    }],
  }),
}));

const { MapPage } = await import("./MapPage.tsx");
const i18n = initI18n();

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
  i18n.options.react = { ...i18n.options.react, useSuspense: false };
});
afterEach(cleanup);

describe("map text list without a canvas", () => {
  it("lists indexed places when the map library cannot start", async () => {
    await i18n.changeLanguage("en");
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter><MapPage /></MemoryRouter>
      </I18nextProvider>,
    );
    expect(await screen.findByRole("button", { name: /Toronto Reference Library/ })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "This list could not be loaded" })).toBeNull());
  });
});
