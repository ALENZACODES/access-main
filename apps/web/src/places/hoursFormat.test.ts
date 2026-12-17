/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { formatOpeningHours } from "./hoursFormat.ts";
import { localizeFieldLabel, localizeRenderedPlace } from "./fieldLabels.ts";

describe("opening hours", () => {
  it("reads an OpenStreetMap rule in both languages", () => {
    expect(formatOpeningHours("Mo-Th 09:00-20:30", "en")).toBe("Monday to Thursday, 9 a.m. to 8:30 p.m.");
    expect(formatOpeningHours("Mo-Th 09:00-20:30", "fr")).toBe("lundi à jeudi, 9 h à 20 h 30");
  });

  it("reads an English prose hour string in French", () => {
    expect(formatOpeningHours("Mon 9 a.m. to 8:30 p.m.", "fr")).toBe("lundi, 9 h à 20 h 30");
  });

  it("leaves a note it cannot read", () => {
    expect(formatOpeningHours("by appointment", "fr")).toBeNull();
  });
});

describe("raw field labels", () => {
  it("translates the keys that were left in English", () => {
    expect(localizeFieldLabel("addr housenumber (English only)", "fr")).toBe("Numéro");
    expect(localizeFieldLabel("washroom (English only)", "en")).toBe("Washroom");
    expect(localizeFieldLabel("opening hours (en anglais seulement)", "fr")).toBe("Heures d’ouverture");
  });

  it("keeps the note when the key has no wording here", () => {
    expect(localizeFieldLabel("surveyor nickname (English only)", "fr")).toBe("surveyor nickname (English only)");
  });

  it("rewrites a rendered table without touching an unknown label", () => {
    document.body.innerHTML = `<table><tr><th scope="row">addr housenumber (English only)</th><td><p>496</p></td></tr><tr><th scope="row">opening hours (English only)</th><td><p>Mon 9 a.m. to 8:30 p.m.</p></td></tr><tr><th scope="row">surveyor nickname (English only)</th><td><p>kept</p></td></tr></table>`;
    localizeRenderedPlace(document.body, "fr");
    const labels = [...document.querySelectorAll("th")].map((cell) => cell.textContent);
    expect(labels).toEqual(["Numéro", "Heures d’ouverture", "surveyor nickname (English only)"]);
    expect(document.querySelectorAll("td p")[1]?.textContent).toBe("lundi, 9 h à 20 h 30");
  });
});
