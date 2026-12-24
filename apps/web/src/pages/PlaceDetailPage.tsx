import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { tierMessageKey, type ModuleResult, type PackPlace } from "@access/shared";
import { torontoContent } from "../packs/bundledToronto.ts";
import { getModules } from "../modules/linked.ts";
import { useLaneStrings } from "../modules/strings.ts";
import type { PlaceDetail } from "../modules/types.ts";
import { SectionLoading } from "../modules/Section.tsx";
import { useProfileState } from "../profile/ProfileProvider.tsx";
import { useDocumentTitle } from "../shell/useDocumentTitle.ts";
import { useOnline } from "../shell/useOnline.ts";
import { StateNotice } from "../states/StateNotice.tsx";
import { initialConnectivity, offlineBanner } from "../states/offline.ts";
import { placeRouteView } from "../states/placeRoute.ts";
import { localizeRenderedPlace } from "../places/fieldLabels.ts";
import { PlaceSummary } from "../places/PlaceSummary.tsx";
import { PlaceOutside } from "../around/PlaceOutside.tsx";
import { ProfileFitNote } from "../places/ProfileFitNote.tsx";
import { toPlaceEquipmentProfile } from "../places/equipmentProfile.ts";
import { closureNotice, stripMarkup } from "../places/plainText.ts";
import { savePlace } from "../places/savedPlaces.ts";

const PackPlaceView = lazy(() => import("@access-tools/place").then((module) => ({ default: module.PackPlaceView })));

function ClosureNotice({ record, locale }: { record: { fields: Record<string, { value?: unknown } | undefined> }; locale: "en" | "fr" }) {
  const status = record.fields.status?.value;
  const description = typeof record.fields.description?.value === "string" ? record.fields.description.value : "";
  const kind = status === "closed" || status === "construction" ? status : closureNotice(description);
  if (!kind) return null;
  const label = kind === "construction" ? (locale === "fr" ? "En travaux" : "Under construction") : (locale === "fr" ? "Fermé" : "Closed");
  const text = stripMarkup(description);
  return <p role="status">{text ? `${label}. ${text}` : `${label}.`}</p>;
}

function SavePlaceButton({ id, name, locale }: { id: string; name: string; locale: "en" | "fr" }) {
  const [phase, setPhase] = useState<"idle" | "saved" | "failed">("idle");
  const label = phase === "saved"
    ? (locale === "fr" ? "Enregistré sur cet appareil" : "Saved on this device")
    : phase === "failed"
      ? (locale === "fr" ? "L’enregistrement a échoué. Réessayer." : "Saving failed. Try again.")
      : (locale === "fr" ? "Enregistrer ce lieu sur cet appareil" : "Save this place on this device");
  return (
    <p>
      <button
        type="button"
        style={{ minHeight: 44 }}
        onClick={() => {
          void savePlace({ id, name, savedAt: new Date().toISOString() }).then(
            () => setPhase("saved"),
            () => setPhase("failed"),
          );
        }}
      >
        {label}
      </button>
    </p>
  );
}

