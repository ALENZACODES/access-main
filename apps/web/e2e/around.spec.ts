import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

// Near me, the place links and the rules page over a fixture pack served through page.route.
// Every record is test data, not a real place or an accessibility fact.
test.use({ serviceWorkers: "block" });

const cell = "n43.5_w079.5";
const field = (value: unknown) => ({ value, source_id: "osm-test", licence: "ODbL-1.0", retrieved_at: "2026-11-01", tier: 0 });
const washrooms = [
  { id: "test:w-yes", tranche: "washroom", region: "toronto", fields: { name: field("Test washroom A"), lat: field(43.6501), lon: field(-79.38), wheelchair: field("yes"), location: field("Ground floor") } },
  { id: "test:w-no", tranche: "washroom", region: "toronto", fields: { name: field("Test washroom B"), lat: field(43.652), lon: field(-79.38), wheelchair: field("no") } },
  { id: "test:w-unknown", tranche: "washroom", region: "toronto", fields: { name: field("Test washroom C"), lat: field(43.653), lon: field(-79.38), wheelchair: field("UNKNOWN") } },
];
const venues = [
  { id: "test:hall", tranche: "venue", region: "toronto", fields: { name: field("Test hall"), category: field("library"), lat: field(43.65), lon: field(-79.38), wheelchair: field("yes"), step_count: field("0") } },
];

function gz(text: string) {
  const bytes = gzipSync(text);
  return { bytes, sha256: createHash("sha256").update(bytes).digest("hex") };
}

function pack() {
  const files = new Map<string, Buffer>();
  const part = (file: string, lines: object[]) => {
    const body = gz(lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
    files.set(file, body.bytes);
    return { path: file, bytes: body.bytes.byteLength, sha256: body.sha256, count: lines.length, sourceId: "osm-test" };
  };
  const bbox = [-79.5, 43.5, -79, 44];
  const hits = [...venues, ...washrooms].map((record) => ({ id: record.id, tranche: record.tranche, name: record.fields.name.value, nameNorm: String(record.fields.name.value).toLowerCase(), lat: record.fields.lat.value, lon: record.fields.lon.value }));
  const search = gz(JSON.stringify(hits));
  files.set(`pack/v1/search/${cell}.json.gz`, search.bytes);
  const manifest = {
    version: 1, builtAt: "2026-11-01T12:00:00Z", sourceCommit: "e2e",
    sources: [{ sourceId: "osm-test", name: "OpenStreetMap", licence: "ODbL-1.0", retrieved: "2026-11-01", inWebPack: true }],
    regions: [{ id: "toronto", label: { en: "Toronto", fr: "Toronto" }, bbox: [-80, 43.5, -79, 44], cells: [cell] }],
    tranches: {
      venue: { cells: { [cell]: { bbox, parts: [part(`venues/osm-test/${cell}.ndjson.gz`, venues)] } } },
      washroom: { cells: { [cell]: { bbox, parts: [part(`washrooms/osm-test/${cell}.ndjson.gz`, washrooms)] } } },
    },
    search: { [cell]: { path: `pack/v1/search/${cell}.json.gz`, bytes: search.bytes.byteLength, sha256: search.sha256, count: hits.length } },
    tiles: {},
    counts: { records: 4, byTranche: { venue: 1, washroom: 3 }, bySource: { "osm-test": 4 } },
  };
  return { manifest, files };
}

async function serve(page: Page) {
  const { manifest, files } = pack();
  await page.route("**/data/**", async (route) => {
    const file = new URL(route.request().url()).pathname.replace(/^.*?\/data\//, "");
    if (file === "pack/v1/manifest.json") return route.fulfill({ json: manifest });
    const body = files.get(file);
    return body ? route.fulfill({ body, contentType: "application/octet-stream" }) : route.fulfill({ status: 404, body: "" });
  });
}

/** Fails the test on any request that leaves the App's own address. */
function stayHome(page: Page) {
  const outside: string[] = [];
  page.on("request", (request) => {
    const { hostname } = new URL(request.url());
    if (hostname !== "127.0.0.1" && hostname !== "localhost") outside.push(request.url());
  });
  return outside;
}

async function axeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations, `${label} ${JSON.stringify(results.violations, null, 2)}`).toEqual([]);
}

