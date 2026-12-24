/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PackRecord, PackSourceEntry } from "@access/shared";
import { initI18n } from "../i18n/index.ts";

/** The near page over a replaced pack source and a replaced locator. Every record below is labelled test data. */
const nearby = vi.fn();
const search = vi.fn();
const get = vi.fn();
const cellsFor = vi.fn(async () => ["n43.5_w079.5"]);
const partBytes = { washroom: 140_000, transit: 480_000, venue: 26_800_000 };
const packList = async () => ({
  regions: [{ id: "toronto", label: { en: "Toronto", fr: "Toronto" }, cells: ["n43.5_w079.5"] }],
  search: { "n43.5_w079.5": { bytes: 9_700_000 } },
  tranches: Object.fromEntries(Object.entries(partBytes).map(([kind, bytes]) => [kind, { cells: { "n43.5_w079.5": { parts: [{ bytes }] } } }])),
});
const manifest = vi.fn(packList);
const crem: PackSourceEntry = { sourceId: "fixture-washrooms", name: "Fixture washrooms (test data)", licence: "OGL-Toronto-1.0", licenceUrl: "", attribution: "", retrieved: "2026-11-16", shareAlike: false, inWebPack: true, heldReason: null };
const osm: PackSourceEntry = { sourceId: "osm-ontario", name: "OpenStreetMap (test data)", licence: "ODbL-1.0", licenceUrl: "", attribution: "", retrieved: "2026-11-13", shareAlike: true, inWebPack: true, heldReason: null };
const sourcesFor = vi.fn((record: PackRecord) => (record.id.startsWith("osm:") ? [osm] : [crem]));
vi.mock("../places/packAccess.ts", () => ({ sharedPackSource: async () => ({ nearby, search, get, cellsFor, manifest, sourcesFor }) }));
const askPosition = vi.fn();
vi.mock("./position.ts", () => ({ askPosition: () => askPosition() }));

const { NearPage, nearItem } = await import("./NearPage.tsx");
const { placeHintFor } = await import("../places/placeHints.ts");
const i18n = initI18n();

const f = (value: string | number, source = crem.sourceId, licence = crem.licence) => ({ value, source_id: source, licence, retrieved_at: "2026-11-16", tier: 0 as const });
const universal: PackRecord = {
  id: "fixture-washrooms:54", tranche: "washroom", region: "n43.5_w079.5",
  fields: { name: f("Union Station"), lat: f(43.64538), lon: f(-79.380302), facility_type: f("Universal Washroom"), wheelchair: f("yes"), location: f("Promenade"), building: f("Union Station"), opening_hours: f("Mo-Su 05:30-20:00"), adult_changing_table: f("yes") },
};
const male: PackRecord = {
  id: "fixture-washrooms:51", tranche: "washroom", region: "n43.5_w079.5",
  fields: { name: f("Union Station"), lat: f(43.64538), lon: f(-79.380302), facility_type: f("Male Washroom"), wheelchair: f("no"), location: f("Food court B2"), opening_hours: f("Mon-Sun 5:30am-12:45am") },
};
const unnamed: PackRecord = {
  id: "osm:node/1", tranche: "washroom", region: "n43.5_w079.5",
  fields: { name: f("UNKNOWN", osm.sourceId, osm.licence), lat: f(43.6461, osm.sourceId, osm.licence), lon: f(-79.3806, osm.sourceId, osm.licence), wheelchair: f("UNKNOWN", osm.sourceId, osm.licence) },
};
const found = [{ record: universal, distanceM: 28 }, { record: male, distanceM: 28 }, { record: unnamed, distanceM: 100 }];

afterEach(() => {
  cleanup();
  for (const mock of [nearby, search, get, askPosition]) mock.mockReset();
  manifest.mockImplementation(packList);
});

async function view(lang: "en" | "fr", state?: unknown) {
  await i18n.changeLanguage(lang);
  return render(<I18nextProvider i18n={i18n}><MemoryRouter initialEntries={[{ pathname: "/near", state }]}><NearPage /></MemoryRouter></I18nextProvider>);
}

/** The button, once the page has found the data pack and switched its controls on. */
async function ready(name: string): Promise<HTMLElement> {
  const button = screen.getByRole("button", { name });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  return button;
}

async function axeViolations(container: HTMLElement) {
  const run = await axe.run(container, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } });
  return run.violations.map((violation) => violation.id);
}

