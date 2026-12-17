/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/index.ts";

vi.mock("../storage/repository.ts", () => ({ listCacheEntries: async () => [] }));
vi.mock("../shell/useOnline.ts", () => ({ useOnline: () => true }));

const { BuildCardPage } = await import("./BuildCardPage.tsx");
const i18n = initI18n();

beforeAll(() => { i18n.options.react = { ...i18n.options.react, useSuspense: false }; });
afterEach(cleanup);

describe("build card", () => {
  it("does not call the live build sample data", async () => {
    await i18n.changeLanguage("en");
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter><BuildCardPage /></MemoryRouter>
      </I18nextProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Build card" })).toBeTruthy();
    expect(screen.queryByText(/Sample data/i)).toBeNull();
  });
});
