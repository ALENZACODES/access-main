import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FINDER_KINDS, type FinderKind, type JourneyPlan, type ModuleId, type ModuleResult } from "@access/shared";
import { Button } from "../design/Button.tsx";
import { ChoiceGroup, TextInput } from "../design/fields.tsx";
import { ResultItems, statusKey } from "../modules/ResultItems.tsx";
import { StubNote } from "../modules/StubNote.tsx";
import { getModules } from "../modules/linked.ts";
import { setPlacesSearchRegion } from "../places/searchRegion.ts";
import { DEFAULT_SEARCH_REGION, PlaceResults, RegionPicker } from "../places/PlaceSearchParts.tsx";
import { rememberPlacesList, takePlacesList } from "../places/listMemory.ts";
import { handedSearch } from "../places/handedSearch.ts";
import { say } from "../places/copy.ts";
import { useLaneStrings } from "../modules/strings.ts";
import { useProfileState } from "../profile/ProfileProvider.tsx";
import { useDocumentTitle } from "../shell/useDocumentTitle.ts";
import { useOnline } from "../shell/useOnline.ts";
import { getPack } from "../storage/repository.ts";
import { JourneyForm, JourneyPlanDetails, type TripRequest } from "./JourneyForm.tsx";
import { DataCredits } from "../states/DataCredits.tsx";
import { PackCompare } from "../states/PackCompare.tsx";
import { PackFreshness } from "../states/PackFreshness.tsx";
import { PackReport } from "../states/PackReport.tsx";
import { StateNotice } from "../states/StateNotice.tsx";
import { creditRecordsFromPack } from "../states/dataCredits.ts";
import { escalateView } from "../states/retryPolicy.ts";
import { moduleStateFor, moduleStateView, type ModuleAvailability } from "../states/moduleStates.ts";
import { useFailureStreak } from "../states/useFailureStreak.ts";
import { ElevatorNotices } from "../states/ElevatorNotices.tsx";

// The place-list tools are most of this page's code. They load when Places is opened and are not part of the first install.
const PackPlaces = lazy(() => import("../states/PackPlaces.tsx").then((module) => ({ default: module.PackPlaces })));

const COPY: Record<ModuleId, { title: string; body: string }> = {
  places: { title: "modules.placesTitle", body: "modules.placesBody" },
  journey: { title: "modules.journeyTitle", body: "modules.journeyBody" },
  finders: { title: "modules.findersTitle", body: "modules.findersBody" },
  navigator: { title: "modules.navigatorTitle", body: "modules.navigatorBody" },
  games: { title: "modules.gamesTitle", body: "modules.gamesBody" },
  help: { title: "modules.helpTitle", body: "help.privacyBody" },
};

/**
 * Empty journey results that are not "no route": the adapter's own sentence
 * (lane-adapters.ts) says why nothing was planned, so the Day 22 no-route
 * notice is not added on top of it.
 */
const JOURNEY_NOT_PLANNED = new Set(["journey.awaiting", "journey.needBoth", "journey.notFound", "journey.ambiguous", "journey.noCoordinates", "journey.outsideRegion", "journey.noPath", "journey.noArea", "journey.missingTimetable"]);
const JOURNEY_NEXT = new Set(["journey.outsideRegion", "journey.noPath", "journey.noArea", "journey.missingTimetable", "journey.noRoute", "journey.tooFar"]);

/** The pack the Offline pack page downloads. */
const OFFLINE_PACK_ID = "toronto";

const KIND_KEY: Record<FinderKind, string> = {
  washroom: "modules.kindWashroom",
  parking: "modules.kindParking",
  charging: "modules.kindCharging",
  repair: "modules.kindRepair",
  "adult-change": "modules.kindChange",
  rest: "modules.kindRest",
};


