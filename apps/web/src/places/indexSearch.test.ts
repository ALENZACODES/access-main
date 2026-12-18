import { describe, expect, it, vi } from "vitest";
import type { PackSource, SearchHit } from "@access-main/data-client";
import { searchPlaceIndex } from "./indexSearch.ts";

const hit: SearchHit = { id: "osm:1", tranche: "venue", name: "Library", nameNorm: "library", lat: 43.65, lon: -79.38 };

function source(get: PackSource["get"]): PackSource {
  return {
    manifest: async () => ({
      version: 1,
      builtAt: "2026-11-13T00:00:00.000Z",
      sourceCommit: "fixture",
      sources: [{ sourceId: "osm", name: "OpenStreetMap", licence: "ODbL-1.0", retrieved: "2026-11-13", inWebPack: true }],
      regions: [],
      tranches: {},
      search: {},
      tiles: {},
      counts: { records: 1, byTranche: {}, bySource: {} },
    }),
    cellsFor: async () => [],
    records: async function* () {},
    search: async () => [hit],
    searchReport: async () => ({ phase: "loaded", items: [hit], fault: null }),
    get,
    sourcesFor: () => [],
    regions: async () => [],
    downloadRegion: async () => { throw new Error("no download"); },
    deleteRegion: async () => undefined,
    storedRegionIntegrity: async () => null,
    fetchRegionPartBytes: async () => new Uint8Array(),
    commitCheckedRegion: async () => { throw new Error("no commit"); },
  };
}

describe("cold place search", () => {
  it("reads the index and does not fetch a detail blob", async () => {
    const get = vi.fn(async (_id: string, hint?: { storedOnly?: boolean }) => {
      expect(hint?.storedOnly).toBe(true);
      return null;
    });
    const report = await searchPlaceIndex(source(get), "library");
    expect(report.phase).toBe("loaded");
    expect(report.items.map((item) => item.name)).toEqual(["Library"]);
    expect(report.items[0]?.provenance.licence).toBe("ODbL-1.0");
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("keeps a partial index as partial, not as a full empty list", async () => {
    const partial = source(async () => null);
    partial.searchReport = async () => ({ phase: "partial", items: [hit], fault: "network" });
    const report = await searchPlaceIndex(partial, "library");
    expect(report.phase).toBe("partial");
    expect(report.items).toHaveLength(1);
  });
});
