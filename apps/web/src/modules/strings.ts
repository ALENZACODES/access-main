import { useTranslation } from "react-i18next";

/**
 * Strings for the lane seam: loading and pending sections, and the place page.
 * They are added to the active i18n instance the first time a component asks
 * for them. A key already in the main catalogs wins.
 * French typography: U+00A0 before ':', and U+202F before ; ! ? and inside « ».
 */
export const LANE_STRINGS = {
  en: {
    lanes: {
      loading: "Loading this section…",
      loadFailed: "This section could not be loaded. Reload the page to try again.",
      pendingTitle: "This section is being connected",
      pendingBody: "Its package has not been added to this build yet. Nothing is shown here until it is.",
      openPlace: "Open details for {{name}}",
    },
    placeDetail: {
      title: "Place details",
      back: "Back to places",
      nameUnknown: "Unknown",
      loading: "Loading the record…",
      found: "Record found in the data pack.",
      notFound: "No record with this identifier is in the data pack. Nothing is shown for it.",
      unavailable: "This record could not be read, or one of its facts has no source, licence, date or tier. Nothing is shown for it.",
      attribution: "Attribution",
      reportRoute: "Report a route condition here",
    },
    journey: {
      awaiting: "Choose where you start and where you are going, then plan. Each place is looked up in the data pack on this device.",
      needBoth: "Enter both a start and a destination.",
      notFound: "No place with exactly this name is in the data pack. Use the place search under the field to choose one.",
      ambiguous: "More than one place in the data pack has this name. Use the place search under the field to choose one.",
      noCoordinates: "The planner is not available for this area: this place has no recorded position.",
      outsideRegion: "No route is shown because these two places are not both inside one region loaded on this device. Download a region that covers both places, or choose two places inside a region that is already loaded. Scheduled times also need that area's timetable pack. This does not mean that no route exists.",
      noPath: "Both places are inside a listed region, but this device has no recorded paths for that area. Download the region's path data from the offline pack. A timetable pack is separate and is needed for scheduled times. This does not mean that no route exists.",
      noArea: "The planner is not available for this area: no downloaded data with recorded paths covers it. Download a region that covers both places from the offline pack, then plan again. This does not mean that no route exists.",
      missingTimetable: "No rolling route is shown, and the timetable pack for this area is not loaded, so scheduled times cannot be shown. Download that timetable region from the offline pack. This does not mean that no route exists.",
      tooFar: "No rolling route is planned: the two places are more than 3 km apart in a straight line. Choose two places closer together.",
      noRoute: "No connected rolling route was found in the downloaded data. You can choose different places, or download another region if these places sit near the edge of the loaded data. This does not mean that no route exists.",
      preferSlope: "Route preference: gentler slopes. A recorded slope steeper than 5% is not used.",
      preferShort: "Route preference: shorter distance. A recorded slope does not by itself remove a path.",
      preferBalanced: "Route preference: balance slope and distance. A recorded slope steeper than 8% is not used.",
      preferCharging: "Route preference: keep charging in mind. This planner has no charging locations, so it cannot choose a route by chargers. It uses the balanced slope limit of 8% and does not check for a charger.",
      nextTitle: "What you can do next",
      nextOffline: "Download a region",
      nextPlaces: "Search for places",
      planned: "This is what the planner returned from the downloaded data. It has not been checked on site.",
      find: "Find places for {{field}}",
      matchesFor: "Places in the data pack for {{field}}",
      noMatches: "No place in the data pack matches this text.",
      searchFailed: "The place search could not be read. Nothing is shown.",
      use: "Use this place",
      useName: "Use this place: {{name}}",
      chosen: "Chosen from the place search: {{name}}",
      notices: "Notes from the planner",
      endpoint: "{{role}}: {{name}}. Position from {{source}}, {{licence}}, {{date}}, tier {{tier}}.",
      stepFree: "No step or raised kerb is recorded on its segments in the downloaded data. Not checked on site.",
      unknownAccess: "Some segments have Unknown access fields, so step-free access is not confirmed.",
      metres: "{{distance}} m",
      wayInTitle: "The way in at {{name}}",
      wayIn: "The planner stops at the destination's recorded position. Whether you can get in depends on the entrance, which the route does not check.",
      wayInLink: "Check the way in at {{name}} against your saved profile",
      wayInNoProfile: "Save your chair width in your profile and the place page compares it with any door width the record gives. Unknown stays Unknown.",
    },
  },
  fr: {
    lanes: {
      loading: "Chargement de cette section…",
      loadFailed: "Cette section n’a pas pu être chargée. Rechargez la page pour réessayer.",
      pendingTitle: "Cette section est en cours de raccordement",
      pendingBody: "Son module n’a pas encore été ajouté à cette version. Rien n’est affiché ici tant qu’il ne l’est pas.",
      openPlace: "Ouvrir la fiche de {{name}}",
    },
    placeDetail: {
      title: "Fiche du lieu",
      back: "Retour aux lieux",
      nameUnknown: "Inconnu",
      loading: "Chargement de la fiche…",
      found: "Fiche trouvée dans le jeu de données.",
      notFound: "Aucune fiche portant cet identifiant ne figure dans le jeu de données. Rien n’est affiché.",
      unavailable: "Cette fiche n’a pas pu être lue, ou l’un de ses faits n’a ni source, ni licence, ni date, ni niveau. Rien n’est affiché.",
      attribution: "Attribution",
      reportRoute: "Signaler une condition du trajet à cet endroit",
    },
    journey: {
      awaiting: "Choisissez votre point de départ et votre destination, puis planifiez. Chaque lieu est cherché dans le jeu de données de cet appareil.",
      needBoth: "Indiquez un départ et une destination.",
      notFound: "Aucun lieu portant exactement ce nom ne figure dans le jeu de données. Choisissez-en un avec la recherche sous le champ.",
      ambiguous: "Plusieurs lieux du jeu de données portent ce nom. Choisissez-en un avec la recherche sous le champ.",
      noCoordinates: "Le planificateur n’est pas offert pour ce secteur\u00a0: ce lieu n’a pas de position enregistrée.",
      outsideRegion: "Aucun trajet n’est affiché, car ces deux lieux ne sont pas tous les deux dans une région chargée sur cet appareil. Téléchargez une région qui couvre les deux lieux, ou choisissez deux lieux dans une région déjà chargée. Les horaires prévus exigent aussi le paquet d’horaires de ce secteur. Cela ne veut pas dire qu’il n’existe aucun trajet.",
      noPath: "Les deux lieux sont dans une région listée, mais cet appareil n’a pas de chemins enregistrés pour ce secteur. Téléchargez les chemins de cette région. Un paquet d’horaires est distinct et sert aux heures prévues. Cela ne veut pas dire qu’il n’existe aucun trajet.",
      noArea: "Le planificateur n’est pas offert pour ce secteur\u00a0: aucune donnée téléchargée avec des chemins enregistrés ne le couvre. Téléchargez une région qui couvre les deux lieux, puis planifiez de nouveau. Cela ne veut pas dire qu’il n’existe aucun trajet.",
      missingTimetable: "Aucun parcours n’est affiché, et le paquet d’horaires de ce secteur n’est pas chargé, donc les heures prévues ne peuvent pas être montrées. Téléchargez cette région d’horaires. Cela ne veut pas dire qu’il n’existe aucun trajet.",
      tooFar: "Aucun parcours en fauteuil n’est planifié\u00a0: les deux lieux sont à plus de 3\u00a0km à vol d’oiseau. Choisissez deux lieux plus proches.",
      noRoute: "Aucun parcours en fauteuil connecté n’a été trouvé dans les données téléchargées. Vous pouvez choisir d’autres lieux, ou télécharger une autre région si ces lieux sont au bord des données chargées. Cela ne veut pas dire qu’il n’en existe aucun.",
      preferSlope: "Préférence de trajet\u00a0: pentes plus douces. Une pente enregistrée de plus de 5\u00a0% n’est pas utilisée.",
      preferShort: "Préférence de trajet\u00a0: distance plus courte. Une pente enregistrée ne retire pas un chemin à elle seule.",
      preferBalanced: "Préférence de trajet\u00a0: équilibre entre pente et distance. Une pente enregistrée de plus de 8\u00a0% n’est pas utilisée.",
      preferCharging: "Préférence de trajet\u00a0: tenir compte de la recharge. Ce planificateur n’a pas d’emplacements de recharge, donc il ne peut pas choisir un trajet selon les chargeurs. Il utilise la limite de pente équilibrée de 8\u00a0%.",
      nextTitle: "Ce que vous pouvez faire ensuite",
      nextOffline: "Télécharger une région",
      nextPlaces: "Chercher des lieux",
      planned: "Voici ce que le planificateur a produit à partir des données téléchargées. Rien n’a été contrôlé sur place.",
      find: "Chercher des lieux pour {{field}}",
      matchesFor: "Lieux du jeu de données pour {{field}}",
      noMatches: "Aucun lieu du jeu de données ne correspond à ce texte.",
      searchFailed: "La recherche de lieux n’a pas pu être lue. Rien n’est affiché.",
      use: "Choisir ce lieu",
      useName: "Choisir ce lieu\u00a0: {{name}}",
      chosen: "Choisi dans la recherche de lieux\u00a0: {{name}}",
      notices: "Remarques du planificateur",
      endpoint: "{{role}}\u00a0: {{name}}. Position selon {{source}}, {{licence}}, {{date}}, niveau {{tier}}.",
      stepFree: "Aucune marche ni bordure surélevée n’est enregistrée sur ses segments dans les données téléchargées. Rien n’a été contrôlé sur place.",
      unknownAccess: "Certains segments ont des caractéristiques d’accès inconnues\u202f; l’accès sans marche n’est donc pas confirmé.",
      metres: "{{distance}}\u00a0m",
      wayInTitle: "L’entrée de {{name}}",
      wayIn: "Le planificateur s’arrête à la position enregistrée de la destination. Pouvoir entrer dépend de l’entrée, dont le trajet ne tient pas compte.",
      wayInLink: "Vérifier l’entrée de {{name}} selon votre profil enregistré",
      wayInNoProfile: "Enregistrez la largeur de votre fauteuil dans votre profil et la fiche du lieu la compare à la largeur de porte indiquée, s’il y en a une. Ce qui est inconnu reste inconnu.",
    },
  },
} as const;

const registered = new WeakSet<object>();

/** `useTranslation` with the lane strings added to the instance. */
export function useLaneStrings(): ReturnType<typeof useTranslation> {
  const result = useTranslation();
  const { i18n } = result;
  if (!registered.has(i18n)) {
    registered.add(i18n);
    const ns = typeof i18n.options.defaultNS === "string" ? i18n.options.defaultNS : "translation";
    for (const lng of ["en", "fr"] as const) i18n.addResourceBundle(lng, ns, LANE_STRINGS[lng], true, false);
  }
  return result;
}
