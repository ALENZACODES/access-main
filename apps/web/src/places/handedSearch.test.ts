import { describe, expect, it } from "vitest";
import { HANDED_SEARCH_MAX, handedPlace, handedSearch } from "./handedSearch.ts";

describe("what one page hands to the next with the navigation", () => {
  it("reads a handed-over search, trimmed and limited in length", () => {
    expect(handedSearch({ search: "  Union Station " })).toBe("Union Station");
    expect(handedSearch({ search: "x".repeat(300) }).length).toBe(HANDED_SEARCH_MAX);
  });

  it("reads nothing from a navigation that carried no search", () => {
    for (const state of [null, undefined, "library", 7, {}, { search: 7 }, { search: null }]) expect(handedSearch(state)).toBe("");
  });

  it("reads a handed-over record id, and nothing else", () => {
    expect(handedPlace({ place: "gtfs:gtfs-ttc:10935" })).toBe("gtfs:gtfs-ttc:10935");
    for (const state of [null, undefined, {}, { place: "" }, { place: 5 }, { place: "x".repeat(201) }]) expect(handedPlace(state)).toBeNull();
  });
});
