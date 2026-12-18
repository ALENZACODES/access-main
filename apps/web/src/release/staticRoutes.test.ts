import { describe, expect, it } from "vitest";
import { APP_ROUTES, redirectDocument } from "./staticRoutes.ts";

describe("static route shells", () => {
  it("covers the main screens and the tools and data redirects", () => {
    expect(APP_ROUTES).toContain("places");
    expect(APP_ROUTES).toContain("map");
    expect(APP_ROUTES).toContain("help");
    expect(APP_ROUTES).toContain("data-status");
    expect(APP_ROUTES).toContain("more");
    expect(redirectDocument("more")).toContain('url=../more/');
    expect(redirectDocument("data-status")).toContain('url=../data-status/');
  });
});
