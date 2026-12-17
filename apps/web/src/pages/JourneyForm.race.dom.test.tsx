/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ModuleResult, PlaceHit } from "@access/shared";
import { initI18n } from "../i18n/index.ts";
import { JourneyForm } from "./JourneyForm.tsx";

const i18n = initI18n();
beforeAll(() => { i18n.options.react = { ...i18n.options.react, useSuspense: false }; });
afterEach(cleanup);

function hit(id: string, name: string): PlaceHit {
  return {
    id, name,
    provenance: {
      source_name: "Fixture", source_url: null, licence: "ODbL-1.0", licence_url: null,
      source_date: "2026-11-01", retrieved_at: "2026-11-01", tier: 0, prototype_label: "SEEDED-OPEN-DATA", freshness: "unknown",
    },
  };
}

describe("journey place search order", () => {
  it("ignores an older search that finishes after a newer one", async () => {
    await i18n.changeLanguage("en");
    const pending = new Map<string, (value: ModuleResult<PlaceHit>) => void>();
    render(
      <I18nextProvider i18n={i18n}>
        <JourneyForm
          canPlan
          search={(text) => new Promise((resolve) => { pending.set(text, resolve); })}
          onPlan={() => undefined}
        />
      </I18nextProvider>,
    );
    const from = screen.getByLabelText("From");
    fireEvent.change(from, { target: { value: "Union Station" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Find places for From/ })[0]!);
    fireEvent.change(from, { target: { value: "Toronto Reference Library" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Find places for From/ })[0]!);
    const library = pending.get("Toronto Reference Library");
    const union = pending.get("Union Station");
    expect(library).toBeTypeOf("function");
    expect(union).toBeTypeOf("function");
    await act(async () => {
      library!({ moduleId: "places", availability: "ready", items: [hit("lib", "Toronto Reference Library")], messageKey: "places.shellResults", asOf: null, liveStatus: "unavailable" });
    });
    expect(screen.getByText("Toronto Reference Library")).toBeTruthy();
    await act(async () => {
      union!({ moduleId: "places", availability: "ready", items: [hit("union", "Union Station")], messageKey: "places.shellResults", asOf: null, liveStatus: "unavailable" });
    });
    expect(screen.queryByText("Union Station")).toBeNull();
    expect(screen.getByText("Toronto Reference Library")).toBeTruthy();
  });
});
