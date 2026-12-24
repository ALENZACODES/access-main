import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { PackRecord, PackSourceEntry } from "@access/shared";
import type { SearchHit } from "@access-main/data-client";
import { DEFAULT_SEARCH_REGION, RegionPicker } from "../places/PlaceSearchParts.tsx";
import { handedPlace } from "../places/handedSearch.ts";
import { sharedPackSource } from "../places/packAccess.ts";
import { placeHintFor, rememberPlace } from "../places/placeHints.ts";
import { pointOf } from "../places/placeFacts.ts";
import { formatOpeningHours } from "../places/hoursFormat.ts";
import { categoryLabel } from "../places/fieldLabels.ts";
import { useDocumentTitle } from "../shell/useDocumentTitle.ts";
import { StateNotice } from "../states/StateNotice.tsx";
import { ACCESS_WORD, accessLevel, stated, statedSteps, type AccessLevel } from "./accessWord.ts";
import { bearingDegrees, compassWords, distanceText, type Point } from "./geo.ts";
import { askPosition, type PositionProblem } from "./position.ts";
import { tell, type Locale, type WordKey } from "./words.ts";

const TARGET = { minHeight: 44, display: "inline-flex", alignItems: "center" } as const;
const FIELD = { minHeight: 44 } as const;
const RADII = [250, 500, 1000, 2000] as const;
const LIST_LIMIT = 40;
const MATCH_LIMIT = 8;
/** Above this, the record files for a kind are read only after the person asks. */
const ASK_FIRST_BYTES = 2_000_000;

type Kind = "washroom" | "transit" | "venue";
const KINDS: ReadonlyArray<{ id: Kind; label: WordKey }> = [
  { id: "washroom", label: "kindWashroom" },
  { id: "transit", label: "kindTransit" },
  { id: "venue", label: "kindVenue" },
];
const PROBLEM: Record<PositionProblem, WordKey> = { denied: "positionDenied", unavailable: "positionUnavailable", unsupported: "positionUnsupported" };

type Centre = { point: Point; from: "position"; accuracyM: number | null } | { point: Point; from: "place"; name: string };
type Found = Array<{ record: PackRecord; distanceM: number }>;
type ListState =
  | { phase: "idle" }
  | { phase: "ask"; bytes: number }
  | { phase: "loading" }
  | { phase: "failed" }
  | { phase: "ready"; found: Found; sources: PackSourceEntry[] };

export interface NearItem {
  id: string;
  name: string;
  nameLang?: Locale;
  /** What kind of thing it is and where inside the building. `fromSource` marks text kept in the source's language. */
  detail: Array<{ text: string; fromSource: boolean }>;
  where: string;
  level: AccessLevel;
  extras: string[];
  /** Opening hours in plain words, or as the source wrote them when the App cannot read the form. */
  hours: { text: string; fromSource: boolean } | null;
}

function megabytes(locale: Locale, bytes: number): string {
  const text = (bytes / 1_000_000).toFixed(1);
  return locale === "fr" ? `${text.replace(".", ",")}\u00a0Mo` : `${text} MB`;
}

/** One row of the list: what it is called, where it is from the centre, and what its record states. */
export function nearItem(centre: Point, found: { record: PackRecord; distanceM: number }, locale: Locale): NearItem {
  const { record, distanceM } = found;
  const named = stated(record, "name");
  const kind = stated(record, "facility_type") ?? stated(record, "category");
  const usableKind = kind && !["yes", "toilets"].includes(kind.toLowerCase()) ? kind : null;
  const translatedKind = usableKind ? categoryLabel(usableKind, locale) : null;
  const readableKind = usableKind ? (translatedKind ?? usableKind.replace(/_/g, " ")) : null;
  const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
  // The same name can cover several records in one building; the kind and the spot inside tell them apart.
  const building = stated(record, "building");
  const detail = [
    named && readableKind ? { text: capital(readableKind), fromSource: translatedKind === null } : null,
    ...[stated(record, "location"), building !== named ? building : null].map((text) => (text ? { text: capital(text), fromSource: true } : null)),
  ].filter((part): part is { text: string; fromSource: boolean } => part !== null);
  const unnamed = tell(locale, record.tranche === "washroom" ? "unnamedWashroom" : record.tranche === "transit" ? "unnamedStop" : "unnamedPlace");
  const at = pointOf(record);
  const where = !at || distanceM < 10
    ? tell(locale, "itemHere")
    : tell(locale, "itemWhere", { distance: distanceText(locale, distanceM), direction: compassWords(locale, bearingDegrees(centre, at)) });
  const extras: string[] = [];
  const steps = statedSteps(record);
  if (steps !== null && steps > 0) extras.push(tell(locale, "extraSteps", { count: steps }));
  if (stated(record, "adult_changing_table")?.toLowerCase() === "yes") extras.push(tell(locale, "extraAdultChange"));
  if (stated(record, "status")?.toLowerCase() === "closed") extras.push(tell(locale, "extraClosed"));
  const level = stated(record, "level") ?? stated(record, "level_name");
  if (level) extras.push(tell(locale, "extraLevel", { level }));
  const writtenHours = stated(record, "opening_hours");
  const readHours = writtenHours ? formatOpeningHours(writtenHours, locale) : null;
  return {
    id: record.id,
    name: named ?? (readableKind ? capital(readableKind) : unnamed),
    ...(locale === "fr" && (named || (readableKind && translatedKind === null)) ? { nameLang: "en" as const } : {}),
    detail,
    where,
    level: accessLevel(record),
    extras,
    hours: readHours ? { text: readHours, fromSource: false } : writtenHours ? { text: writtenHours, fromSource: true } : null,
  };
}

