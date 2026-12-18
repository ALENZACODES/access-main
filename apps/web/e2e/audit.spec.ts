import { mkdirSync, writeFileSync } from "node:fs";
import { waitForAlias } from "./a11y-input/helpers.ts";
import { ROUTES } from "./shell-routes.ts";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Master plan Day 17 audit of the shell. Every route, in English and French,
 * at phone width. A Tab script visits every stop and checks visible focus
 * there. Every control is measured against WCAG 2.2 SC 2.5.8 (24 by 24 CSS
 * pixels), and its accessible name, read from Chrome's accessibility tree,
 * must contain its visible label (SC 2.5.3). axe runs on each screen.
 * The report is written to test-results/audit/shell-audit.json.
 * These checks do not prove WCAG 2.2 AA.
 */

const TARGET_MIN_PX = 24;
const LIMITATION = "Automated checks find some failures. They do not prove WCAG 2.2 AA.";

type Language = "en" | "fr";

interface Failure {
  id: string;
  severity: "blocker" | "serious" | "minor";
  screen: string;
  language: Language;
  criterion: string;
  reproduction: string[];
  observed: string;
}

interface Control {
  screen: string;
  language: Language;
  control: string;
  width: number;
  height: number;
  inline: boolean;
  targetOk: boolean;
  singleActivation: boolean;
  focusVisible: boolean | null;
  labelInName: boolean | null;
}

function tidy(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, "")
    .toLocaleLowerCase();
}

/** Marks every visible control and returns its size, label, and whether it is a native single-activation control. */
async function measure(page: Page) {
  return page.evaluate(() => {
    const selector = "a[href], button, input:not([type='hidden']), select, textarea, summary, [tabindex]:not([tabindex='-1'])";
    return Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[aria-hidden='true']");
      })
      .map((el, index) => {
        el.dataset.auditIdx = String(index);
        const box = el.getBoundingClientRect();
        const tag = el.tagName.toLowerCase();
        const field = el as HTMLInputElement;
        let label = "";
        if (tag === "a" || tag === "button" || tag === "summary") label = el.innerText;
        else if (tag === "input" || tag === "select" || tag === "textarea") {
          // Visible label is the associated <label> text, not the control's own
          // options or value (a <select> inside its label would otherwise include
          // every option in innerText).
          const associated = field.labels?.[0];
          if (associated) {
            const clone = associated.cloneNode(true) as HTMLElement;
            for (const nested of Array.from(clone.querySelectorAll("input, select, textarea, button"))) {
              nested.replaceWith(document.createTextNode(" "));
            }
            // innerText on a detached node is plain textContent, which drops the whitespace between
            // block nodes ("onlyNothing"). Lay the clone out next to the label, off screen, so the
            // browser puts back the breaks a reader sees, then remove it.
            clone.setAttribute("aria-hidden", "true");
            clone.style.position = "absolute";
            clone.style.left = "-9999px";
            associated.insertAdjacentElement("afterend", clone);
            label = clone.innerText;
            clone.remove();
          }
        }
        // WCAG 2.5.8 counts the whole area that activates the control. When the input sits inside its
        // own label (React Aria radios and checkboxes), clicking the label activates it, so the label is the target.
        const wrapping = field.labels ? Array.from(field.labels).find((item) => item.contains(el)) : undefined;
        const hitBox = wrapping ? wrapping.getBoundingClientRect() : box;
        const parentText = (el.parentElement?.innerText ?? "").replace(/\s+/g, " ").trim();
        const ownText = (el.innerText ?? "").replace(/\s+/g, " ").trim();
        return {
          index,
          tag,
          disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true",
          label: label.replace(/\s+/g, " ").trim(),
          width: Math.round(hitBox.width * 10) / 10,
          height: Math.round(hitBox.height * 10) / 10,
          inline: tag === "a" && getComputedStyle(el).display === "inline" && parentText.length > ownText.length + 10,
          native: (
            ["a", "button", "input", "select", "textarea", "summary"].includes(tag)
            || ["listbox", "option", "combobox", "radio", "checkbox", "switch", "slider", "tab", "menuitem", "menuitemcheckbox", "menuitemradio"].includes(el.getAttribute("role") ?? "")
          ) && !el.hasAttribute("ondblclick") && el.getAttribute("draggable") !== "true",
        };
      });
  });
}

async function names(page: Page, count: number): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const out: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: `[data-audit-idx="${index}"]` });
    if (!nodeId) {
      out.push("");
      continue;
    }
    const tree = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
    const node = tree.nodes.find((item) => !item.ignored) ?? tree.nodes[0];
    out.push(String(node?.name?.value ?? ""));
  }
  await cdp.detach();
  return out;
}

/** Tabs through the page. For each stop, records whether its look differs from when it is not focused. */
async function tabScript(page: Page) {
  const focus = new Map<string, boolean>();
  let firstStop = "";
  let previous = "";
  let same = 0;
  for (let press = 0; press < 200; press += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const look = () => {
        const style = getComputedStyle(el);
        return [style.outlineStyle, style.outlineWidth, style.outlineColor, style.boxShadow, style.borderColor, style.backgroundColor, style.color, style.textDecorationLine].join("|");
      };
      const style = getComputedStyle(el);
      const ring = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
      const focused = look();
      const clone = el.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone.setAttribute("aria-hidden", "true");
      clone.tabIndex = -1;
      clone.style.position = "absolute";
      clone.style.left = "-9999px";
      el.parentElement?.appendChild(clone);
      const s = getComputedStyle(clone);
      const resting = [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor, s.color, s.textDecorationLine].join("|");
      clone.remove();
      return { idx: el.dataset.auditIdx ?? `x${el.tagName}`, name: (el.innerText || el.getAttribute("aria-label") || el.tagName).replace(/\s+/g, " ").trim(), visible: ring || focused !== resting };
    });
    if (!stop) break;
    if (!firstStop) firstStop = stop.name;
    same = stop.idx === previous ? same + 1 : 0;
    if (same >= 2) return { firstStop, stops: focus.size, noTrap: false, focus };
    previous = stop.idx;
    if (focus.has(stop.idx)) break;
    focus.set(stop.idx, stop.visible);
  }
  return { firstStop, stops: focus.size, noTrap: true, focus };
}

