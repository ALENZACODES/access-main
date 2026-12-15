/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/index.ts";

/**
 * The safety panel is embedded in the shell: the header's language switch is
 * the only one, so a button inside the page cannot change and save the whole
 * app's language (it raced the next page load in the route-input e2e test).
 */

const seen = vi.hoisted(() => [] as Array<{ language: string; embedded?: boolean }>);
vi.mock("@access-tools/safety", () => ({
  SafetyPanel: (props: { language: string; embedded?: boolean }) => {
    seen.push({ language: props.language, embedded: props.embedded });
    return <div>safety panel</div>;
  },
}));

const { default: SafetyPage } = await import("./SafetyPage.tsx");
const i18n = initI18n();

async function view(language: "en" | "fr") {
  await i18n.changeLanguage(language);
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter><SafetyPage /></MemoryRouter>
    </I18nextProvider>,
  );
}

beforeAll(() => {
  i18n.options.react = { ...i18n.options.react, useSuspense: false };
});
afterEach(() => {
  cleanup();
  seen.length = 0;
});

describe("the safety page in the shell", () => {
  it("embeds the panel in the shell language", async () => {
    await view("en");
    expect(seen.at(-1)).toEqual({ language: "en", embedded: true });
    cleanup();
    await view("fr");
    expect(seen.at(-1)).toEqual({ language: "fr", embedded: true });
  });
});
