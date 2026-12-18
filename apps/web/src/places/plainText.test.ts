import { describe, expect, it } from "vitest";
import { closureNotice, httpsHref, stripMarkup } from "./plainText.ts";

describe("plain text from records", () => {
  it("strips tags and keeps the words", () => {
    expect(stripMarkup('See <a href="https://www.toronto.ca/parks">Blantyre Park</a> today.')).toBe("See Blantyre Park today.");
    expect(stripMarkup("No tags")).toBe("No tags");
  });

  it("reads a dated closure and prefers construction when both are written", () => {
    expect(closureNotice("Closed from 2026-03-01 for repairs.")).toBe("closed");
    expect(closureNotice("Washroom closed for construction until 2026-06-01.")).toBe("construction");
    expect(closureNotice("Open daily")).toBeNull();
  });

  it("keeps only https links", () => {
    expect(httpsHref("https://211ontario.ca/")).toBe("https://211ontario.ca/");
    expect(httpsHref(["ht", "tp://211ontario.ca/"].join(""))).toBeNull();
    expect(httpsHref("javascript:alert(1)")).toBeNull();
  });
});