/** Bytes of the record files a kind needs around a point, from the pack's own list. */
async function bytesNeeded(kind: Kind, point: Point, radiusM: number): Promise<number> {
  const source = await sharedPackSource();
  if (!source) return 0;
  // Only the part sizes are read here, so only that much of the pack's list is described.
  const pack = (await source.manifest()) as unknown as { tranches?: Partial<Record<Kind, { cells?: Record<string, { parts?: Array<{ bytes: number }> }> }>> };
  const cells = await source.cellsFor({ ...point, radiusM });
  let total = 0;
  for (const cell of cells) for (const part of pack.tranches?.[kind]?.cells?.[cell]?.parts ?? []) total += Number.isFinite(part.bytes) ? part.bytes : 0;
  return total;
}

export function NearPage() {
  const { i18n } = useTranslation();
  const locale: Locale = i18n.language.startsWith("fr") ? "fr" : "en";
  const placeId = handedPlace(useLocation().state);
  const ids = useId();
  useDocumentTitle(tell(locale, "nearTitle"));

  const [centre, setCentre] = useState<Centre | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<PositionProblem | null>(null);
  const [region, setRegion] = useState(DEFAULT_SEARCH_REGION);
  const [name, setName] = useState("");
  const [matches, setMatches] = useState<{ phase: "idle" | "searching" | "failed" } | { phase: "ready"; hits: SearchHit[] }>({ phase: "idle" });
  const [kind, setKind] = useState<Kind>("washroom");
  const [radius, setRadius] = useState<number>(500);
  const [onlyYes, setOnlyYes] = useState(false);
  const [allowed, setAllowed] = useState<Kind | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [list, setList] = useState<ListState>({ phase: "idle" });
  // With no data pack to read, the page says so and every control stays off, as on Places.
  const [pack, setPack] = useState<"checking" | "ready" | "none">("checking");
  useEffect(() => {
    let active = true;
    void sharedPackSource()
      .then(async (source) => {
        if (!source) return false;
        await source.manifest();
        return true;
      })
      .then(
        (found) => { if (active) setPack(found ? "ready" : "none"); },
        () => { if (active) setPack("none"); },
      );
    return () => { active = false; };
  }, []);
  const off = pack !== "ready";

  // A place page links here and hands over its record id with the navigation; that place becomes the centre.
  useEffect(() => {
    if (!placeId) return;
    let active = true;
    void sharedPackSource()
      .then((source) => source?.get(placeId, placeHintFor(placeId)) ?? null)
      .then(
        (record) => {
          const at = record ? pointOf(record) : null;
          if (active && record && at) setCentre({ point: at, from: "place", name: stated(record, "name") ?? tell(locale, "unnamedPlace") });
        },
        () => undefined,
      );
    return () => { active = false; };
  }, [placeId, locale]);

  const point = centre?.point ?? null;
  useEffect(() => {
    if (!point) return;
    let active = true;
    const read = async (): Promise<ListState> => {
      if (allowed !== kind) {
        const bytes = await bytesNeeded(kind, point, radius);
        if (bytes > ASK_FIRST_BYTES) return { phase: "ask", bytes };
      }
      const source = await sharedPackSource();
      if (!source?.nearby) return { phase: "failed" };
      const found = await source.nearby(point, { tranches: [kind], radiusM: radius, limit: LIST_LIMIT });
      const sources = new Map<string, PackSourceEntry>();
      for (const item of found) for (const entry of source.sourcesFor(item.record)) sources.set(entry.sourceId, entry);
      return { phase: "ready", found, sources: [...sources.values()].sort((a, b) => a.name.localeCompare(b.name)) };
    };
    setList({ phase: "loading" });
    read().then(
      (next) => { if (active) setList(next); },
      () => { if (active) setList({ phase: "failed" }); },
    );
    return () => { active = false; };
  }, [point, kind, radius, allowed, attempt]);

  const items = useMemo(() => {
    if (list.phase !== "ready" || !point) return [];
    for (const item of list.found) {
      const at = pointOf(item.record);
      // Kept in memory only, so opening the place reads the right files; nothing goes into the link.
      if (at) rememberPlace(item.record.id, at.lat, at.lon, item.record.tranche);
    }
    const rows = list.found.map((item) => nearItem(point, item, locale));
    return onlyYes ? rows.filter((row) => row.level === "yes") : rows;
  }, [list, point, locale, onlyYes]);

  const usePosition = () => {
    if (off) return;
    setAsking(true);
    setProblem(null);
    void askPosition().then((answer) => {
      setAsking(false);
      if (answer.ok) setCentre({ point: answer.point, from: "position", accuracyM: answer.accuracyM });
      else setProblem(answer.problem);
    });
  };

  const findCentre = (event: FormEvent) => {
    event.preventDefault();
    const text = name.trim();
    if (!text || off) return;
    setMatches({ phase: "searching" });
    void sharedPackSource()
      .then((source) => {
        if (!source) throw new Error("no pack");
        return source.search(text, { region, limit: MATCH_LIMIT, tranches: ["venue", "washroom", "transit"] });
      })
      .then(
        (hits) => setMatches({ phase: "ready", hits: hits.filter((hit) => Boolean(hit.name?.trim()) && Number.isFinite(hit.lat) && Number.isFinite(hit.lon) && !(hit.lat === 0 && hit.lon === 0)) }),
        () => setMatches({ phase: "failed" }),
      );
  };

  const kindWords = tell(locale, kind === "venue" ? "kindOfVenue" : kind === "transit" ? "kindTransit" : "kindWashroom");
  const distance = distanceText(locale, radius);
  const usesOsm = list.phase === "ready" && list.sources.some((entry) => entry.licence.toUpperCase().startsWith("ODBL"));

  return (
    <div className="stack">
      <h1>{tell(locale, "nearTitle")}</h1>
      <p className="lead">{tell(locale, "nearLead")}</p>
      {pack === "checking" ? <p className="fine-print" role="status">{tell(locale, "packChecking")}</p> : null}
      {pack === "none" ? <p className="fine-print" role="status">{tell(locale, "packNone")}</p> : null}

      <section className="panel stack" aria-labelledby={`${ids}-centre`}>
        <h2 id={`${ids}-centre`}>{tell(locale, "centreHeading")}</h2>
        <div className="button-row">
          <button type="button" className="btn btn-primary" style={FIELD} disabled={asking || off} aria-describedby={`${ids}-position-note`} onClick={usePosition}>
            {tell(locale, "useMyPosition")}
          </button>
        </div>
        <p id={`${ids}-position-note`} className="fine-print">{tell(locale, "positionNote")}</p>
        {asking ? <p role="status">{tell(locale, "positionAsking")}</p> : null}
        {problem ? <p role="alert">{tell(locale, PROBLEM[problem])}</p> : null}

        <form className="stack" onSubmit={findCentre}>
          <RegionPicker value={region} onChange={setRegion} locale={locale} purpose="places" />
          <div className="field">
            <label htmlFor={`${ids}-name`}>{tell(locale, "nameAPlace")}</label>
            <span id={`${ids}-name-help`} className="field-help">{tell(locale, "nameAPlaceHelp")}</span>
            <input id={`${ids}-name`} type="text" autoComplete="off" style={FIELD} disabled={off} value={name} aria-describedby={`${ids}-name-help`} onChange={(event) => setName(event.currentTarget.value)} />
          </div>
          <div className="button-row">
            <button type="submit" className="btn btn-secondary" style={FIELD} disabled={off}>{tell(locale, "findCentre")}</button>
          </div>
        </form>
        {matches.phase === "searching" ? <p role="status">{tell(locale, "centreSearching")}</p> : null}
        {matches.phase === "failed" ? <p role="alert">{tell(locale, "centreFailed")}</p> : null}
        {matches.phase === "ready" && matches.hits.length === 0 ? <p role="status">{tell(locale, "centreNoMatch")}</p> : null}
        {matches.phase === "ready" && matches.hits.length > 0 ? (
          <div className="stack">
            <h3>{tell(locale, "centreMatches")}</h3>
            <ul className="nearby-list">
              {matches.hits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    className="btn btn-quiet"
                    style={FIELD}
                    onClick={() => {
                      setCentre({ point: { lat: hit.lat, lon: hit.lon }, from: "place", name: hit.name ?? "" });
                      setMatches({ phase: "idle" });
                    }}
                  >
                    {tell(locale, "useAsCentre", { name: hit.name ?? "" })}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p role="status">
          {!centre ? tell(locale, "centreNone")
            : centre.from === "place" ? tell(locale, "centreIsPlace", { name: centre.name })
              : centre.accuracyM !== null ? tell(locale, "centreIsPosition", { accuracy: distanceText(locale, centre.accuracyM) })
                : tell(locale, "centreIsPositionPlain")}
        </p>
      </section>

      <section className="panel stack" aria-labelledby={`${ids}-show`}>
        <h2 id={`${ids}-show`}>{tell(locale, "showHeading")}</h2>
        <div className="field">
          <label htmlFor={`${ids}-kind`}>{tell(locale, "kindLabel")}</label>
          <select id={`${ids}-kind`} style={FIELD} value={kind} onChange={(event) => setKind(event.currentTarget.value as Kind)}>
            {KINDS.map((option) => <option key={option.id} value={option.id}>{tell(locale, option.label)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${ids}-radius`}>{tell(locale, "radiusLabel")}</label>
          <select id={`${ids}-radius`} style={FIELD} value={String(radius)} onChange={(event) => setRadius(Number(event.currentTarget.value))}>
            {RADII.map((metres) => <option key={metres} value={String(metres)}>{distanceText(locale, metres)}</option>)}
          </select>
        </div>
        <label style={{ ...TARGET, gap: "0.6rem" }}>
          <input type="checkbox" checked={onlyYes} onChange={(event) => setOnlyYes(event.currentTarget.checked)} style={{ width: 24, height: 24 }} />
          <span>{tell(locale, "onlyYes")}</span>
        </label>
      </section>

      {centre ? (
        <section className="stack" aria-labelledby={`${ids}-list`}>
          <h2 id={`${ids}-list`}>{tell(locale, "listHeading", { kind: kindWords, distance })}</h2>
          {list.phase === "loading" ? <p role="status">{tell(locale, "listLoading")}</p> : null}
          {list.phase === "ask" ? (
            <>
              <p role="status">{tell(locale, "listAsk", { size: megabytes(locale, list.bytes) })}</p>
              <div className="button-row">
                <button type="button" className="btn btn-secondary" style={FIELD} onClick={() => setAllowed(kind)}>{tell(locale, "listAskGo")}</button>
              </div>
            </>
          ) : null}
          {list.phase === "failed" ? (
            <StateNotice
              lang={locale}
              view={{ role: "alert", title: tell(locale, "listFailedTitle"), description: tell(locale, "listFailed"), actions: [{ id: "retry", label: tell(locale, "tryAgain"), minTargetPx: 44 }] }}
              onAction={{ retry: () => setAttempt((count) => count + 1) }}
            />
          ) : null}
          {list.phase === "ready" && list.found.length === 0 ? <p role="status">{tell(locale, "listNone", { distance })}</p> : null}
          {list.phase === "ready" && list.found.length > 0 && items.length === 0 ? <p role="status">{tell(locale, "listNoneFiltered", { distance })}</p> : null}
          {list.phase === "ready" && items.length > 0 ? (
            <>
              <p className="result-count" role="status">{tell(locale, "listCount", { count: items.length })}</p>
              <ul className="stack result-items">
                {items.map((item) => (
                  <li key={item.id} className="place-hit">
                    <Link to={`/places/${encodeURIComponent(item.id)}`} style={TARGET}><span lang={item.nameLang}>{item.name}</span></Link>
                    {item.detail.length > 0 ? (
                      <p className="place-hit-kind">
                        {item.detail.map((part, index) => (
                          <span key={part.text}>{index > 0 ? " · " : null}<span lang={locale === "fr" && part.fromSource ? "en" : undefined}>{part.text}</span></span>
                        ))}
                      </p>
                    ) : null}
                    <p className="place-hit-kind">{item.where}</p>
                    <p className="result-note">{[tell(locale, ACCESS_WORD[item.level]), ...item.extras].join(" · ")}</p>
                    {item.hours ? (
                      <p className="result-note">
                        {tell(locale, "hoursLabel")}{locale === "fr" ? "\u00a0: " : ": "}
                        <span lang={locale === "fr" && item.hours.fromSource ? "en" : undefined}>{item.hours.text}</span>
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {list.phase === "ready" && list.sources.length > 0 ? (
            <section className="stack" aria-labelledby={`${ids}-sources`}>
              <h3 id={`${ids}-sources`}>{tell(locale, "sourcesHeading")}</h3>
              <ul>
                {list.sources.map((entry) => (
                  <li key={entry.sourceId}>{tell(locale, "sourceLine", { name: entry.name, licence: entry.licence, date: entry.retrieved })}</li>
                ))}
              </ul>
              {usesOsm ? <p className="fine-print">{tell(locale, "osmCredit")} · {tell(locale, "osmLicence")}</p> : null}
            </section>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
