import { describe, expect, it } from "vitest";
import { dedupePlaces, foldQuery, queryAliases } from "./searchFold.ts";

describe("place search folding", () => {
  it("matches library and bibliothèque without case or accents", () => {
    expect(foldQuery("Library")).toBe("library");
    expect(foldQuery("BIBLIOTHÈQUE")).toBe("bibliotheque");
    expect(queryAliases("library").map(foldQuery)).toEqual(["library", "bibliotheque"]);
    expect(queryAliases("bibliothèque").map(foldQuery)).toContain("library");
    expect(queryAliases("Bibliothèque").map(foldQuery)).toContain("bibliotheque");
    expect(queryAliases("toilettes").map(foldQuery)).toContain("washroom");
  });

  it("drops only a repeated id, and keeps two entrances that share a name", () => {
    const first = { id: "a", name: "Union Station", category: "train_station", city: "Toronto", tranche: "venue", provenance: { source_name: "OpenStreetMap" } };
    const sameId = { ...first };
    const otherEntrance = { ...first, id: "b" };
    expect(dedupePlaces([first, sameId, otherEntrance]).map((item) => item.id)).toEqual(["a", "b"]);
  });
});
