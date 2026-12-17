import { describe, expect, it } from "vitest";
import { resolveStepFree, lengthToMm } from "@access-tools/place/mobility";
import { closureNotice } from "../places/plainText.ts";
import { DEV_FIXTURE_PLACES } from "./fixturePack.ts";

describe("dev fixture pack", () => {
  it("covers door units, a wheelchair and steps conflict, slopes, and dated closures", () => {
    const byId = new Map(DEV_FIXTURE_PLACES.map((place) => [place.id, place]));
    expect(lengthToMm(byId.get("fixture-door-mm")!.door_width)).toBe(900);
    expect(lengthToMm(byId.get("fixture-door-cm")!.door_width)).toBe(900);
    expect(lengthToMm(byId.get("fixture-door-m")!.door_width)).toBe(900);
    expect(resolveStepFree({ wheelchair: "yes", step_count: byId.get("fixture-steps-conflict")!.step_count })).toBe("conflict");
    expect(byId.get("fixture-construction")!.incline).toBe("8%");
    expect(closureNotice(byId.get("fixture-closed")!.description)).toBe("closed");
    expect(closureNotice(byId.get("fixture-construction")!.description)).toBe("construction");
  });
});
