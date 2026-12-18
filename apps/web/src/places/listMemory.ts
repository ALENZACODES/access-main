const PLACES_KEY = "access.places.return";
const MAP_KEY = "access.map.return";

export interface PlacesReturn {
  text: string;
  region: string;
  asked: boolean;
  scroll: number;
}

export interface MapReturn {
  entrance: boolean;
  includeUnrecorded: boolean;
  needs: string[];
  scroll: number;
}

function read<T>(key: string): (T & { restore?: boolean }) | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T & { restore?: boolean };
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* The list still works when the browser refuses storage. */
  }
}

/** Remember the places list so Back from a place page can restore it. */
export function rememberPlacesList(state: PlacesReturn): void {
  write(PLACES_KEY, { ...state, restore: true });
}

/** Read the saved list once. A later visit does not reuse it. */
export function takePlacesList(): PlacesReturn | null {
  const parsed = read<PlacesReturn>(PLACES_KEY);
  if (!parsed?.restore || typeof parsed.text !== "string") return null;
  write(PLACES_KEY, { ...parsed, restore: false });
  return {
    text: parsed.text,
    region: typeof parsed.region === "string" ? parsed.region : "toronto",
    asked: Boolean(parsed.asked),
    scroll: typeof parsed.scroll === "number" ? parsed.scroll : 0,
  };
}

export function rememberMapView(state: MapReturn): void {
  write(MAP_KEY, { ...state, restore: true });
}

export function takeMapView(): MapReturn | null {
  const parsed = read<MapReturn>(MAP_KEY);
  if (!parsed?.restore) return null;
  write(MAP_KEY, { ...parsed, restore: false });
  return {
    entrance: Boolean(parsed.entrance),
    includeUnrecorded: Boolean(parsed.includeUnrecorded),
    needs: Array.isArray(parsed.needs) ? parsed.needs.filter((item) => typeof item === "string") : [],
    scroll: typeof parsed.scroll === "number" ? parsed.scroll : 0,
  };
}
