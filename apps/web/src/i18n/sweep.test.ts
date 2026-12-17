import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { endorsedByForbiddenOrgSample } from "../../../../packages/shared/test/forbiddenOrg.ts";
import { describe, expect, it } from "vitest";
import indexHtml from "../../index.html?raw";
import viteConfig from "../../vite.config.ts?raw";
import { en } from "./en.ts";
import { fr } from "./fr.ts";
import { messages as featureMessages } from "../features/i18n.ts";
import { hubText } from "../hub/i18n.ts";
import { mapMessages } from "../map/i18n.ts";

/**
 * Day 24 endorsement sweep for the shell. Every user-facing string, the page
 * description, and the install manifest are scanned in both languages.
 * A hit is a confirmed overclaim to fix, not a style note.
 */
function leaves(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
}

function between(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  return from < 0 ? "" : source.slice(from, source.indexOf(end, from));
}

const SURFACES: Array<[string, string]> = [
  ...leaves(en).map(([key, text]): [string, string] => [`en.${key}`, text]),
  ...leaves(fr).map(([key, text]): [string, string] => [`fr.${key}`, text]),
  ...leaves(hubText.en).map(([key, text]): [string, string] => [`hub.en.${key}`, text]),
  ...leaves(hubText.fr).map(([key, text]): [string, string] => [`hub.fr.${key}`, text]),
  ...leaves(mapMessages.en).map(([key, text]): [string, string] => [`map.en.${key}`, text]),
  ...leaves(mapMessages.fr).map(([key, text]): [string, string] => [`map.fr.${key}`, text]),
  ...leaves(featureMessages.en).map(([key, text]): [string, string] => [`features.en.${key}`, text]),
  ...leaves(featureMessages.fr).map(([key, text]): [string, string] => [`features.fr.${key}`, text]),
  ["index.html", between(indexHtml, "<head>", "</head>")],
  ["webmanifest", between(viteConfig, "manifest: {", "icons:")],
];

const RULES: Array<{ id: string; pattern: RegExp }> = [
  { id: "endorsement", pattern: /\b(endorsed by|approved by|in partnership with|official (partner|app)|partnered with)\b/i },
  { id: "endorsement-fr", pattern: /\b(approuvée? par|en partenariat avec|partenaire officiel|application officielle)\b/i },
  { id: "verified-claim", pattern: /(?<!un)(?<!not )\bverified (place|places|data|record|records|accessible|entrance)\b/i },
  { id: "verified-claim-fr", pattern: /(?<!non )\b(lieu|lieux|données|enregistrement)s? vérifiée?s?(?![a-zà-ÿ])/i },
  { id: "guarantee", pattern: /\b(guaranteed|always accessible|fully accessible|100% accessible|garanti(e|s)?|entièrement accessible)\b/i },
  { id: "live-claim", pattern: /\b(real-time|live status is (on|shown|current))\b|\ben temps réel\b/i },
  { id: "medical-instruction", pattern: /\b(you should (take|stop|change)|consult your doctor before|dosage|medication schedule|pressure relief every|vous devriez prendre|posologie)\b/i },
  { id: "eligibility", pattern: /\b(you are eligible|vous êtes admissible|vous avez droit)\b|(?<!whether )(?<!if )\byou qualify\b/i },
  { id: "ai-mention", pattern: /\b(AI|A\.I\.|IA|artificial intelligence|intelligence artificielle|machine learning|chatbot|LLM|GPT|Claude)\b/ },
];

describe("endorsement and overclaim sweep", () => {
  it("covers every shell string and the install surfaces", () => {
    expect(SURFACES.length).toBeGreaterThan(400);
    expect(SURFACES.find(([where]) => where === "index.html")?.[1]).toContain("description");
    expect(SURFACES.find(([where]) => where === "webmanifest")?.[1]).toContain("description");
    expect(SURFACES.some(([where]) => where.startsWith("hub.en."))).toBe(true);
    expect(SURFACES.some(([where]) => where.startsWith("hub.fr."))).toBe(true);
    expect(SURFACES.some(([where]) => where.startsWith("map.en."))).toBe(true);
    expect(SURFACES.some(([where]) => where.startsWith("map.fr."))).toBe(true);
    expect(SURFACES.some(([where]) => where.startsWith("features.en."))).toBe(true);
    expect(SURFACES.some(([where]) => where.startsWith("features.fr."))).toBe(true);
  });

  it("finds no endorsement, verification, guarantee, live, medical, eligibility, or AI claim", () => {
    const hits: string[] = [];
    for (const [where, text] of SURFACES) {
      for (const rule of RULES) {
        if (rule.pattern.test(text)) hits.push(`${where} [${rule.id}] ${text.slice(0, 120)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("keeps the no-endorsement, no-medical-advice, and unverified statements in both languages", () => {
    expect(en.noEndorsement).toMatch(/^No organisation/);
    expect(fr.noEndorsement).toMatch(/^Aucune organisation/);
    expect(en.noMedical).toContain("does not give medical advice");
    expect(fr.noMedical).toContain("ne donne pas de conseil médical");
    expect(en.prototypeBanner).toContain("unverified");
    expect(fr.prototypeBanner).toContain("non vérifié");
  });

  it("keeps the same wording out of the built scripts when a build is present", () => {
    const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../dist");
    if (!statSync(dist, { throwIfNoEntry: false })?.isDirectory()) return;
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name.endsWith(".js")) files.push(full);
      }
    };
    walk(dist);
    expect(files.length).toBeGreaterThan(0);
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8")
        .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
      const rule = RULES.find((item) => item.id === "ai-mention");
      if (!rule) throw new Error("missing wording rule");
      rule.pattern.lastIndex = 0;
      if (rule.pattern.test(text)) hits.push(path.basename(file));
    }
    expect(hits).toEqual([]);
  });

  it("catches the overclaims it is meant to catch", () => {
    const samples = [
      endorsedByForbiddenOrgSample(),
      endorsedByForbiddenOrgSample("fr"),
      "Approuvé par un partenaire",
      "Verified accessible entrance",
      "Données vérifiées",
      "Lieu vérifié",
      "Fully accessible washroom",
      "Real-time elevator status",
      "You qualify for this program",
      "Powered by AI",
      "Propulsé par l'IA",
    ];
    for (const sample of samples) {
      expect(RULES.some((rule) => rule.pattern.test(sample)), sample).toBe(true);
    }
    for (const fine of ["Every record is unverified.", "Chaque enregistrement est non vérifié.", "the App does not decide whether you qualify."]) {
      expect(RULES.some((rule) => rule.pattern.test(fine)), fine).toBe(false);
    }
  });
});
