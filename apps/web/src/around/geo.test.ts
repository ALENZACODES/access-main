import { describe, expect, it } from "vitest";
import { bearingDegrees, compassWords, distanceText, isPoint } from "./geo.ts";

const union = { lat: 43.6452, lon: -79.3806 };

describe("near-list geometry", () => {
  it("accepts only real latitude and longitude pairs", () => {
    expect(isPoint(43.6, -79.3)).toBe(true);
    expect(isPoint(91, 0)).toBe(false);
    expect(isPoint(0, 181)).toBe(false);
    expect(isPoint(Number.NaN, 0)).toBe(false);
    expect(isPoint("43.6", -79.3)).toBe(false);
  });

  it("gives the bearing from one point to another", () => {
    expect(Math.round(bearingDegrees(union, { lat: 43.6552, lon: -79.3806 }))).toBe(0);
    expect(Math.round(bearingDegrees(union, { lat: 43.6452, lon: -79.3706 }))).toBe(90);
    expect(Math.round(bearingDegrees(union, { lat: 43.6352, lon: -79.3806 }))).toBe(180);
    expect(Math.round(bearingDegrees(union, { lat: 43.6452, lon: -79.3906 }))).toBe(270);
  });

  it("names one of eight directions in both languages", () => {
    expect([0, 44, 46, 90, 135, 180, 225, 270, 315, 359].map((d) => compassWords("en", d))).toEqual(
      ["north", "north-east", "north-east", "east", "south-east", "south", "south-west", "west", "north-west", "north"],
    );
    expect(compassWords("fr", 90)).toBe("à l’est");
    expect(compassWords("fr", -90)).toBe("à l’ouest");
    expect(compassWords("en", 720)).toBe("north");
  });

  it("writes a distance in metres or kilometres, with French spacing", () => {
    expect(distanceText("en", 4)).toBe("10 m");
    expect(distanceText("en", 64)).toBe("60 m");
    expect(distanceText("en", 1180)).toBe("1.2 km");
    expect(distanceText("fr", 64)).toBe("60\u00a0m");
    expect(distanceText("fr", 1180)).toBe("1,2\u00a0km");
  });
});
