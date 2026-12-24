/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/index.ts";

/**
 * Phone navigation: the toggle exists only on phone widths, and the extra
 * sections are left out of the page (not hidden with CSS) until it is opened,
 * so every focusable nav control is on screen and in order.
 */

vi.mock("../profile/ProfileProvider.tsx", () => ({
  useProfileState: () => ({ profile: null, setLanguage: vi.fn() }),
}));
vi.mock("./useApplyPreferences.ts", () => ({ useApplyPreferences: () => undefined }));
vi.mock("./useOnline.ts", () => ({ useOnline: () => true }));
vi.mock("./UpdatePrompt.tsx", () => ({ UpdatePrompt: () => null }));

const { AppShell } = await import("./AppShell.tsx");
const i18n = initI18n();

function stubWidth(compact: boolean) {
  const set = (phone: boolean) => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: phone ? 320 : 1280 });
  };
  set(compact);
  return {
    resize(next: boolean) {
      set(next);
      window.dispatchEvent(new Event("resize"));
    },
  };
}

async function view(path = "/") {
  await i18n.changeLanguage("en");
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

function navNames() {
  const nav = screen.getByRole("navigation");
  return [...nav.querySelectorAll<HTMLElement>(".nav-link")].map((el) => el.textContent?.trim());
}

beforeAll(() => {
  i18n.options.react = { ...i18n.options.react, useSuspense: false };
});
const initialWidth = window.innerWidth;
afterEach(() => {
  cleanup();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: initialWidth });
});

describe("AppShell phone navigation", () => {
  it("shows every section and no toggle on wide screens", async () => {
    stubWidth(false);
    await view();
    expect(screen.queryByRole("button", { name: "All sections" })).toBeNull();
    expect(navNames()).toHaveLength(15);
    expect(navNames()).toEqual(expect.arrayContaining(["Near me", "Rules"]));
  });

  it("keeps five sections and the toggle on a phone, with the rest left out of the page", async () => {
    stubWidth(true);
    await view();
    const toggle = screen.getByRole("button", { name: "All sections" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(navNames()).toEqual(["Home", "Places", "Map", "Journey", "Finders", "All sections"]);
    expect(within(screen.getByRole("navigation")).queryByRole("link", { name: "Settings" })).toBeNull();
  });

  it("adds the other sections after the toggle when opened, and Escape closes and refocuses", async () => {
    stubWidth(true);
    await view();
    const toggle = screen.getByRole("button", { name: "All sections" });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const names = navNames();
    expect(names).toHaveLength(16);
    expect(names.indexOf("All sections")).toBe(5);
    // The two newer sections come after Help, so the keyboard path round to Help is no longer than before.
    expect(names.indexOf("Near me")).toBeGreaterThan(names.indexOf("Help"));
    expect(names.indexOf("Rules")).toBeGreaterThan(names.indexOf("Help"));
    const settings = within(screen.getByRole("navigation")).getByRole("link", { name: "Settings" });
    settings.focus();
    fireEvent.keyDown(settings, { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
  });

  it("always keeps the current section on screen", async () => {
    stubWidth(true);
    await view("/settings");
    const link = within(screen.getByRole("navigation")).getByRole("link", { name: "Settings" });
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("drops the toggle when the window widens", async () => {
    const width = stubWidth(true);
    await view();
    expect(screen.getByRole("button", { name: "All sections" })).toBeTruthy();
    act(() => width.resize(false));
    expect(screen.queryByRole("button", { name: "All sections" })).toBeNull();
    expect(navNames()).toHaveLength(15);
  });
});
