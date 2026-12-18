import { describe, expect, it } from "vitest";
import { combinedStatus, entranceVerdict, recordedStatus } from "./accessStatus.ts";

describe("map and place entrance agreement", () => {
  it("does not call an entrance step-free when step_free is no", () => {
    expect(combinedStatus(["yes", "no"])).toBe("no");
    expect(combinedStatus(["no", "yes"])).toBe("no");
    expect(recordedStatus("limited")).toBe("unknown");
    expect(combinedStatus(["limited"])).toBe("unknown");
  });

  it("keeps a yes only when no field records no", () => {
    expect(combinedStatus(["yes"])).toBe("yes");
    expect(combinedStatus(["yes", "limited"])).toBe("yes");
    expect(combinedStatus([undefined, ""])).toBe("unknown");
  });

  it("does not let wheelchair=yes hide steps or a recorded step-free no", () => {
    expect(entranceVerdict({ wheelchair: "yes", step_free: "no" })).toBe("no");
    expect(entranceVerdict({ wheelchair: "yes", step_count: 4 }, "yes")).toBe("conflict");
    expect(entranceVerdict({ wheelchair: "yes" }, "unknown")).toBe("unknown");
    expect(entranceVerdict({ "entrance:step_free": "yes" }, "yes")).toBe("yes");
  });
});
