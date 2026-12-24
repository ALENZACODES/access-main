/**
 * Rules for getting around, in plain words. Each item is a short reading of one official page, with the
 * page's address and the date it was read. It is not legal advice and it decides nothing: the official
 * page does. Municipal items are the City of Toronto's; other municipalities are not covered yet.
 *
 * Editing: change an item only after reading its page again, and set `readOn` to that day.
 */
import type { Locale } from "./words.ts";

export type RuleGroup = "province" | "city" | "report";

export interface Rule {
  id: string;
  group: RuleGroup;
  title: Record<Locale, string>;
  points: Record<Locale, readonly string[]>;
  source: { name: Record<Locale, string>; url: string };
  /** YYYY-MM-DD: the day the official page was read. */
  readOn: string;
}

const READ = "2026-12-24";
const ONTARIO_GUIDE = "https://www.ontario.ca/page/accessibility-ontario-what-you-need-to-know";
const ontarioGuide = { name: { en: "Ontario, “Accessibility in Ontario: what you need to know”", fr: "Ontario, «\u202fAccessibility in Ontario: what you need to know\u202f» (en anglais)" }, url: ONTARIO_GUIDE };

export const RULES: readonly Rule[] = [
  {
    id: "service",
    group: "province",
    title: { en: "Being served, and bringing a support person", fr: "Être servi et venir avec une personne de soutien" },
    points: {
      en: [
        "Organizations that serve the public must give accessible customer service, and their staff must be trained to do it.",
        "Your support person can be with you at all times.",
        "Public notices, such as an out-of-service elevator, must be available in an accessible format.",
      ],
      fr: [
        "Les organisations qui servent le public doivent offrir un service à la clientèle accessible, et leur personnel doit être formé pour le faire.",
        "Votre personne de soutien peut rester avec vous en tout temps.",
        "Les avis publics, par exemple un ascenseur hors service, doivent être offerts dans un format accessible.",
      ],
    },
    source: ontarioGuide,
    readOn: READ,
  },
  {
    id: "animals",
    group: "province",
    title: { en: "Guide dogs and service animals", fr: "Chiens-guides et animaux d’assistance" },
    points: {
      en: [
        "A guide dog or other service animal must be allowed to stay with you where you receive services, including restaurants, grocery stores, taxis and public transit.",
        "An animal counts when it is easily identifiable as relating to your disability, for example by a vest or harness, or when you have a letter from a regulated health professional.",
        "A certificate or identity card is not required. You may be asked for that letter when the animal has no vest or harness.",
        "In some cases another law does not allow the animal. The page does not list those cases.",
      ],
      fr: [
        "Un chien-guide ou un autre animal d’assistance doit pouvoir rester avec vous là où vous recevez des services, y compris au restaurant, à l’épicerie, en taxi et dans le transport en commun.",
        "Un animal est reconnu lorsqu’il est facile de voir qu’il est lié à votre handicap, par exemple grâce à une veste ou à un harnais, ou lorsque vous avez une lettre d’un professionnel de la santé réglementé.",
        "Aucun certificat ni carte d’identité n’est exigé. On peut vous demander cette lettre si l’animal n’a ni veste ni harnais.",
        "Dans certains cas, une autre loi interdit l’animal. La page ne précise pas ces cas.",
      ],
    },
    source: ontarioGuide,
    readOn: READ,
  },
  {
    id: "transit-taxis",
    group: "province",
    title: { en: "Transit and taxis", fr: "Transport en commun et taxis" },
    points: {
      en: [
        "On public transit, every stop must be announced.",
        "Specialized transit must run during the same hours and on the same days as other transit.",
        "A taxi must charge you the same rate as a person without a disability, and your service animal may ride with you.",
      ],
      fr: [
        "Dans le transport en commun, chaque arrêt doit être annoncé.",
        "Le transport adapté doit fonctionner aux mêmes heures et les mêmes jours que le reste du transport en commun.",
        "Un taxi doit vous demander le même tarif qu’à une personne sans handicap, et votre animal d’assistance peut voyager avec vous.",
      ],
    },
    source: ontarioGuide,
    readOn: READ,
  },
  {
    id: "spaces",
    group: "province",
    title: { en: "Why older buildings may still have barriers", fr: "Pourquoi les bâtiments plus anciens ont parfois encore des obstacles" },
    points: {
      en: [
        "The standards for sidewalks, parking lots, service counters and other outdoor spaces, and the Building Code rules for ramps and washrooms, generally apply to new construction and planned redevelopment, not to existing spaces.",
        "A municipality or business must consult the public when it builds or rebuilds an outdoor public space.",
      ],
      fr: [
        "Les normes sur les trottoirs, les stationnements, les comptoirs de service et les autres espaces extérieurs, ainsi que les règles du Code du bâtiment sur les rampes et les toilettes, s’appliquent en général aux nouvelles constructions et aux réaménagements prévus, pas aux espaces existants.",
        "Une municipalité ou une entreprise doit consulter le public lorsqu’elle aménage ou réaménage un espace public extérieur.",
      ],
    },
    source: ontarioGuide,
    readOn: READ,
  },
  {
    id: "parking",
    group: "city",
    title: { en: "Parking with an Accessible Parking Permit", fr: "Stationner avec un permis de stationnement accessible" },
    points: {
      en: [
        "The Government of Ontario issues the permit to a person. It counts only while the vehicle is carrying, picking up or dropping off that person, and it must be displayed.",
        "With the permit you may park in a signed no-parking area between 10 a.m. and 3 p.m. This does not apply in the rush hours, 6 a.m. to 10 a.m. and 3 p.m. to 7 p.m.",
        "You may park on a street signed for permit parking, stay past a signed one-hour or two-hour limit, and stay past the unsigned three-hour limit.",
        "You may park at an on-street meter, parking machine or mobile-only zone without paying. This does not cover off-street lots, such as Green P lots or private property.",
        "The permit does not allow No Stopping or No Standing areas, bike lanes, fire routes, taxi stands, loading zones during posted times, or parking within 3 metres of a fire hydrant.",
        "A vehicle over 3,000 kilograms must pay at on-street paid spaces and may not park overnight on City streets.",
      ],
      fr: [
        "Le gouvernement de l’Ontario délivre le permis à une personne. Il vaut seulement pendant que le véhicule transporte, prend ou dépose cette personne, et il doit être affiché.",
        "Avec le permis, vous pouvez stationner dans une zone de stationnement interdit signalée entre 10\u00a0h et 15\u00a0h. Cela ne s’applique pas aux heures de pointe, de 6\u00a0h à 10\u00a0h et de 15\u00a0h à 19\u00a0h.",
        "Vous pouvez stationner dans une rue réservée aux détenteurs de permis de stationnement, dépasser une limite signalée d’une heure ou de deux heures, et dépasser la limite non signalée de trois heures.",
        "Vous pouvez stationner à un parcomètre, à une borne de paiement ou dans une zone à paiement mobile sur rue sans payer. Cela ne couvre pas les stationnements hors rue, comme les parcs Green P ou les terrains privés.",
        "Le permis ne permet pas de stationner dans les zones d’arrêt interdit ou d’immobilisation interdite, les voies cyclables, les voies réservées aux pompiers, les postes de taxis, les zones de chargement aux heures affichées, ni à moins de 3 mètres d’une borne d’incendie.",
        "Un véhicule de plus de 3\u202f000 kilogrammes doit payer aux places payantes sur rue et ne peut pas stationner la nuit dans les rues de la Ville.",
      ],
    },
    source: {
      name: { en: "City of Toronto, “Accessible Parking Permits”", fr: "Ville de Toronto, «\u202fAccessible Parking Permits\u202f» (en anglais)" },
      url: "https://www.toronto.ca/services-payments/streets-parking-transportation/sidewalk-tours-wayfinding/accessible-streets/accessible-parking-permits/",
    },
    readOn: READ,
  },
  {
    id: "snow",
    group: "city",
    title: { en: "Snow and ice on sidewalks", fr: "Neige et glace sur les trottoirs" },
    points: {
      en: [
        "When less than 2 centimetres of snow falls, residents and businesses must clear snow and ice from the sidewalk next to their property within 12 hours after the snowfall ends.",
        "When 2 centimetres or more falls, City crews clear public sidewalks after the snowfall ends. That work may continue for up to 72 hours.",
        "On private property, steps, ramps, landings, driveways and parking spaces must be cleared within 24 hours after the snowfall ends.",
        "An uncleared sidewalk can be reported to 311. The page lists a fine of $500, plus a $110 surcharge, for a property owner who does not clear.",
      ],
      fr: [
        "Lorsqu’il tombe moins de 2 centimètres de neige, les résidents et les entreprises doivent enlever la neige et la glace du trottoir qui longe leur propriété dans les 12 heures suivant la fin de la chute de neige.",
        "Lorsqu’il tombe 2 centimètres ou plus, les équipes de la Ville déneigent les trottoirs publics après la fin de la chute de neige. Ce travail peut durer jusqu’à 72 heures.",
        "Sur un terrain privé, les marches, les rampes, les paliers, les entrées de cour et les places de stationnement doivent être dégagés dans les 24 heures suivant la fin de la chute de neige.",
        "Un trottoir non dégagé peut être signalé au 311. La page indique une amende de 500\u00a0$, plus une suramende de 110\u00a0$, pour un propriétaire qui ne dégage pas.",
      ],
    },
    source: {
      name: { en: "City of Toronto, “Sidewalk Clearing”", fr: "Ville de Toronto, «\u202fSidewalk Clearing\u202f» (en anglais)" },
      url: "https://www.toronto.ca/services-payments/streets-parking-transportation/road-maintenance/winter-maintenance/clearing-snow-and-ice-from-your-property/",
    },
    readOn: READ,
  },
  {
    id: "cafes",
    group: "city",
    title: { en: "Sidewalk cafés must leave a clear path", fr: "Les cafés-terrasses doivent laisser un passage libre" },
    points: {
      en: [
        "A sidewalk café or marketing display must leave a clear path for people on the sidewalk: at least 1.8 metres on a local road, 2.1 metres on an arterial or collector road, and 2.5 metres on certain Downtown streets.",
        "A café or display is allowed only where that clear path can be provided.",
      ],
      fr: [
        "Un café-terrasse ou un étalage commercial doit laisser un passage libre aux personnes sur le trottoir\u00a0: au moins 1,8 mètre sur une rue locale, 2,1 mètres sur une artère ou une rue collectrice, et 2,5 mètres sur certaines rues du centre-ville.",
        "Un café ou un étalage n’est permis que là où ce passage libre peut être offert.",
      ],
    },
    source: {
      name: { en: "City of Toronto, “Sidewalk Cafés & Marketing Displays Bylaw”", fr: "Ville de Toronto, «\u202fSidewalk Cafés & Marketing Displays Bylaw\u202f» (en anglais)" },
      url: "https://www.toronto.ca/services-payments/streets-parking-transportation/enhancing-our-streets-and-public-realm/sidewalk-cafes-and-marketing-displays-bylaw/",
    },
    readOn: READ,
  },
  {
    id: "ttc-support",
    group: "city",
    title: { en: "Riding the TTC with a support person", fr: "Voyager à la TTC avec une personne de soutien" },
    points: {
      en: [
        "With a TTC Support Person Assistance Card, one support person travels with you without paying a fare, once your own fare is paid.",
        "You must apply for the card. Being eligible for Wheel-Trans does not give it to you, and having the card does not make you eligible for Wheel-Trans.",
        "Visitors to Toronto may apply as well.",
      ],
      fr: [
        "Avec la carte d’accompagnement d’une personne de soutien de la TTC, une personne de soutien voyage avec vous sans payer, une fois votre propre passage payé.",
        "Vous devez demander la carte. L’admissibilité à Wheel-Trans ne la donne pas, et la carte ne rend pas admissible à Wheel-Trans.",
        "Les personnes de passage à Toronto peuvent aussi en faire la demande.",
      ],
    },
    source: {
      name: { en: "TTC, “Support Person Assistance Card”", fr: "TTC, «\u202fSupport Person Assistance Card\u202f» (en anglais)" },
      url: "https://www.ttc.ca/Fares-and-passes/Support-Person-Assistance-Card",
    },
    readOn: READ,
  },
  {
    id: "wheel-trans",
    group: "city",
    title: { en: "Wheel-Trans", fr: "Wheel-Trans" },
    points: {
      en: [
        "You may be eligible for Wheel-Trans if your disability prevents you from using the TTC’s conventional transit for all or part of your trip.",
        "You apply to the TTC. The App does not decide who is eligible.",
      ],
      fr: [
        "Vous pourriez être admissible à Wheel-Trans si votre handicap vous empêche d’utiliser le transport en commun régulier de la TTC pour la totalité ou une partie de votre trajet.",
        "La demande se fait auprès de la TTC. L’application ne décide pas de l’admissibilité.",
      ],
    },
    source: {
      name: { en: "TTC, “How to apply” (Wheel-Trans)", fr: "TTC, «\u202fHow to apply\u202f» (Wheel-Trans, en anglais)" },
      url: "https://www.ttc.ca/wheel-trans/how-to-apply",
    },
    readOn: READ,
  },
  {
    id: "report-city",
    group: "report",
    title: { en: "A sidewalk, ramp or snow problem in Toronto", fr: "Un problème de trottoir, de rampe ou de neige à Toronto" },
    points: {
      en: [
        "Contact 311 to report sidewalk damage, a problem with an accessibility ramp or tactile pavers, or water ponding on a sidewalk.",
        "The City’s page has the form for each kind of request.",
      ],
      fr: [
        "Communiquez avec le 311 pour signaler un trottoir endommagé, un problème de rampe d’accès ou de dalles podotactiles, ou une accumulation d’eau sur un trottoir.",
        "La page de la Ville contient le formulaire pour chaque type de demande.",
      ],
    },
    source: {
      name: { en: "City of Toronto, “Sidewalks & Roads”", fr: "Ville de Toronto, «\u202fSidewalks & Roads\u202f» (en anglais)" },
      url: "https://www.toronto.ca/services-payments/streets-parking-transportation/road-maintenance/road-sidewalk-repair/",
    },
    readOn: READ,
  },
  {
    id: "report-ontario",
    group: "report",
    title: { en: "A business or organization that does not follow the rules", fr: "Une entreprise ou une organisation qui ne respecte pas les règles" },
    points: {
      en: [
        "For a service problem, ask for the person in charge and use the organization’s own feedback process. Say what happened, how it affected you, and how to reach you.",
        "To report a suspected breach of Ontario’s accessibility law in writing, the page gives the address accessibility@ontario.ca.",
        "For discrimination, the page points to the Human Rights Tribunal of Ontario, and suggests the Human Rights Legal Support Centre first.",
      ],
      fr: [
        "Pour un problème de service, demandez la personne responsable et utilisez le processus de rétroaction de l’organisation. Dites ce qui s’est passé, l’effet sur vous et comment vous joindre.",
        "Pour signaler par écrit un manquement présumé à la loi ontarienne sur l’accessibilité, la page donne l’adresse accessibility@ontario.ca.",
        "En cas de discrimination, la page renvoie au Tribunal des droits de la personne de l’Ontario et suggère de consulter d’abord le Centre d’assistance juridique en matière de droits de la personne.",
      ],
    },
    source: ontarioGuide,
    readOn: READ,
  },
];

export const RULE_GROUPS: readonly RuleGroup[] = ["province", "city", "report"];
