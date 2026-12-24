/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { EMERGENCY_CONTACTS } from "@access/help/emergency-contacts";
import { EmergencyContacts } from "./EmergencyContacts.tsx";

afterEach(cleanup);

describe("EmergencyContacts", () => {
  it("keeps every number on screen as a call link, with its name beside it", () => {
    render(<EmergencyContacts language="en" />);
    const block = screen.getByRole("region", { name: "Emergency contacts" });
    const calls = within(block).getAllByRole("link").filter((link) => (link.getAttribute("href") ?? "").startsWith("tel:"));
    expect(calls.map((link) => link.getAttribute("href"))).toEqual(EMERGENCY_CONTACTS.map((item) => `tel:${item.dial}`));
    for (const [index, link] of calls.entries()) {
      const item = EMERGENCY_CONTACTS[index]!;
      expect(link.textContent).toBe(item.contact);
      const described = document.getElementById(link.getAttribute("aria-describedby") ?? "");
      expect(described?.textContent).toBe(item.name.en);
    }
    expect(calls[0]!.getAttribute("href")).toBe("tel:911");
    // The numbers are reachable without opening anything: the part that opens is still closed.
    expect(within(block).getByRole("button", { name: "What each number is for" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("opens to what each number is for and its official page, closed until asked", () => {
    render(<EmergencyContacts language="en" />);
    const block = screen.getByRole("region", { name: "Emergency contacts" });
    const toggle = within(block).getByRole("button", { name: "What each number is for" });
    const details = document.getElementById(toggle.getAttribute("aria-controls") ?? "")!;
    // Closed, the page holds no link that cannot be seen.
    expect(details.querySelectorAll("a").length).toBe(0);
    expect(within(block).getAllByRole("link").length).toBe(EMERGENCY_CONTACTS.length);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(details.textContent).toContain("These numbers are part of the App. They stay on screen with no regional pack and no connection.");
    for (const item of EMERGENCY_CONTACTS) {
      expect(details.textContent, item.id).toContain(item.detail.en);
      if (item.url) expect(details.querySelector(`a[href="${item.url}"]`), item.id).not.toBeNull();
    }
    expect([...details.querySelectorAll("a")].some((link) => (link.getAttribute("href") ?? "").startsWith("tel:"))).toBe(false);
    fireEvent.click(toggle);
    expect(details.querySelectorAll("a").length).toBe(0);
  });

  it("speaks French and passes the automated accessibility check in both languages", async () => {
    for (const language of ["en", "fr"] as const) {
      const { container } = render(<EmergencyContacts language={language} />);
      fireEvent.click(within(container).getByRole("button"));
      const run = await axe.run(container, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } });
      expect(run.violations.map((violation) => violation.id), language).toEqual([]);
      cleanup();
    }
    render(<EmergencyContacts language="fr" />);
    const block = screen.getByRole("region", { name: "Contacts d’urgence" });
    expect(within(block).getByRole("button", { name: "À quoi sert chaque numéro" })).toBeTruthy();
    expect(block.textContent).toContain(EMERGENCY_CONTACTS[0]!.name.fr);
  });
});
