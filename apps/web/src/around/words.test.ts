import { describe, expect, it } from "vitest";
import { RULES, RULE_GROUPS } from "./rules.ts";
import { tell, WORDS, type WordKey } from "./words.ts";

const keys = Object.keys(WORDS.en) as WordKey[];
const frenchRuleText = RULES.flatMap((rule) => [rule.title.fr, ...rule.points.fr]);
const englishRuleText = RULES.flatMap((rule) => [rule.title.en, ...rule.points.en]);
const allEnglish = [...keys.map((key) => WORDS.en[key]), ...englishRuleText, ...RULES.map((rule) => rule.source.name.en)];
const allFrench = [...keys.map((key) => WORDS.fr[key]), ...frenchRuleText, ...RULES.map((rule) => rule.source.name.fr)];

describe("the words for near, outside links and rules", () => {
  it("has every string in both languages, with the same placeholders", () => {
    for (const key of keys) {
      expect(WORDS.fr[key], key).toBeTruthy();
      const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(holes(WORDS.fr[key]), key).toEqual(holes(WORDS.en[key]));
    }
  });

  it("fills placeholders and leaves an unfilled one visible", () => {
    expect(tell("en", "listCount", { count: 3 })).toBe("3 shown, nearest first.");
    expect(tell("en", "listCount")).toBe("{count} shown, nearest first.");
  });

  it("follows French typography: U+00A0 before a colon, U+202F before ; ! ? and inside guillemets", () => {
    // English page titles are quoted as published, inside guillemets; the rule is checked outside them.
    const outsideQuotes = (text: string) => text.replace(/«\u202f[^»]*\u202f»/g, "");
    for (const text of allFrench) {
      const plain = outsideQuotes(text);
      expect(/[^\u00a0]:(?!\/\/)/.test(plain.replace(/\d:\d/g, "")), text).toBe(false);
      expect(/[^\u202f][;!?]/.test(plain), text).toBe(false);
      expect(/«(?!\u202f)|(?<!\u202f)»/.test(text), text).toBe(false);
      expect(text.includes("'"), text).toBe(false);
    }
  });

  it("credits OpenStreetMap with the exact words in both languages", () => {
    expect(WORDS.en.osmCredit).toBe("© OpenStreetMap contributors");
    expect(WORDS.fr.osmCredit).toBe("© OpenStreetMap contributors");
    expect(WORDS.en.osmLicence).toContain("ODbL");
    expect(WORDS.fr.osmLicence).toContain("ODbL");
  });

  it("makes no promise and gives no advice it cannot stand behind", () => {
    const banned = /wheelchair|fauteuil roulant|real[- ]time|temps réel|guarantee|garanti|fully accessible|entièrement accessible|verified|vérifié|partner|partenaire|endorsed|approuvé|you should|vous devriez|\bAI\b|\bIA\b/i;
    for (const text of [...allEnglish, ...allFrench]) expect(banned.test(text), text).toBe(false);
  });
});

describe("the rules list", () => {
  it("gives every rule a title, points in both languages, an official https page and a read date", () => {
    const hosts = new Set(["www.ontario.ca", "www.toronto.ca", "www.ttc.ca"]);
    expect(RULES.length).toBeGreaterThanOrEqual(10);
    for (const rule of RULES) {
      expect(rule.title.en && rule.title.fr, rule.id).toBeTruthy();
      expect(rule.points.en.length, rule.id).toBeGreaterThan(0);
      expect(rule.points.fr.length, rule.id).toBe(rule.points.en.length);
      const url = new URL(rule.source.url);
      expect(url.protocol, rule.id).toBe("https:");
      expect(hosts.has(url.hostname), rule.id).toBe(true);
      expect(rule.readOn, rule.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(rule.source.name.en && rule.source.name.fr, rule.id).toBeTruthy();
    }
  });

  it("uses each id once and puts every rule in a listed group", () => {
    expect(new Set(RULES.map((rule) => rule.id)).size).toBe(RULES.length);
    for (const rule of RULES) expect(RULE_GROUPS).toContain(rule.group);
    for (const group of RULE_GROUPS) expect(RULES.some((rule) => rule.group === group), group).toBe(true);
  });
});
