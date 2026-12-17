import { describe, expect, it } from "vitest";
import { combinedStatus, recordedStatus } from "./accessStatus.ts";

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
});