describe("NearPage", () => {
  it("reads nothing and asks for no position until the person chooses a centre", async () => {
    await view("en");
    expect(screen.getByRole("heading", { level: 1, name: "Near me" })).toBeTruthy();
    expect(screen.getByText("No centre is chosen yet.")).toBeTruthy();
    expect(screen.getByText("Your position is used on this device to sort the list. The App does not send it and does not save it.")).toBeTruthy();
    expect(askPosition).not.toHaveBeenCalled();
    expect(nearby).not.toHaveBeenCalled();
  });

  it("lists washrooms around the device's position, nearest first, with what each record states", async () => {
    askPosition.mockResolvedValue({ ok: true, point: { lat: 43.6452, lon: -79.3806 }, accuracyM: 18 });
    nearby.mockResolvedValue(found);
    const { container } = await view("en");
    fireEvent.click(await ready("Use my position"));
    expect(await screen.findByText("Centre: your position, to within about 20 m.")).toBeTruthy();
    const list = await screen.findByRole("region", { name: "Washrooms within 500 m" });
    expect(nearby).toHaveBeenCalledWith({ lat: 43.6452, lon: -79.3806 }, { tranches: ["washroom"], radiusM: 500, limit: 40 });
    expect(within(list).getByText("3 shown, nearest first.")).toBeTruthy();
    const rows = within(list).getAllByRole("listitem").filter((row) => row.className === "place-hit");
    expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(["Union Station", "Union Station", "Washroom, no name recorded"]);
    expect(within(rows[0]!).getByRole("link").getAttribute("href")).toBe("/places/fixture-washrooms%3A54");
    expect(rows[0]!.textContent).toContain("Universal Washroom · Promenade");
    expect(rows[0]!.textContent).toContain("30 m north-east");
    expect(rows[0]!.textContent).toContain("Mobility device access: recorded as yes · Adult change table recorded");
    expect(rows[0]!.textContent).toContain("Hours: every day, 5:30 a.m. to 8 p.m.");
    expect(rows[1]!.textContent).toContain("Hours: Mon-Sun 5:30am-12:45am");
    expect(rows[1]!.textContent).toContain("Male Washroom · Food court B2");
    expect(rows[1]!.textContent).toContain("Mobility device access: recorded as no");
    expect(rows[2]!.textContent).toContain("100 m north");
    expect(rows[2]!.textContent).toContain("Mobility device access: unknown");
    expect(within(list).getByText("Fixture washrooms (test data) (OGL-Toronto-1.0), 2026-11-16")).toBeTruthy();
    expect(within(list).getByText("© OpenStreetMap contributors · Open Database License (ODbL)")).toBeTruthy();
    expect(placeHintFor("fixture-washrooms:54")).toEqual({ cells: ["n43.5_w079.5"], tranche: "washroom" });
    expect(await axeViolations(container)).toEqual([]);
  });

  it("filters to records stated as yes, and says so when none is", async () => {
    askPosition.mockResolvedValue({ ok: true, point: { lat: 43.6452, lon: -79.3806 }, accuracyM: null });
    nearby.mockResolvedValue(found);
    await view("en");
    fireEvent.click(await ready("Use my position"));
    expect(await screen.findByText("Centre: your position.")).toBeTruthy();
    await screen.findByText("3 shown, nearest first.");
    fireEvent.click(screen.getByRole("checkbox", { name: "Only show records where access with a mobility device is recorded as yes" }));
    expect(await screen.findByText("1 shown, nearest first.")).toBeTruthy();
    nearby.mockResolvedValue([{ record: male, distanceM: 28 }]);
    fireEvent.change(screen.getByLabelText("How far"), { target: { value: "250" } });
    expect(await screen.findByText("None within 250 m is recorded as yes. Clear the filter to see the others.")).toBeTruthy();
  });

  it("says why when the device does not share its position, and still lets a place be named", async () => {
    askPosition.mockResolvedValue({ ok: false, problem: "denied" });
    await view("en");
    fireEvent.click(await ready("Use my position"));
    expect((await screen.findByRole("alert")).textContent).toBe("This device did not share its position. You can allow it in your browser settings, or name a place below.");
    expect(nearby).not.toHaveBeenCalled();

    search.mockResolvedValue([
      { id: "gtfs:fixture:UN", tranche: "transit", name: "Union Station GO", nameNorm: "union station go", lat: 43.645195, lon: -79.3806 },
      { id: "osm:way/9", tranche: "venue", name: "No position", nameNorm: "no position", lat: 0, lon: 0 },
    ]);
    nearby.mockResolvedValue([]);
    fireEvent.change(screen.getByLabelText("Or name a place to use as the centre"), { target: { value: "Union Station" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use Union Station GO as the centre" }));
    expect(screen.queryByRole("button", { name: "Use No position as the centre" })).toBeNull();
    expect(search).toHaveBeenCalledWith("Union Station", { region: "toronto", limit: 8, tranches: ["venue", "washroom", "transit"] });
    expect(await screen.findByText("Centre: Union Station GO.")).toBeTruthy();
    expect(await screen.findByText("None recorded within 500 m. The App’s records cover Ontario. Unknown stays unknown.")).toBeTruthy();
    expect(nearby).toHaveBeenCalledWith({ lat: 43.645195, lon: -79.3806 }, { tranches: ["washroom"], radiusM: 500, limit: 40 });
  });

  it("asks before a large download, and reads places only after the person agrees", async () => {
    askPosition.mockResolvedValue({ ok: true, point: { lat: 43.6452, lon: -79.3806 }, accuracyM: 18 });
    nearby.mockResolvedValue([]);
    await view("en");
    fireEvent.click(await ready("Use my position"));
    await screen.findByRole("region", { name: "Washrooms within 500 m" });
    await waitFor(() => expect(nearby).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Kind"), { target: { value: "venue" } });
    expect(await screen.findByText("Reading these records needs a download of about 26.8 MB. It is kept until you close the App, not saved.")).toBeTruthy();
    expect(nearby).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Download and show them" }));
    await waitFor(() => expect(nearby).toHaveBeenLastCalledWith({ lat: 43.6452, lon: -79.3806 }, { tranches: ["venue"], radiusM: 500, limit: 40 }));
  });

  it("shows a failed read as a failure with a way to try again, not as an empty list", async () => {
    askPosition.mockResolvedValue({ ok: true, point: { lat: 43.6452, lon: -79.3806 }, accuracyM: 18 });
    nearby.mockRejectedValueOnce(new Error("network"));
    await view("en");
    fireEvent.click(await ready("Use my position"));
    const failed = await screen.findByRole("alert");
    expect(within(failed).getByRole("heading", { name: "The nearby records could not be read" })).toBeTruthy();
    expect(within(failed).getByText("Check the connection and try again. Nothing is shown as empty until a read succeeds.")).toBeTruthy();
    expect(screen.queryByText(/None recorded within/)).toBeNull();
    nearby.mockResolvedValue(found);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("3 shown, nearest first.")).toBeTruthy();
  });

  it("uses the place a place page hands over as the centre", async () => {
    get.mockResolvedValue(universal);
    nearby.mockResolvedValue([]);
    await view("en", { place: "fixture-washrooms:54" });
    expect(await screen.findByText("Centre: Union Station.")).toBeTruthy();
    expect(get).toHaveBeenCalledWith("fixture-washrooms:54", expect.anything());
    expect(askPosition).not.toHaveBeenCalled();
  });

  it("works in French, marking source text as English", async () => {
    askPosition.mockResolvedValue({ ok: true, point: { lat: 43.6452, lon: -79.3806 }, accuracyM: 18 });
    nearby.mockResolvedValue(found);
    const { container } = await view("fr");
    expect(screen.getByRole("heading", { level: 1, name: "Près de moi" })).toBeTruthy();
    fireEvent.click(await ready("Utiliser ma position"));
    // The no-break spaces are part of the sentence, so the text is compared as written.
    expect(await screen.findByText("Centre\u00a0: votre position, à environ 20\u00a0m près.", { normalizer: (text) => text })).toBeTruthy();
    const list = await screen.findByRole("region", { name: "Toilettes dans un rayon de 500\u00a0m" });
    const first = within(list).getAllByRole("listitem").filter((row) => row.className === "place-hit")[0]!;
    expect(within(first).getByText("Union Station").getAttribute("lang")).toBe("en");
    expect(within(first).getByText("Promenade").getAttribute("lang")).toBe("en");
    expect(first.textContent).toContain("30\u00a0m au nord-est");
    expect(first.textContent).toContain("Accès avec une aide à la mobilité\u00a0: noté oui");
    const second = within(list).getAllByRole("listitem").filter((row) => row.className === "place-hit")[1]!;
    expect(within(second).getByText("Mon-Sun 5:30am-12:45am").getAttribute("lang")).toBe("en");
    expect(within(list).getByText("© OpenStreetMap contributors · Open Database License (ODbL)")).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("NearPage with no data pack", () => {
  it("says the part is not available and keeps every control off", async () => {
    manifest.mockRejectedValue(new Error("no pack"));
    await view("en");
    expect(await screen.findByText("This part of the App is not available yet. No records are shown.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Use my position" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Find" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Or name a place to use as the centre") as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Use my position" }));
    expect(askPosition).not.toHaveBeenCalled();
  });
});

describe("nearItem", () => {
  it("names an unnamed record by its kind and says when it is at the centre", () => {
    const stop: PackRecord = { id: "gtfs:fixture:1", tranche: "transit", region: "n43.5_w079.5", fields: { name: f("UNKNOWN"), lat: f(43.6452), lon: f(-79.3806), wheelchair_boarding: f("some_vehicles_accessible"), level_name: f("Concourse") } };
    const item = nearItem({ lat: 43.6452, lon: -79.3806 }, { record: stop, distanceM: 0 }, "en");
    expect(item.name).toBe("Transit stop, no name recorded");
    expect(item.where).toBe("At the centre");
    expect(item.level).toBe("some");
    expect(item.extras).toEqual(["Level: Concourse"]);
    expect(item.detail).toEqual([]);
    expect(item.hours).toBeNull();
  });
});