export function ModulePage({ id }: { id: Exclude<ModuleId, "help"> }) {
  const { t, i18n } = useLaneStrings();
  const { profile } = useProfileState();
  const online = useOnline();
  const rememberedRef = useRef<ReturnType<typeof takePlacesList> | undefined>(undefined);
  if (rememberedRef.current === undefined) rememberedRef.current = id === "places" ? takePlacesList() : null;
  const remembered = rememberedRef.current;
  // The home page search hands its text over with the navigation. A list the person came back to wins over it.
  const arrival = useLocation();
  const handed = id === "places" && !remembered ? handedSearch(arrival.state) : "";
  const [text, setText] = useState(remembered?.text ?? handed);
  const [kind, setKind] = useState<FinderKind>("washroom");
  const [region, setRegion] = useState(remembered?.region ?? DEFAULT_SEARCH_REGION);
  const [submitted, setSubmitted] = useState({ text: remembered?.text ?? handed, origin: "", destination: "", originId: null as string | null, destinationId: null as string | null, kind: "washroom" as FinderKind });
  const [result, setResult] = useState<ModuleResult<unknown> | null>(null);
  const [pending, setPending] = useState(true);
  // Day 22 states: whether the person has asked for something, and a retry counter.
  const [asked, setAsked] = useState(Boolean(remembered?.asked) || handed !== "");
  const [attempt, setAttempt] = useState(0);
  const tripForm = useRef<HTMLFormElement>(null);
  // Offline, the "no offline pack" state is shown only when this device really has none.
  const [packStored, setPackStored] = useState<boolean | null>(null);
  useEffect(() => {
    if (online) return;
    let active = true;
    void getPack(OFFLINE_PACK_ID).then((pack) => { if (active) setPackStored(pack !== null); });
    return () => { active = false; };
  }, [online]);
  // Places in the pack stored on this device. A missing, unreadable or unsupported pack shows nothing here.
  const [packPlaces, setPackPlaces] = useState<unknown>(null);
  const [packElevators, setPackElevators] = useState<unknown>(null);
  useEffect(() => {
    if (id !== "places") return;
    let active = true;
    getPack(OFFLINE_PACK_ID).then(
      (pack) => {
        if (!active) return;
        setPackPlaces(pack?.content?.places ?? null);
        setPackElevators(pack?.content?.elevator_status ?? null);
      },
      () => {
        if (!active) return;
        setPackPlaces(null);
        setPackElevators(null);
      },
    );
    return () => { active = false; };
  }, [id]);
  const packCredits = useMemo(() => creditRecordsFromPack(packPlaces), [packPlaces]);
  const copy = COPY[id];
  useDocumentTitle(t(copy.title));

  useEffect(() => {
    if (!remembered || id !== "places") return;
    window.scrollTo(0, remembered.scroll);
  }, [remembered, id]);
  useEffect(() => {
    if (id === "places" || id === "finders") setPlacesSearchRegion(region);
    const controller = new AbortController();
    const modules = getModules();
    const ctx = {
      locale: i18n.language.startsWith("fr") ? "fr" as const : "en" as const,
      offline: !online,
      profile,
      nowIso: new Date().toISOString(),
      query: submitted.text,
      signal: controller.signal,
    };
    const pendingPromise =
      id === "places"
        ? modules.places.search({ text: submitted.text }, ctx)
        : id === "journey"
          ? modules.journey.plan(
              {
                originLabel: submitted.origin || null,
                destinationLabel: submitted.destination || null,
                originId: submitted.originId,
                destinationId: submitted.destinationId,
                routingPreference: profile?.routing_preference ?? null,
                offline: !online,
              },
              ctx,
            )
          : id === "finders"
            ? modules.finders.search({ kind: submitted.kind, text: submitted.text }, ctx)
            : id === "navigator"
              ? modules.navigator.list(ctx)
              : modules.games.list(ctx);
    let active = true;
    setPending(true);
    void pendingPromise.then(
      (value) => { if (active && !controller.signal.aborted) { setResult(value as ModuleResult<unknown>); setPending(false); } },
      // A module that fails to load is an error state with a retry, not a silent blank or "0 results".
      () => { if (active && !controller.signal.aborted) { setResult({ moduleId: id, availability: "error", items: [], messageKey: "modules.error", asOf: null, liveStatus: "unavailable" }); setPending(false); } },
    );
    return () => { active = false; controller.abort(); };
  }, [id, i18n.language, online, profile, submitted, attempt, region]);

  const canSearch = result?.availability === "ready";
  const hasSearch = id === "places" || id === "finders" || id === "journey";
  const locale = i18n.language.startsWith("fr") ? "fr" as const : "en" as const;
  // A trip that was not planned (no start, no end, not found) is not "no route": only a planned trip with no items is.
  const tripAsked = asked && !(id === "journey" && result !== null && JOURNEY_NOT_PLANNED.has(result.messageKey));
  const choice = moduleStateFor({
    module: id,
    availability: pending || !result ? "loading" : (result.availability as ModuleAvailability),
    itemCount: result?.items.length ?? 0,
    asked: tripAsked,
    online,
    packStored,
  });
  const failures = useFailureStreak(result, result?.availability === "error");
  // The /journey place pickers use the same place search as /places.
  const placeSearch = (query: string) => getModules().places.search({ text: query }, {
    locale,
    offline: !online,
    profile,
    nowIso: new Date().toISOString(),
    query,
  });
  const clearSearch = () => {
    setText("");
    setAsked(false);
    setSubmitted((current) => ({ ...current, text: "" }));
  };

  return (
    <div className="stack">
      <h1>{t(copy.title)}</h1>
      <p className="lead">{t(copy.body)}</p>
      {id === "places" || id === "journey" ? <p className="fine-print">{t("modules.noMap")}</p> : null}
      {result?.availability === "stub" ? <StubNote id={id} search={hasSearch} /> : (
        <p className="fine-print">{result ? t(statusKey(result)) : t("home.checking")}</p>
      )}
      {id === "places" || id === "finders" ? (
        <form
          className="stack search-panel"
          aria-describedby={result?.availability === "stub" ? `${id}-search-unavailable` : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSearch) return;
            setPending(true);
            setAsked(true);
            setSubmitted((current) => ({ ...current, text, kind }));
          }}
        >
          {id === "finders" ? (
            <ChoiceGroup
              label={t("modules.finderKind")}
              value={kind}
              isDisabled={!canSearch}
              onChange={(value) => {
                if ((FINDER_KINDS as readonly string[]).includes(value)) setKind(value as FinderKind);
              }}
              options={FINDER_KINDS.map((value) => ({ value, label: t(KIND_KEY[value]) }))}
            />
          ) : null}
          {id === "places" || id === "finders" ? <RegionPicker value={region} onChange={setRegion} locale={i18n.language.startsWith("fr") ? "fr" : "en"} isDisabled={!canSearch} purpose={id} /> : null}
          {id === "places" ? (
            <TextInput label={say(i18n.language.startsWith("fr") ? "fr" : "en", "searchLabel")} description={say(i18n.language.startsWith("fr") ? "fr" : "en", "searchHelp")} value={text} onChange={setText} isDisabled={!canSearch} />
          ) : (
            <TextInput label={t("modules.searchLabel")} value={text} onChange={setText} isDisabled={!canSearch} />
          )}
          <div className="button-row">
            <Button type="submit" isDisabled={!canSearch}>{t("modules.searchAction")}</Button>
          </div>
        </form>
      ) : null}
      {id === "journey" ? (
        <JourneyForm
          canPlan={canSearch}
          formRef={tripForm}
          describedBy={result?.availability === "stub" ? `${id}-search-unavailable` : undefined}
          search={placeSearch}
          onPlan={(trip: TripRequest) => {
            setPending(true);
            setAsked(true);
            setSubmitted((current) => ({ ...current, ...trip }));
          }}
        />
      ) : null}
      {pending || !result ? <p className="result-count" role="status">{t("home.checking")}</p>
        : result.availability === "error" ? null
          : <p className="result-count" role="status">{t("modules.resultCount", { count: result.items.length })}</p>}
      {result?.messageKey === "places.partial" ? <p role="status">{t("modules.partial")}</p> : null}
      {choice ? (
        <StateNotice
          lang={locale}
          view={escalateView(moduleStateView(choice, locale), { failures, online, packStored }, locale)}
          onAction={{
            retry: () => setAttempt((count) => count + 1),
            "clear-search": clearSearch,
            "change-trip": () => tripForm.current?.querySelector("input")?.focus(),
          }}
        />
      ) : null}
      {result && id !== "places" ? <ResultItems id={id} items={result.items} /> : null}
      {result && id === "places" && result.availability !== "error" ? <PlaceResults items={result.items} locale={locale} onOpen={() => rememberPlacesList({ text, region, asked: true, scroll: window.scrollY })} /> : null}
      {id === "journey" && result?.availability === "ready" && result.items.length === 0 && JOURNEY_NEXT.has(result.messageKey) ? (
        <section className="stack" aria-labelledby="journey-next">
          <h2 id="journey-next">{t("journey.nextTitle")}</h2>
          <ul>
            <li><Link to="/offline" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{t("journey.nextOffline")}</Link></li>
            <li><Link to="/places" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{t("journey.nextPlaces")}</Link></li>
          </ul>
        </section>
      ) : null}
      {id === "journey" && result?.availability === "ready" ? <JourneyPlanDetails items={result.items as JourneyPlan[]} /> : null}
      {id === "places" && packPlaces !== null ? <Suspense fallback={null}><PackPlaces places={packPlaces} locale={locale} /></Suspense> : null}
      {id === "places" && packPlaces !== null ? <PackFreshness places={packPlaces} locale={locale} /> : null}
      {id === "places" && packPlaces !== null ? <PackReport places={packPlaces} locale={locale} /> : null}
      {id === "places" && packPlaces !== null ? <PackCompare places={packPlaces} locale={locale} today={new Date().toISOString().slice(0, 10)} /> : null}
      {id === "places" && packElevators !== null ? <ElevatorNotices notices={packElevators} locale={locale} /> : null}
      {id === "places" && packCredits.length > 0 ? <DataCredits records={packCredits} locale={locale} showOsmCredit={false} /> : null}
      <p>{t("data.liveBody")}</p>
    </div>
  );
}
