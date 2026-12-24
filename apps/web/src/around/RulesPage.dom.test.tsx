/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it } from "vitest";
import { initI18n } from "../i18n/index.ts";
import { RulesPage } from "./RulesPage.tsx";
import { RULES } from "./rules.ts";

const i18n = initI18n();
afterEach(cleanup);

async function view(lang: "en" | "fr") {
  await i18n.changeLanguage(lang);
  return render(<I18nextProvider i18n={i18n}><RulesPage /></I18nextProvider>);
}

describe("RulesPage", () => {
  it("says it is a summary and not legal advice, and which city it covers", async () => {
    await view("en");
    expect(screen.getByRole("heading", { level: 1, name: "Rules for getting around" })).toBeTruthy();
    expect(screen.getByRole("note").textContent).toBe("This is a plain-language summary, not legal advice. The official page decides. Rules change: each item shows the date it was read.");
    expect(screen.getByText("The City rules here are Toronto’s. Other municipalities set their own; they are not in the App yet.")).toBeTruthy();
  });

  it("shows every rule with its official page, opened outside the App, and the date it was read", async () => {
    const { container } = await view("en");
    for (const rule of RULES) {
      const item = screen.getByRole("article", { name: rule.title.en });
      for (const point of rule.points.en) expect(within(item).getByText(point)).toBeTruthy();
      const link = within(item).getByRole("link");
      expect(link.getAttribute("href")).toBe(rule.source.url);
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.textContent).toContain("(opens a site outside the App)");
      expect(item.textContent).toContain(`Read on ${rule.readOn}.`);
    }
    const run = await axe.run(container, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } });
    expect(run.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("groups the rules and links to each group from the top", async () => {
    await view("en");
    const jump = screen.getByRole("navigation", { name: "On this page" });
    expect(within(jump).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Across Ontario", "#rules-province"],
      ["In the City of Toronto", "#rules-city"],
      ["Where to report a problem", "#rules-report"],
    ]);
    expect(within(screen.getByRole("region", { name: "In the City of Toronto" })).getByRole("article", { name: "Snow and ice on sidewalks" })).toBeTruthy();
  });

  it("shows the same rules in French", async () => {
    await view("fr");
    expect(screen.getByRole("heading", { level: 1, name: "Règles pour se déplacer" })).toBeTruthy();
    for (const rule of RULES) {
      const item = screen.getByRole("article", { name: rule.title.fr });
      expect(within(item).getAllByRole("listitem").length).toBe(rule.points.fr.length);
      expect(item.textContent).toContain(`Lu le ${rule.readOn}.`);
    }
  });
});
