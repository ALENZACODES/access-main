import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { combinedStatus, entranceVerdict, recordedStatus } from "./accessStatus.ts";
import { closureNotice, stripMarkup } from "../places/plainText.ts";
import { rememberMapView, takeMapView } from "../places/listMemory.ts";
import { panMapTo, silenceMapMotion, zoomMapBy } from "./camera.ts";
import { FeatureList } from "./FeatureList.tsx";
import { useDocumentTitle } from "../shell/useDocumentTitle.ts";
import { useOnline } from "../shell/useOnline.ts";
import { StateNotice, getRouteEmpty, getRouteError } from "../states/index.ts";
import { provenanceFromFeature, type SourceCatalogueEntry } from "./provenance.ts";
import { TileBandNotice, type TileFailure } from "./TileBandNotice.tsx";
import { filesForView, readTileList, TileFileUnavailable, VerifiedPMTilesSource, warmRegionTiles, type BBox, type TileFamily, type TileFile } from "./tileCache.ts";
import { getPackSource } from "../modules/linked.ts";
import "./map.css";
import "maplibre-gl/dist/maplibre-gl.css";

type Category = "washroom" | "venue" | "transit";
type Need = "entrance" | "toilet" | "changing" | "adultChanging" | "boarding";
type Status = "yes" | "no" | "unknown" | "conflict";
type Fact = { value: unknown; source_id?: string; licence?: string; retrieved_at?: string; tier?: string };
type Place = {
  id: string;
  name: string;
  category: Category;
  lat: number;
  lon: number;
  facts: Record<string, Fact>;
  source?: string;
  licence?: string;
  retrieved?: string;
  tier?: string;
  osmCredit?: boolean;
};
const categories: Category[] = ["washroom", "venue", "transit"];
const needs: Need[] = ["entrance", "toilet", "changing", "adultChanging", "boarding"];
const fields: Record<Need, string[]> = {
  // Same aliases as the place page. step_free=no is never hidden behind wheelchair=yes.
  entrance: ["entrance:step_free", "step_free", "step_free_entrance", "wheelchair:entrance", "entrance_wheelchair", "wheelchair"],
  toilet: ["accessible_washroom", "toilets_wheelchair", "wheelchair_toilet", "toilets:wheelchair", "wheelchair:toilet"],
  changing: ["changing_table", "changing_table_available"],
  adultChanging: ["adult_changing_table", "adult_change_table"],
  boarding: ["wheelchair_boarding", "wheelchair_boarding_available"],
};
const PAINT: Record<Status, string> = { yes: "#146b44", no: "#a42b31", unknown: "#394c77", conflict: "#8a5a00" };

function factFrom(value: unknown): Fact {
  if (value && typeof value === "object" && "value" in value) return value as Fact;
  return { value };
}

function needValues(place: Place, need: Need): unknown[] {
  return fields[need].flatMap((name) => (place.facts[name] !== undefined ? [place.facts[name]?.value] : []));
}

function needFact(place: Place, need: Need): Fact | undefined {
  const names = fields[need];
  const knownNo = names.find((name) => place.facts[name] !== undefined && recordedStatus(place.facts[name]?.value) === "no");
  const knownYes = names.find((name) => place.facts[name] !== undefined && recordedStatus(place.facts[name]?.value) === "yes");
  const chosen = knownNo ?? knownYes ?? names.find((name) => place.facts[name] !== undefined);
  return chosen ? place.facts[chosen] : undefined;
}

function needStatus(place: Place, need: Need): Status {
  return combinedStatus(needValues(place, need));
}

function displayStatus(place: Place): Status {
  const precomputed = place.facts.entrance_status?.value ?? place.facts.entrance_status;
  return entranceVerdict(place.facts, precomputed);
}

function placeClosure(place: Place): "closed" | "construction" | null {
  const direct = String(place.facts.closure?.value ?? place.facts.status?.value ?? "").toLowerCase();
  if (direct === "closed" || direct === "construction") return direct;
  const description = place.facts.description?.value;
  return typeof description === "string" ? closureNotice(description) : null;
}

function shownTier(value: unknown): string {
  if (value === 0 || value === "0") return "0";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim() && value.trim().toUpperCase() !== "UNKNOWN") return value.trim();
  return "";
}

