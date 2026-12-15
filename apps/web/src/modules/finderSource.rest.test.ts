import { describe, expect, it } from "vitest";
import type { PackSource } from "@access-main/data-client";
import { FINDER_KINDS } from "@access/shared";
import { finderSource } from "./linked.ts";

/**
 * Benches, shelters and drinking water are venue records in the pack, so a
 * search for them reads only the venue files of the chosen area.
 */
function fakeSource(): { source: PackSource; read: string[] } {
  const read: string[] = [];
  const source = {
    manifest: async () => ({ regions: [{ id: "toronto" }] }),
    records: (tranche: string) => {
      read.push(tranche);
      return (async function* () {})();
    },
  } as unknown as PackSource;
  return { source, read };
}

async function drain(source: PackSource, tranche: string) {
  for await (const record of source.records(tranche as never, "n43.5_w079.5")) void record;
}

describe("benches, shelters and water finder", () => {
  it("is one of the finder kinds", () => {
    expect(FINDER_KINDS).toContain("rest");
  });

  it("reads only venue records", async () => {
    const { source, read } = fakeSource();
    const narrowed = finderSource(source, "rest");
    for (const tranche of ["washroom", "venue", "transit", "path"]) await drain(narrowed, tranche);
    expect(read).toEqual(["venue"]);
  });
});