export function PlaceDetailPage() {
  const { id = "" } = useParams();
  // The place view writes in-app links from the site root ("/contribute?..."). Under a base path (GitHub Pages)
  // those would leave the App, so they are given the base and opened inside the App.
  const viewRef = useRef<HTMLDivElement>(null);
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const { t, i18n } = useLaneStrings();
  const { profile } = useProfileState();
  const online = useOnline();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<{ id: string; result: ModuleResult<PlaceDetail>; bundled: PackPlace | null } | null>(null);
  const locale = i18n.language.startsWith("fr") ? ("fr" as const) : ("en" as const);

  useEffect(() => {
    let current = true;
    const ctx = { locale, offline: !online, profile, nowIso: new Date().toISOString() };
    getModules()
      .places.get(id, ctx)
      .then(async (result) => {
        if (!current) return;
        const content = !result.items.length && result.availability !== "error" ? await torontoContent() : null;
        if (current) setLoaded({ id, result, bundled: content?.places.find((place) => place.id === id) ?? null });
      });
    return () => {
      current = false;
    };
  }, [id, locale, online, profile]);

  const result = loaded?.id === id ? loaded.result : null;
  const detail = result?.items[0] ?? null;
  const bundled = loaded?.id === id ? loaded.bundled : null;
  const field = (value: string) => value === "UNKNOWN" ? t("offline.unknown") : value;
  const heading = detail ? (detail.name === "UNKNOWN" ? t("placeDetail.nameUnknown") : detail.name) : (bundled?.name ?? t("placeDetail.title"));
  useDocumentTitle(heading);

  const today = new Date().toISOString().slice(0, 10);
  const connectivity = initialConnectivity(online);
  const routeCtx = { locale, connectivity, today } as const;
  // Error and not-found use the shared state views. When a detail is present,
  // PackPlaceView stays the body so recorded facts are not hidden behind an empty state.
  const routeView =
    result === null
      ? null
      : detail || bundled
        ? null
        : placeRouteView(result.availability === "error" ? { status: "error" } : { status: "not-found" }, routeCtx);
  // A record shown offline came from this device, so the general "nothing saved yet" banner would be wrong;
  // the saved-copy notice below says it instead.
  const banner = detail ? (online ? offlineBanner(connectivity, locale) : null) : routeView && routeView.kind !== "error" ? routeView.banner : null;
  const savedCopyNotice =
    detail && !online
      ? locale === "fr"
        ? "Vous êtes hors ligne. Ces renseignements proviennent d’une copie enregistrée sur cet appareil."
        : "You are offline. These details come from a copy saved on this device."
      : null;
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    localizeRenderedPlace(view, locale);
    if (base) {
      for (const anchor of view.querySelectorAll<HTMLAnchorElement>("a[href^='/']")) {
        const href = anchor.getAttribute("href") ?? "";
        if (!href.startsWith(`${base}/`)) anchor.setAttribute("href", `${base}${href}`);
      }
    }
    // Links fire click for the mouse and for Enter alike; keep in-app links inside the App's router.
    const openInApp = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      const href = anchor?.getAttribute("href") ?? "";
      if (!anchor || anchor.target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (!href.startsWith("/") || href.startsWith("//")) return;
      event.preventDefault();
      navigate(base && href.startsWith(`${base}/`) ? href.slice(base.length) : href);
    };
    view.addEventListener("click", openInApp);
    return () => view.removeEventListener("click", openInApp);
  });
  const odbl = detail?.sources.filter((source) => source.licence.toUpperCase().startsWith("ODBL")) ?? [];

  return (
    <div className="stack">
      <p>
        <Link to="/places">{t("placeDetail.back")}</Link>
      </p>
      <h1>{heading}</h1>
      {detail ? <ClosureNotice record={detail.record} locale={locale} /> : null}
      {detail ? <SavePlaceButton id={detail.id} name={heading} locale={locale} /> : null}
      {result === null ? <p role="status">{t("placeDetail.loading")}</p> : <p role="status">{t(bundled ? "placeDetail.found" : result.messageKey)}</p>}
      {banner ? (
        <p role="status">
          {banner.title} {banner.description}
        </p>
      ) : null}
      {savedCopyNotice ? <p role="status">{savedCopyNotice}</p> : null}
      {routeView && (routeView.kind === "error" || routeView.kind === "empty") ? (
        <StateNotice
          view={routeView.view}
          lang={locale}
          onAction={{
            retry: () => window.location.reload(),
            "go-back": () => navigate("/places"),
          }}
        />
      ) : null}
      {bundled ? (
        <div className="stack">
          <p>{t("offline.placeCategory", { value: field(bundled.category) })}</p>
          <p>{t("offline.placeWheelchair", { value: field(bundled.wheelchair) })}</p>
          <p>{t("offline.placeAddress", { value: field(bundled.address) })}</p>
          <p>{t("offline.placeSource", {
            name: bundled.provenance.source_name, licence: bundled.provenance.licence,
            date: bundled.provenance.retrieved_at, tier: String(bundled.provenance.tier),
          })} {t(tierMessageKey(bundled.provenance.tier))}</p>
          <p>{t("offline.osmCredit")}</p>
        </div>
      ) : null}
      {detail ? <PlaceOutside record={detail.record} locale={locale} /> : null}
      {detail ? <PlaceSummary record={detail.record} sources={detail.sources} locale={locale} /> : null}
      {detail ? <ProfileFitNote profile={profile} record={detail.record} locale={locale} /> : null}
      {detail ? (
        <div ref={viewRef}>
          <Suspense fallback={<SectionLoading />}>
            <PackPlaceView record={detail.record} sources={detail.sources} locale={locale} profile={toPlaceEquipmentProfile(profile)} />
          </Suspense>
        </div>
      ) : null}
      {detail ? (
        <p>
          <Link
            to={`/more/route-reports?place=${encodeURIComponent(detail.id)}`}
            style={{ display: "inline-flex", minHeight: 44, alignItems: "center" }}
          >
            {t("placeDetail.reportRoute")}
          </Link>
        </p>
      ) : null}
      {odbl.length > 0 ? (
        <section aria-labelledby="place-attribution">
          <h2 id="place-attribution">{t("placeDetail.attribution")}</h2>
          <ul>
            {odbl.map((source) => (
              <li key={source.sourceId}>{source.attribution}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <p>{t("data.liveBody")}</p>
    </div>
  );
}