function fromProperties(
  props: Record<string, unknown>,
  lon: number,
  lat: number,
  file: { licence: string; family: TileFamily } | null,
  catalogue: readonly SourceCatalogueEntry[],
): Place | null {
  const id = String(props.id ?? props.place_id ?? "");
  if (!id) return null;
  const rawTranche = String(props.tranche ?? props.category ?? props.kind ?? "venue").toLowerCase();
  const category: Category = rawTranche.includes("washroom") || rawTranche.includes("toilet") ? "washroom"
    : rawTranche.includes("transit") || rawTranche.includes("stop") ? "transit" : "venue";
  let parsed: Record<string, unknown> = {};
  try {
    if (typeof props.fields === "string") parsed = JSON.parse(props.fields) as Record<string, unknown>;
    else if (props.fields && typeof props.fields === "object") parsed = props.fields as Record<string, unknown>;
  } catch { /* Use individual vector tile properties instead. */ }
  const facts: Record<string, Fact> = {};
  for (const [key, value] of Object.entries({ ...props, ...parsed })) {
    if (["id", "place_id", "name", "tranche", "category", "kind", "fields", "lat", "lon"].includes(key)) continue;
    const fact = factFrom(value);
    if ((key === "description" || key === "name") && typeof fact.value === "string") fact.value = stripMarkup(fact.value);
    facts[key] = fact;
  }
  const provenance = provenanceFromFeature(props, file, catalogue);
  return {
    id, name: String(props.name && props.name !== "UNKNOWN" ? props.name : id), category, lon, lat, facts,
    source: provenance.source, licence: provenance.licence,
    retrieved: provenance.retrieved, tier: provenance.tier, osmCredit: provenance.osmCredit,
  };
}

type MapInstance = import("maplibre-gl").Map;
type MapModule = typeof import("maplibre-gl");

function tileLayerName(name: string): Category | null {
  const lower = name.toLowerCase();
  if (lower.includes("washroom") || lower.includes("toilet")) return "washroom";
  if (lower.includes("transit") || lower.includes("stop")) return "transit";
  if (lower.includes("venue") || lower.includes("place")) return "venue";
  return null;
}