function criterionFromTags(tags: string[]): string {
  for (const tag of tags) {
    const match = /^wcag(\d)(\d)(\d{1,2})$/.exec(tag);
    if (match) return `${match[1]}.${match[2]}.${match[3]}`;
  }
  return "best-practice";
}

test("Day 17: every shell route is audited in English and French", async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const failures: Failure[] = [];
  const controls: Control[] = [];
  const screens: Array<{ route: string; language: Language; firstStop: string; stops: number; noTrap: boolean; axe: string[] }> = [];
  const fail = (failure: Omit<Failure, "id">) => failures.push({ ...failure, id: `F${failures.length + 1}` });
  expect(ROUTES.length, "the shell route list shrank, so routes may have dropped out of the audit").toBeGreaterThanOrEqual(31);
  expect(ROUTES, "the journey planner route must stay in the audit").toContain("/journey");

  for (const language of ["en", "fr"] as const) {
    if (language === "fr") {
      await page.goto("/");
      await page.getByRole("button", { name: "Français" }).click();
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    }
    for (const route of ROUTES) {
      await page.goto(route);
      await waitForAlias(page, route);
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      const raw = await measure(page);
      const accessible = await names(page, raw.length);
      const keyboard = await tabScript(page);
      const where = (what: string) => [`Open ${route} in ${language === "fr" ? "French" : "English"} at 390 by 844.`, `Find ${what}.`];
      if (!keyboard.noTrap) fail({ severity: "blocker", screen: route, language, criterion: "2.1.2", reproduction: where("the focused control"), observed: "Focus stayed on one control for three Tab presses." });
      for (const item of raw) {
        if (item.disabled) continue;
        const name = accessible[item.index] ?? "";
        const label = `${item.tag}: ${item.label || name}`.slice(0, 100);
        const targetOk = item.inline || (item.width >= TARGET_MIN_PX && item.height >= TARGET_MIN_PX);
        const focusVisible = keyboard.focus.has(String(item.index)) ? keyboard.focus.get(String(item.index)) ?? false : null;
        const labelInName = item.label ? tidy(name).includes(tidy(item.label)) : null;
        controls.push({ screen: route, language, control: label, width: item.width, height: item.height, inline: item.inline, targetOk, singleActivation: item.native, focusVisible, labelInName });
        if (!targetOk) fail({ severity: "serious", screen: route, language, criterion: "2.5.8", reproduction: where(label), observed: `Target is ${item.width} by ${item.height} CSS pixels.` });
        if (focusVisible === false) fail({ severity: "serious", screen: route, language, criterion: "2.4.7", reproduction: [...where(label), "Reach it with Tab."], observed: "No visible change when focused." });
        if (labelInName === false) fail({ severity: "serious", screen: route, language, criterion: "2.5.3", reproduction: where(label), observed: `Accessible name "${name}" does not contain the visible label "${item.label}".` });
        if (!item.native) fail({ severity: "serious", screen: route, language, criterion: "2.1.1", reproduction: where(label), observed: "Not a native control, so single activation by key and tap is not guaranteed." });
      }
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      for (const violation of axe.violations) {
        fail({
          severity: violation.impact === "critical" ? "blocker" : "serious",
          screen: route,
          language,
          criterion: criterionFromTags(violation.tags),
          reproduction: [`Open ${route} in ${language}.`, `Run axe. Target: ${violation.nodes[0]?.target.join(" ") ?? "page"}.`],
          observed: `${violation.id}: ${violation.help}`,
        });
      }
      screens.push({ route, language, firstStop: keyboard.firstStop, stops: keyboard.stops, noTrap: keyboard.noTrap, axe: axe.violations.map((violation) => violation.id) });
    }
  }

  const report = {
    schemaVersion: "audit-report-1.0.0",
    buildId: await page.evaluate(() => document.querySelector("[data-build-id]")?.getAttribute("data-build-id") ?? ""),
    ranAt: new Date().toISOString(),
    screens,
    controls,
    failures,
    limitation: LIMITATION,
  };
  const dir = resolve(import.meta.dirname, "../test-results/audit");
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, "shell-audit.json");
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  await testInfo.attach("shell-audit.json", { path: file, contentType: "application/json" });

  expect(report.buildId).toBe("e2e");
  expect(screens).toHaveLength(ROUTES.length * 2);
  for (const row of screens) {
    expect(row.firstStop, `${row.route} ${row.language}`).toMatch(/^(Skip to main content|Aller au contenu principal)$/);
    expect(row.noTrap, `${row.route} ${row.language}`).toBe(true);
  }
  expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
  expect(controls.filter((control) => control.targetOk && control.singleActivation && control.focusVisible === true).length).toBeGreaterThanOrEqual(10);
  expect(controls.filter((control) => control.labelInName === true).length).toBeGreaterThanOrEqual(10);
});