test("near me: asks for a position only on the button, sorts on the device, and sends nothing out", async ({ page, context }) => {
  const outside = stayHome(page);
  await serve(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 43.65, longitude: -79.38, accuracy: 20 });
  await page.addInitScript(() => {
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = ((...args: Parameters<Geolocation["getCurrentPosition"]>) => {
      (window as unknown as { __asked?: number }).__asked = ((window as unknown as { __asked?: number }).__asked ?? 0) + 1;
      return real(...args);
    }) as Geolocation["getCurrentPosition"];
  });
  await page.goto("/near");
  await expect(page.getByRole("heading", { level: 1, name: "Near me" })).toBeVisible();
  await expect(page.getByText("No centre is chosen yet.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __asked?: number }).__asked ?? 0)).toBe(0);

  // The button turns on once the page has found the data pack.
  const usePosition = page.getByRole("button", { name: "Use my position" });
  await expect(usePosition).toBeEnabled();
  await usePosition.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Centre: your position, to within about 20 m.")).toBeVisible();
  const list = page.getByRole("region", { name: "Washrooms within 500 m" });
  await expect(list.getByText("3 shown, nearest first.")).toBeVisible();
  const rows = list.locator("li.place-hit");
  await expect(rows.nth(0)).toContainText("Test washroom A");
  await expect(rows.nth(0)).toContainText("Ground floor");
  await expect(rows.nth(0)).toContainText("10 m north");
  await expect(rows.nth(0)).toContainText("Mobility device access: recorded as yes");
  await expect(rows.nth(1)).toContainText("Mobility device access: recorded as no");
  await expect(rows.nth(2)).toContainText("Mobility device access: unknown");
  await expect(list.getByText("© OpenStreetMap contributors · Open Database License (ODbL)")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __asked?: number }).__asked ?? 0)).toBe(1);

  await page.getByRole("checkbox", { name: "Only show records where access with a mobility device is recorded as yes" }).check();
  await expect(list.getByText("1 shown, nearest first.")).toBeVisible();
  await axeClean(page, "/near with a list");
  // The position is not in the address and not in storage the App writes.
  expect(new URL(page.url()).search).toBe("");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain("43.65");
  expect(outside).toEqual([]);
});

test("near me: a named place can be the centre, in French, by keyboard", async ({ page }) => {
  const outside = stayHome(page);
  await serve(page);
  await page.goto("/near");
  await page.getByRole("button", { name: "Français" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Près de moi" })).toBeVisible();
  await page.getByRole("textbox", { name: "Ou nommer un lieu qui servira de centre" }).fill("Test hall");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Utiliser Test hall comme centre" }).press("Enter");
  await expect(page.getByText(/^Centre\s: Test hall\.$/)).toBeVisible();
  await expect(page.getByRole("region", { name: /^Toilettes dans un rayon de 500\sm$/ }).locator("li.place-hit")).toHaveCount(3);
  await axeClean(page, "/near in French");
  expect(outside).toEqual([]);
});

test("a place page sums up the record and links out with the place's position only", async ({ page }) => {
  const outside = stayHome(page);
  await serve(page);
  await page.goto("/places/test%3Ahall");
  await expect(page.getByRole("region", { name: "In short" })).toContainText("Library. Mobility device access: recorded as yes. 2 of 8 access details are recorded; the rest are unknown.");
  const links = page.getByRole("region", { name: "See it and get there" });
  await expect(links.getByRole("link", { name: "Street-level photos of this spot (opens Google Maps)" })).toHaveAttribute("href", "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.65000%2C-79.38000");
  await expect(links.getByRole("link", { name: "Photos taken near this spot (opens Wikimedia Commons)" })).toHaveAttribute("href", "https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search=nearcoord%3A200m%2C43.65000%2C-79.38000");
  for (const link of await links.locator("a[target=_blank]").all()) await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await axeClean(page, "/places/test:hall");
  // Following the in-App link hands the record over without putting it in the address.
  await links.getByRole("link", { name: "What is near this place" }).click();
  await expect(page).toHaveURL(/\/near$/);
  await expect(page.getByText("Centre: Test hall.")).toBeVisible();
  // Nothing was requested from another service by opening or reading the page.
  expect(outside).toEqual([]);
});

test("the home search opens Places with the typed name, which is not put in the address", async ({ page }) => {
  await serve(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Name of a place" }).fill("Test hall");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/places$/);
  await expect(page.getByRole("textbox", { name: "Search places by name" })).toHaveValue("Test hall");
  await expect(page.getByRole("link", { name: "Test hall" })).toBeVisible();
});

test("the rules page shows each rule with its official page and read date, in both languages", async ({ page }) => {
  const outside = stayHome(page);
  await page.goto("/rules");
  await expect(page.getByRole("heading", { level: 1, name: "Rules for getting around" })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: "not legal advice" })).toBeVisible();
  const snow = page.getByRole("article", { name: "Snow and ice on sidewalks" });
  await expect(snow.getByRole("link")).toHaveAttribute("href", /^https:\/\/www\.toronto\.ca\//);
  await expect(snow).toContainText("Read on 2026-12-24.");
  await axeClean(page, "/rules");
  await page.getByRole("button", { name: "Français" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Règles pour se déplacer" })).toBeVisible();
  await axeClean(page, "/rules in French");
  expect(outside).toEqual([]);
});

test("with no data pack, near me says so and reads nothing", async ({ page }) => {
  await page.goto("/near");
  await expect(page.getByText("This part of the App is not available yet. No records are shown.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use my position" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Find" })).toBeDisabled();
});
