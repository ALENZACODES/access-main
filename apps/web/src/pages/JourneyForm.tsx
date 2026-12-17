import { useId, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { JourneyEndpoint, JourneyPlan, ModuleResult, PlaceHit } from "@access/shared";
import { Button } from "../design/Button.tsx";
import { TextInput } from "../design/fields.tsx";
import { useLaneStrings } from "../modules/strings.ts";
import { hitDetail } from "../places/PlaceSearchParts.tsx";
import { toPlaceEquipmentProfile } from "../places/equipmentProfile.ts";
import { useProfileState } from "../profile/ProfileProvider.tsx";

export interface ChosenPlace {
  id: string;
  name: string;
}

export interface TripRequest {
  origin: string;
  originId: string | null;
  destination: string;
  destinationId: string | null;
}

export type PlaceSearch = (text: string, signal?: AbortSignal) => Promise<ModuleResult<PlaceHit>>;

/**
 * One end of the trip: a text field, and under it the matches from the same
 * place search the /places page uses. Choosing a match keeps its record id;
 * editing the text again drops the choice.
 */
function PlaceField({
  label,
  value,
  chosen,
  disabled,
  search,
  onText,
  onChoose,
}: {
  label: string;
  value: string;
  chosen: ChosenPlace | null;
  disabled: boolean;
  search: PlaceSearch;
  onText: (value: string) => void;
  onChoose: (place: ChosenPlace) => void;
}) {
  const { t } = useLaneStrings();
  const { i18n } = useTranslation();
  const locale = i18n.language.startsWith("fr") ? "fr" as const : "en" as const;
  const [matches, setMatches] = useState<PlaceHit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const listLabel = useId();
  const searchGeneration = useRef(0);
  const searchAbort = useRef<AbortController | null>(null);
  const find = async () => {
    const text = value.trim();
    if (!text) return;
    searchAbort.current?.abort();
    const controller = new AbortController();
    searchAbort.current = controller;
    const generation = ++searchGeneration.current;
    setMatches(null);
    setFailed(false);
    try {
      const result = await search(text, controller.signal);
      if (controller.signal.aborted || generation !== searchGeneration.current) return;
      if (result.availability !== "ready") throw new Error("search unavailable");
      setFailed(false);
      setMatches(result.items);
    } catch {
      if (controller.signal.aborted || generation !== searchGeneration.current) return;
      setFailed(true);
      setMatches(null);
    }
  };
  return (
    <div ref={wrap} className="stack journey-place">
      <TextInput
        label={label}
        value={value}
        onChange={(next) => {
          setMatches(null);
          setFailed(false);
          onText(next);
        }}
        isDisabled={disabled}
        description={chosen ? t("journey.chosen", { name: chosen.name }) : undefined}
      />
      <div className="button-row">
        <Button variant="secondary" isDisabled={disabled || !value.trim()} onPress={() => void find()}>
          {t("journey.find", { field: label })}
        </Button>
      </div>
      <p role="status">{failed ? t("journey.searchFailed") : matches && matches.length === 0 ? t("journey.noMatches") : ""}</p>
      {matches && matches.length > 0 ? (
        <section className="stack" aria-labelledby={listLabel}>
          <h2 id={listLabel}>{t("journey.matchesFor", { field: label })}</h2>
          <ul className="pick-list">
            {matches.map((hit) => {
              const detail = hitDetail(hit as Parameters<typeof hitDetail>[0], locale);
              return (
              <li key={hit.id} className="pick-row">
                <span className="pick-name">
                  <span className="pick-title">{hit.name}</span>
                  {detail ? <span className="pick-detail" id={`${listLabel}-${hit.id}`}>{detail}</span> : null}
                </span>
                <Button
                  variant="secondary"
                  aria-label={t("journey.useName", { name: hit.name })}
                  aria-describedby={detail ? `${listLabel}-${hit.id}` : undefined}
                  onPress={() => {
                    onChoose({ id: hit.id, name: hit.name });
                    setMatches(null);
                    wrap.current?.querySelector("input")?.focus();
                  }}
                >
                  {t("journey.use")}
                </Button>
              </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** The journey form: two places, each typed or chosen from the place search, and a plan button. */
export function JourneyForm({
  canPlan,
  formRef,
  describedBy,
  search,
  onPlan,
}: {
  canPlan: boolean;
  formRef?: Ref<HTMLFormElement>;
  describedBy?: string;
  search: PlaceSearch;
  onPlan: (trip: TripRequest) => void;
}) {
  const { t } = useLaneStrings();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [originChoice, setOriginChoice] = useState<ChosenPlace | null>(null);
  const [destinationChoice, setDestinationChoice] = useState<ChosenPlace | null>(null);
  return (
    <form
      ref={formRef}
      className="stack search-panel"
      aria-describedby={describedBy}
      onSubmit={(event) => {
        event.preventDefault();
        if (!canPlan) return;
        onPlan({ origin, originId: originChoice?.id ?? null, destination, destinationId: destinationChoice?.id ?? null });
      }}
    >
      <PlaceField
        label={t("modules.origin")}
        value={origin}
        chosen={originChoice}
        disabled={!canPlan}
        search={search}
        onText={(next) => { setOrigin(next); setOriginChoice(null); }}
        onChoose={(place) => { setOrigin(place.name); setOriginChoice(place); }}
      />
      <PlaceField
        label={t("modules.destination")}
        value={destination}
        chosen={destinationChoice}
        disabled={!canPlan}
        search={search}
        onText={(next) => { setDestination(next); setDestinationChoice(null); }}
        onChoose={(place) => { setDestination(place.name); setDestinationChoice(place); }}
      />
      <div className="button-row">
        <Button type="submit" isDisabled={!canPlan}>{t("modules.plan")}</Button>
      </div>
    </form>
  );
}

/**
 * The last step of a door-to-door trip: getting in. The route ends at the
 * destination's recorded position and checks no entrance, so this step sends
 * the person to the destination's place page, which compares the record's
 * door width with their saved chair width when both are known.
 */
function WayIn({ destination, headingId }: { destination: JourneyEndpoint; headingId: string }) {
  const { t } = useLaneStrings();
  const { profile } = useProfileState();
  const hasWidth = toPlaceEquipmentProfile(profile)?.widthMm != null;
  return (
    <section className="stack" aria-labelledby={headingId} data-testid="journey-way-in">
      <h2 id={headingId}>{t("journey.wayInTitle", { name: destination.name })}</h2>
      <p>{t("journey.wayIn")}</p>
      {hasWidth ? null : <p>{t("journey.wayInNoProfile")}</p>}
      <div>
        <Link to={`/places/${encodeURIComponent(destination.id)}`}>{t("journey.wayInLink", { name: destination.name })}</Link>
      </div>
    </section>
  );
}

/** What the planner returned with each plan: where each position came from, the way in at the destination, and the planner's own notes. */
export function JourneyPlanDetails({ items }: { items: readonly JourneyPlan[] }) {
  const { t } = useLaneStrings();
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <div className="stack">
      {items.map((item) => (
        <div key={item.id} className="stack" data-testid="journey-plan">
          {item.endpoints && item.endpoints.length > 0 ? (
            <ul>
              {item.endpoints.map((end) => (
                <li key={end.role}>
                  {t("journey.endpoint", {
                    role: t(end.role === "origin" ? "modules.origin" : "modules.destination"),
                    name: end.name,
                    source: end.position.source_name,
                    licence: end.position.licence,
                    date: end.position.retrieved_at.slice(0, 10),
                    tier: end.position.tier,
                  })}
                </li>
              ))}
            </ul>
          ) : null}
          {item.endpoints?.filter((end) => end.role === "destination").map((end) => (
            <WayIn key={end.id} destination={end} headingId={`${headingId}-${item.id}-way-in`} />
          ))}
          {item.notices && item.notices.length > 0 ? (
            <section className="stack" aria-labelledby={`${headingId}-${item.id}`}>
              <h2 id={`${headingId}-${item.id}`}>{t("journey.notices")}</h2>
              <ul>
                {item.notices.map((notice) => <li key={notice}>{notice}</li>)}
              </ul>
            </section>
          ) : null}
        </div>
      ))}
    </div>
  );
}