export function MapPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage?.startsWith("fr") ? "fr" : "en";
  useDocumentTitle(t("map.title"));
  const canvas = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const layerIds = useRef<string[]>([]);
  const layerCategories = useRef(new Map<string, Category>());
  const layerFiles = useRef(new Map<string, { licence: string; family: TileFamily }>());
  const catalogueRef = useRef<SourceCatalogueEntry[]>([]);
  const enabledRef = useRef<Category[]>(categories);
  const [tileFailures, setTileFailures] = useState<TileFailure[]>([]);
  const [tileListUnavailable, setTileListUnavailable] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState<Category[]>(categories);
  const mapMemory = useRef(takeMapView());
  const [selectedNeeds, setSelectedNeeds] = useState<Need[]>(() => (mapMemory.current?.needs ?? []).filter((item): item is Need => (needs as readonly string[]).includes(item)));
  const [includeUnrecorded, setIncludeUnrecorded] = useState(Boolean(mapMemory.current?.includeUnrecorded));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const online = useOnline();
  const [libraryError, setLibraryError] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const listId = "map-place-list";
  const mapControlsOff = libraryError || !mapReady;

  const visible = useMemo(() => places.filter((place) => enabled.includes(place.category) &&
    selectedNeeds.every((need) => {
      const verdict = need === "entrance" ? displayStatus(place) : needStatus(place, need);
      if (verdict === "yes") return true;
      return verdict === "unknown" && includeUnrecorded;
    })), [places, enabled, selectedNeeds, includeUnrecorded]);
  const selected = visible.find((place) => place.id === selectedId) ?? null;

  const refresh = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const bounds = map.getBounds();
    const unique = new Map<string, Place>();
    for (const feature of map.queryRenderedFeatures(undefined, { layers: layerIds.current })) {
      if (feature.geometry.type !== "Point") continue;
      const lon = feature.geometry.coordinates[0];
      const lat = feature.geometry.coordinates[1];
      if (typeof lon !== "number" || typeof lat !== "number" || !bounds.contains([lon, lat])) continue;
      const place = fromProperties(
        feature.properties as Record<string, unknown>,
        lon,
        lat,
        layerFiles.current.get(feature.layer.id) ?? null,
        catalogueRef.current,
      );
      if (place) unique.set(place.id, place);
    }
    setPlaces(Array.from(unique.values()).sort((a, b) => a.name.localeCompare(b.name, locale)));
    setLoading(false);
  }, [locale]);

  useEffect(() => {
    if (!canvas.current) return;
    let disposed = false;
    let map: MapInstance | undefined;
    let protocol: import("pmtiles").Protocol | undefined;
    let maplibre: MapModule | undefined;
    const init = async () => {
      try {
        const [lib, tiles] = await Promise.all([import("maplibre-gl"), import("pmtiles")]);
        if (disposed || !canvas.current) return;
        maplibre = lib;
        protocol = new tiles.Protocol();
        lib.addProtocol("pmtiles", protocol.tile);
        // The tile files come from the pack manifest's tile list; none is at a fixed path.
        // Without a readable tile list there is no map data, so no map is drawn and its controls stay off.
        let files: TileFile[];
        try {
          files = (await readTileList()).files;
        } catch {
          if (!disposed) { setTileListUnavailable(true); setLoading(false); }
          return;
        }
        if (disposed || !canvas.current) return;
        map = new lib.Map({
          container: canvas.current,
          attributionControl: false,
          interactive: true,
          keyboard: false,
          style: {
            version: 8,
            sources: {},
            layers: [{ id: "plain-background", type: "background", paint: { "background-color": "#eeeae1" } }],
          },
          center: [-79.38, 43.65], zoom: 11, fadeDuration: 0,
        });
        const activeMap = map;
        mapRef.current = activeMap;
        setMapReady(true);
        silenceMapMotion(activeMap);
        activeMap.getCanvas().tabIndex = -1;
        activeMap.getCanvas().setAttribute("aria-hidden", "true");
        // Each file is added once, when it first covers the view, and only after it passed its check.
        const started = new Set<string>();
        const addFile = async (file: TileFile, index: number) => {
          const archive = new tiles.PMTiles(new VerifiedPMTilesSource(file));
          try {
            const metadata = await archive.getMetadata() as { vector_layers?: Array<{ id: string }> };
            if (disposed) return;
            protocol?.add(archive);
            const sourceId = `tiles-${index}`;
            activeMap.addSource(sourceId, { type: "vector", url: `pmtiles://${file.url}` });
            for (const { id: sourceLayer } of metadata.vector_layers ?? []) {
              // A layer named for one kind holds only that kind. A shared layer (the pack's "access")
              // holds every kind, and each point says its own kind in its "tranche" property.
              const named = tileLayerName(sourceLayer);
              for (const category of named ? [named] : categories) {
                const id = named ? `${sourceId}-${sourceLayer}` : `${sourceId}-${sourceLayer}-${category}`;
                activeMap.addLayer({
                  id, type: "circle", source: sourceId, "source-layer": sourceLayer,
                  ...(named ? {} : { filter: ["all", ["==", ["geometry-type"], "Point"], ["==", ["get", "tranche"], category]] as import("maplibre-gl").FilterSpecification }),
                  layout: { visibility: enabledRef.current.includes(category) ? "visible" : "none" },
                  paint: {
                    "circle-color": ["match", ["downcase", ["to-string", ["coalesce", ["get", "entrance_status"], "unknown"]]],
                      "yes", PAINT.yes, "no", PAINT.no, "conflict", PAINT.conflict, PAINT.unknown],
                    "circle-radius": 8, "circle-stroke-color": "#ffffff", "circle-stroke-width": 2,
                  },
                });
                layerIds.current.push(id);
                layerCategories.current.set(id, category);
                layerFiles.current.set(id, { licence: file.licence, family: file.family });
              }
            }
          } catch (cause) {
            if (disposed) return;
            const reason = cause instanceof TileFileUnavailable ? cause.reason : "integrity";
            setTileFailures((current) => current.some((item) => item.file.key === file.key) ? current : [...current, { file, reason }]);
          }
        };
        const coverView = async () => {
          if (disposed) return;
          const bounds = activeMap.getBounds();
          const view: BBox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
          const wanted = filesForView(files, view).filter((file) => !started.has(file.key));
          for (const file of wanted) started.add(file.key);
          await Promise.all(wanted.map((file) => addFile(file, files.indexOf(file))));
          refresh();
          if (!disposed && files.length > 0 && layerIds.current.length === 0) setLoading(false);
        };
        activeMap.on("load", () => { void coverView(); });
        activeMap.on("moveend", () => { void coverView(); });
        activeMap.on("idle", refresh);
        activeMap.on("click", (event) => {
          const features = activeMap.queryRenderedFeatures(event.point, { layers: layerIds.current });
          const feature = features.find((item) => item.geometry.type === "Point");
          if (feature) {
            const id = String(feature.properties?.id ?? feature.properties?.place_id ?? "");
            if (id) setSelectedId(id);
          }
        });
        activeMap.on("error", () => setError(true));
        // Downloaded regions from I3 may dispatch this event after a completed download.
        const onRegion = (event: Event) => {
          const detail = (event as CustomEvent<{ bbox?: BBox }>).detail;
          if (detail?.bbox) void warmRegionTiles(files, detail.bbox);
        };
        window.addEventListener("access:region-downloaded", onRegion);
        cleanupRegion = () => window.removeEventListener("access:region-downloaded", onRegion);
      } catch {
        if (!disposed) { setLoading(false); setLibraryError(true); setMapReady(false); }
      }
    };
    let cleanupRegion = () => {};
    const categoriesForLayers = layerCategories.current;
    const filesForLayers = layerFiles.current;
    void getPackSource().manifest().then(
      (manifest) => {
        const sources = (manifest as { sources?: SourceCatalogueEntry[] }).sources ?? [];
        catalogueRef.current = sources.map((entry) => ({
          sourceId: entry.sourceId,
          name: entry.name,
          licence: entry.licence,
          retrieved: entry.retrieved,
        }));
      },
      () => { catalogueRef.current = []; },
    );
    void init();
    return () => {
      disposed = true;
      cleanupRegion();
      map?.remove();
      if (maplibre && protocol) maplibre.removeProtocol("pmtiles");
      mapRef.current = null;
      layerIds.current = [];
      categoriesForLayers.clear();
      filesForLayers.clear();
      setMapReady(false);
    };
  }, [refresh]);

  // Map instance is assigned only after construction, not after the first render.
  useEffect(() => {
    enabledRef.current = enabled;
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    for (const id of layerIds.current) {
      const category = layerCategories.current.get(id) ?? null;
      map.setLayoutProperty(id, "visibility", category && enabled.includes(category) ? "visible" : "none");
    }
    refresh();
  }, [enabled, refresh]);

  // The text list does not wait on the map canvas. If the picture cannot start, the same index still fills the list.
  useEffect(() => {
    if (!libraryError && !tileListUnavailable) return;
    let active = true;
    const source = getPackSource();
    const load = source.listIndexed ? source.listIndexed("toronto") : Promise.resolve([]);
    void load.then(
      (hits) => {
        if (!active) return;
        setPlaces(hits.filter((hit) => hit.tranche !== "path").map((hit) => ({
          id: hit.id,
          name: hit.name && hit.name !== "UNKNOWN" ? hit.name : hit.id,
          category: hit.tranche === "washroom" ? "washroom" as const : hit.tranche === "transit" ? "transit" as const : "venue" as const,
          lat: hit.lat,
          lon: hit.lon,
          facts: {},
        })));
        setLoading(false);
      },
      () => { if (active) { setError(true); setLoading(false); } },
    );
    return () => { active = false; };
  }, [libraryError, tileListUnavailable]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    const place = places.find((candidate) => candidate.id === id);
    if (place && mapRef.current) panMapTo(mapRef.current, [place.lon, place.lat]);
  }, [places]);

  const listFeatures = useMemo(() => visible.map((place) => ({
    id: place.id, name: place.name, lat: place.lat, lon: place.lon,
    statusCode: displayStatus(place), status: t(`map.${displayStatus(place)}`),
    source: place.source || "UNKNOWN", licence: place.licence || "UNKNOWN",
    retrievedAt: place.retrieved || "UNKNOWN", retrievedOn: place.retrieved || "UNKNOWN",
    tier: shownTier(place.tier) || "UNKNOWN", osmCredit: Boolean(place.osmCredit),
    closure: placeClosure(place),
  })), [visible, t]);

  return (
    <div className="access-map-page">
      <h1>{t("map.title")}</h1>
      <p>{t("map.intro")}</p>
      <a href={`#${listId}`} className="map-skip">{t("map.skip")}</a>
      <fieldset className="map-filter-set">
        <legend>{t("map.categories")}</legend>
        {categories.map((category) => <label key={category} className="map-chip">
          <input type="checkbox" checked={enabled.includes(category)} onChange={() => setEnabled((old) => old.includes(category) ? old.filter((c) => c !== category) : [...old, category])} />
          {t(`map.${category}`)}
        </label>)}
      </fieldset>
      <fieldset className="map-filter-set">
        <legend>{t("map.needs")}</legend>
        {needs.map((need) => <label key={need} className="map-chip">
          <input type="checkbox" checked={selectedNeeds.includes(need)} onChange={() => setSelectedNeeds((old) => old.includes(need) ? old.filter((n) => n !== need) : [...old, need])} />
          {t(`map.${need}`)}
        </label>)}
        <label className="map-chip">
          <input type="checkbox" checked={includeUnrecorded} onChange={() => setIncludeUnrecorded((value) => !value)} />
          {t("map.includeUnrecorded")}
        </label>
      </fieldset>
      <div className="map-legend" role="group" aria-label={t("map.legend")}>
        {(["yes", "no", "conflict", "unknown"] as Status[]).map((state) => <span key={state} className={`map-legend-${state}`}><i aria-hidden="true" />{t(`map.${state}`)}</span>)}
      </div>
      <div className="map-toolbar" role="group" aria-label={t("map.viewControls")} aria-describedby={libraryError ? "map-library-error" : undefined}>
        <button type="button" disabled={mapControlsOff} onClick={() => mapRef.current && zoomMapBy(mapRef.current, 1)}>{t("map.zoomIn")}</button>
        <button type="button" disabled={mapControlsOff} onClick={() => mapRef.current && zoomMapBy(mapRef.current, -1)}>{t("map.zoomOut")}</button>
        <button type="button" disabled={mapControlsOff} onClick={refresh}>{t("map.refresh")}</button>
      </div>
      <div className="map-columns">
        <div ref={canvas} className="map-viewport" aria-hidden="true" data-testid="map-viewport" />
        <section className="map-results" aria-label={t("map.list")}>
          <p role="status">{loading ? t("map.loading") : `${visible.length} ${t("map.records")}`}</p>
          <TileBandNotice failures={tileFailures} listUnavailable={tileListUnavailable} />
          {libraryError && <p id="map-library-error" role="alert">{t("map.libraryUnavailable")} {t("map.controlsUnavailable")}</p>}
          {/* Offline, the map's data cannot load: say so with the offline state. Online, a load
              failure is not a pack download, so the map's own message is kept. */}
          {error ? (
            <StateNotice
              lang={locale}
              view={getRouteError("map", online ? "module-load-failed" : "offline-no-pack", locale)}
              onAction={{ retry: () => { setError(false); refresh(); } }}
            />
          ) : null}
          {visible.length ? <FeatureList features={listFeatures as React.ComponentProps<typeof FeatureList>["features"]} locale={locale} selectedId={selectedId} onSelect={select} listId={listId} />
            : !loading && !error ? (
              <div id={listId} tabIndex={-1}>
                <StateNotice lang={locale} view={getRouteEmpty("map", locale)!} />
              </div>
            ) : <p id={listId} tabIndex={-1}>{t("map.empty")}</p>}
        </section>
        {selected && <aside className="map-detail" aria-label={t("map.selected")}>
          {placeClosure(selected) ? <p role="status">{t(`map.closure.${placeClosure(selected)}`)}</p> : null}
          <h2>{selected.name}</h2>
          <button type="button" onClick={() => setSelectedId(null)}>{t("map.close")}</button>
          <dl>
            {needs.map((need) => {
              const fact = needFact(selected, need);
              return <div key={need}>
                <dt>{t(`map.${need}`)}</dt><dd>{t(`map.${needStatus(selected, need)}`)}</dd>
                <dd>{t("map.source")}{locale === "fr" ? " :" : ":"} {fact?.source_id ?? selected.source ?? t("map.notProvided")}</dd>
                <dd>{t("map.licence")}{locale === "fr" ? " :" : ":"} {fact?.licence ?? selected.licence ?? t("map.notProvided")}</dd>
                <dd>{t("map.retrieved")}{locale === "fr" ? " :" : ":"} {fact?.retrieved_at ?? selected.retrieved ?? t("map.notProvided")}</dd>
                <dd>{t("map.tier")}{locale === "fr" ? " :" : ":"} {fact?.tier ?? selected.tier ?? t("map.notProvided")}</dd>
              </div>;
            })}
          </dl>
          <Link to={`/places/${encodeURIComponent(selected.id)}`} onClick={() => rememberMapView({ entrance: selectedNeeds.includes("entrance"), includeUnrecorded, needs: selectedNeeds, scroll: window.scrollY })}>{t("map.open")}</Link>
        </aside>}
      </div>
      <p className="map-attribution"><a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">{t("map.attribution")}</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">{t("map.odbl")}</a></p>
    </div>
  );
}
