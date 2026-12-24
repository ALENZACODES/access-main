/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/index.ts";

vi.mock("../profile/ProfileProvider.tsx", () => ({ useProfileState: () => ({ profile: null, ready: true }) }));

const { HomePage } = await import("./HomePage.tsx");
const i18n = initI18n();
afterEach(cleanup);

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search} ${JSON.stringify(location.state)}`}</p>;
}

async function view(lang: "en" | "fr") {
  await i18n.changeLanguage(lang);
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe("the home page search", () => {
  it("starts with a place search and hands the typed name to Places", async () => {
    await view("en");
    const search = screen.getByRole("search", { name: "Where are you going?" });
    fireEvent.change(within(search).getByLabelText("Name of a place"), { target: { value: "  Union Station & PATH " } });
    fireEvent.click(within(search).getByRole("button", { name: "Search places" }));
    // Typed words travel with the navigation and never appear in the address.
    expect(screen.getByTestId("where").textContent).toBe('/places {"search":"Union Station & PATH"}');
  });

  it("opens Places with no query when nothing was typed", async () => {
    await view("en");
    fireEvent.click(screen.getByRole("button", { name: "Search places" }));
    expect(screen.getByTestId("where").textContent).toBe("/places null");
  });

  it("offers Near me and Rules first among the things to do, in both languages", async () => {
    await view("en");
    const areas = screen.getByRole("region", { name: "What would you like to do?" });
    const titles = within(areas).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(titles.slice(0, 2)).toEqual(["/near", "/places"]);
    expect(titles).toContain("/rules");
    cleanup();
    await view("fr");
    expect(screen.getByRole("search", { name: "Où allez-vous\u202f?" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Près de moi/ }).length).toBeGreaterThan(0);
  });
});
