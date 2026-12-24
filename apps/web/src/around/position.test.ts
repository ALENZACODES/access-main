import { describe, expect, it, vi } from "vitest";
import { askPosition } from "./position.ts";

type Done = (position: { coords: { latitude: number; longitude: number; accuracy?: number } }) => void;
type Failed = (error: { code: number }) => void;

describe("asking a device for its position", () => {
  it("says so when the browser has no locator", async () => {
    expect(await askPosition(null)).toEqual({ ok: false, problem: "unsupported" });
  });

  it("asks once and returns the point with its accuracy", async () => {
    const getCurrentPosition = vi.fn((done: Done) => done({ coords: { latitude: 43.6452, longitude: -79.3806, accuracy: 18 } }));
    expect(await askPosition({ getCurrentPosition })).toEqual({ ok: true, point: { lat: 43.6452, lon: -79.3806 }, accuracyM: 18 });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it("leaves the accuracy unknown when the device does not give one", async () => {
    const answer = await askPosition({ getCurrentPosition: (done: Done) => done({ coords: { latitude: 45.4, longitude: -75.7 } }) });
    expect(answer).toEqual({ ok: true, point: { lat: 45.4, lon: -75.7 }, accuracyM: null });
  });

  it("reports a refusal as denied and any other failure as unavailable", async () => {
    expect(await askPosition({ getCurrentPosition: (_done: Done, failed: Failed) => failed({ code: 1 }) })).toEqual({ ok: false, problem: "denied" });
    expect(await askPosition({ getCurrentPosition: (_done: Done, failed: Failed) => failed({ code: 2 }) })).toEqual({ ok: false, problem: "unavailable" });
    expect(await askPosition({ getCurrentPosition: (_done: Done, failed: Failed) => failed({ code: 3 }) })).toEqual({ ok: false, problem: "unavailable" });
  });

  it("does not pass on a reading that is not a real position", async () => {
    const answer = await askPosition({ getCurrentPosition: (done: Done) => done({ coords: { latitude: Number.NaN, longitude: 0 } }) });
    expect(answer).toEqual({ ok: false, problem: "unavailable" });
  });
});
