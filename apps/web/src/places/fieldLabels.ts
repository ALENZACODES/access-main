import { formatOpeningHours } from "./hoursFormat.ts";

type Locale = "en" | "fr";

/** Raw record keys the place tables otherwise leave as "(English only)". */
const FIELD_LABELS: Record<string, { en: string; fr: string }> = {
  "addr housenumber": { en: "Street number", fr: "Numéro" },
  "addr street": { en: "Street", fr: "Rue" },
  "addr city": { en: "City", fr: "Ville" },
  "addr postcode": { en: "Postal code", fr: "Code postal" },
  "addr unit": { en: "Unit", fr: "Unité" },
  "addr province": { en: "Province", fr: "Province" },
  "addr state": { en: "Province", fr: "Province" },
  "addr full": { en: "Address", fr: "Adresse" },
  "opening hours": { en: "Opening hours", fr: "Heures d’ouverture" },
  website: { en: "Website", fr: "Site Web" },
  url: { en: "Website", fr: "Site Web" },
  "contact website": { en: "Website", fr: "Site Web" },
  phone: { en: "Phone", fr: "Téléphone" },
  "contact phone": { en: "Phone", fr: "Téléphone" },
  email: { en: "Email", fr: "Courriel" },
  operator: { en: "Run by", fr: "Exploité par" },
  brand: { en: "Brand", fr: "Marque" },
  amenity: { en: "What it is", fr: "Type de lieu" },
  category: { en: "What it is", fr: "Type de lieu" },
  "facility type": { en: "What it is", fr: "Type de lieu" },
  washroom: { en: "Washroom", fr: "Toilettes" },
  toilets: { en: "Washroom", fr: "Toilettes" },
  building: { en: "Building", fr: "Bâtiment" },
  level: { en: "Floor or level", fr: "Étage ou niveau" },
  description: { en: "Description", fr: "Description" },
  "wheelchair description": { en: "Wheelchair note", fr: "Note sur l’accès en fauteuil" },
  access: { en: "Who can use it", fr: "Qui peut l’utiliser" },
  fee: { en: "Fee", fr: "Frais" },
  indoor: { en: "Indoors", fr: "À l’intérieur" },
  location: { en: "Location", fr: "Emplacement" },
  capacity: { en: "Capacity", fr: "Capacité" },
};

const ENGLISH_ONLY = /\s*\((?:English only|en anglais seulement)\)\s*$/i;

function fieldKey(label: string): string {
  return label.toLowerCase().replace(/[_:]+/g, " ").replace(/\s+/g, " ").trim();
}

/** A translated field label, or the original text when this app has no wording for that key. */
export function localizeFieldLabel(text: string, locale: Locale): string {
  const note = ENGLISH_ONLY.exec(text);
  const raw = (note ? text.slice(0, note.index) : text).trim();
  const known = FIELD_LABELS[fieldKey(raw)];
  if (!known) return text;
  return known[locale];
}

const CATEGORIES: Record<string, { en: string; fr: string }> = {
  library: { en: "Library", fr: "Bibliothèque" },
  bibliotheque: { en: "Library", fr: "Bibliothèque" },
  "train station": { en: "Train station", fr: "Gare" },
  station: { en: "Station", fr: "Station" },
  toilets: { en: "Washroom", fr: "Toilettes" },
  washroom: { en: "Washroom", fr: "Toilettes" },
  parking: { en: "Parking", fr: "Stationnement" },
  cafe: { en: "Café", fr: "Café" },
  restaurant: { en: "Restaurant", fr: "Restaurant" },
  "community centre": { en: "Community centre", fr: "Centre communautaire" },
  "community center": { en: "Community centre", fr: "Centre communautaire" },
  park: { en: "Park", fr: "Parc" },
  museum: { en: "Museum", fr: "Musée" },
  hospital: { en: "Hospital", fr: "Hôpital" },
  pharmacy: { en: "Pharmacy", fr: "Pharmacie" },
  school: { en: "School", fr: "École" },
  "place of worship": { en: "Place of worship", fr: "Lieu de culte" },
  transit: { en: "Transit stop", fr: "Arrêt de transport" },
};

/** A known place kind in the screen language, or null when the source word is not in this list. */
export function categoryLabel(value: string, locale: Locale): string | null {
  const key = fieldKey(value);
  return CATEGORIES[key]?.[locale] ?? null;
}

/**
 * Rewrites raw field labels and hour values inside a rendered place table.
 * A label this app cannot translate keeps its "English only" note.
 */
export function localizeRenderedPlace(root: ParentNode, locale: Locale): void {
  for (const cell of root.querySelectorAll("th")) {
    if (cell.getAttribute("scope") !== "row") continue;
    const label = cell.textContent ?? "";
    const nextLabel = localizeFieldLabel(label, locale);
    if (nextLabel !== label) cell.textContent = nextLabel;
    const valueCell = cell.parentElement?.querySelector("td");
    if (!valueCell) continue;
    const target = valueCell.querySelector("p") ?? valueCell;
    const value = (target.textContent ?? "").replace(ENGLISH_ONLY, "").trim();
    const hours = formatOpeningHours(value, locale);
    if (hours && hours !== value && value.length < 240) target.textContent = hours;
    else {
      const kind = categoryLabel(value, locale);
      const shownLabel = (cell.textContent ?? "").toLowerCase();
      if (kind && kind !== value && (shownLabel.includes("type") || shownLabel.includes("what it is") || shownLabel.includes("amenity"))) {
        target.textContent = kind;
      }
    }
  }
}
