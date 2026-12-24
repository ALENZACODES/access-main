import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "../shell/useDocumentTitle.ts";

type Locale = "en" | "fr";
type Kind = "privacy" | "accessibility" | "sources";

const COPY: Record<Kind, Record<Locale, { title: string; paragraphs: string[] }>> = {
  privacy: {
    en: {
      title: "Privacy",
      paragraphs: [
        "Preferences, including a mobility profile, stay in this browser. the App has no account and does not upload them.",
        "You can export or delete preferences in settings. Removing cached records deletes the copies stored on this device. It does not change the published data.",
        "Near me uses this device’s position only when you press Use my position. The list is sorted on this device. the App does not send the position and does not save it.",
        "Links that open another service, such as street-level photos, directions and official pages, carry the position of the place you are looking at, not yours. What those services do is outside the App.",
        "the App does not give medical advice and does not decide benefits eligibility. Emergency contacts on the help page are links and phone numbers, not a diagnosis.",
        "A full privacy assessment for health information is still open. This page says what this prototype does today. It is not a legal opinion.",
      ],
    },
    fr: {
      title: "Confidentialité",
      paragraphs: [
        "Les préférences, y compris un profil de mobilité, restent dans ce navigateur. the App n’a pas de compte et ne les téléverse pas.",
        "Vous pouvez exporter ou supprimer les préférences dans les réglages. Retirer les enregistrements en cache efface les copies de cet appareil. Cela ne change pas les données publiées.",
        "Près de moi utilise la position de cet appareil seulement lorsque vous appuyez sur Utiliser ma position. La liste est triée sur cet appareil. the App n’envoie pas la position et ne l’enregistre pas.",
        "Les liens qui ouvrent un autre service, comme les photos au niveau de la rue, les itinéraires et les pages officielles, contiennent la position du lieu que vous consultez, pas la vôtre. Ce que font ces services ne dépend pas de the App.",
        "the App ne donne pas de conseil médical et ne tranche pas l’admissibilité à une prestation. Les contacts d’urgence de la page d’aide sont des liens et des numéros, pas un diagnostic.",
        "Une évaluation complète de la confidentialité pour les renseignements de santé reste ouverte. Cette page dit ce que ce prototype fait aujourd’hui. Ce n’est pas un avis juridique.",
      ],
    },
  },
  accessibility: {
    en: {
      title: "Accessibility",
      paragraphs: [
        "the App is built toward WCAG 2.2 Level AA. Automated checks are not a full audit and they are not a test with assistive technology users.",
        "The first control is a skip link. Focus is shown with a visible outline. English and French can be switched from the header. The choice stays on this device.",
        "The map list and long finder results are shown a page at a time, so the keyboard and a screen reader are not given thousands of items at once. The map does not draw street tiles. The list is the way to move through places.",
        "French shell text is a draft pending review by a qualified French-language reviewer. A label that still says the wording is English only has no reviewed French wording yet.",
      ],
    },
    fr: {
      title: "Accessibilité",
      paragraphs: [
        "the App vise les règles WCAG 2.2 de niveau AA. Les vérifications automatiques ne sont pas un audit complet et elles ne sont pas un essai avec des personnes qui utilisent une technologie d’assistance.",
        "La première commande est un lien d’évitement. Le focus est montré par un contour visible. L’anglais et le français se changent dans l’en-tête. Le choix reste sur cet appareil.",
        "La liste de la carte et les longs résultats de recherche sont montrés une page à la fois, pour ne pas donner des milliers d’éléments au clavier ni à un lecteur d’écran. La carte ne dessine pas de rues. La liste sert à parcourir les lieux.",
        "Le texte français de l’interface est une ébauche en attente d’une révision par une personne qualifiée en français. Une étiquette qui dit encore que le libellé est seulement en anglais n’a pas encore de formulation française révisée.",
      ],
    },
  },
  sources: {
    en: {
      title: "Sources",
      paragraphs: [
        "Every place, finder result and journey shows the source, licence, date and verification tier of what you are reading. Unknown stays unknown. Nothing on this page fills in a missing licence, date or tier.",
        "OpenStreetMap data is under the Open Database Licence. The credit is © OpenStreetMap contributors. No endorsement by OpenStreetMap is implied.",
        "The sources stored on this device, with their licences and retrieval dates, are listed on Data status and on the offline pack page.",
      ],
    },
    fr: {
      title: "Sources des données",
      paragraphs: [
        "Chaque lieu, résultat de recherche et trajet indique la source, la licence, la date et le niveau de vérification de ce que vous lisez. L’inconnu reste inconnu. Rien sur cette page ne complète une licence, une date ou un niveau manquant.",
        "Les données OpenStreetMap sont sous la licence Open Database Licence. La mention est © OpenStreetMap contributors. Aucune approbation d’OpenStreetMap n’est sous-entendue.",
        "Les sources enregistrées sur cet appareil, avec leurs licences et leurs dates de récupération, sont listées dans l’état des données et sur la page du paquet hors ligne.",
      ],
    },
  },
};

export function PrivacyPage() {
  return <Statement kind="privacy" />;
}
export function AccessibilityPage() {
  return <Statement kind="accessibility" />;
}
export function SourcesPage() {
  return <Statement kind="sources" />;
}

function Statement({ kind }: { kind: Kind }) {
  const { i18n } = useTranslation();
  const locale: Locale = i18n.language.startsWith("fr") ? "fr" : "en";
  const copy = COPY[kind][locale];
  useDocumentTitle(copy.title);
  return (
    <div className="stack">
      <h1>{copy.title}</h1>
      {copy.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      <p>
        <Link to="/help" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{locale === "fr" ? "Aide" : "Help"}</Link>
        {" · "}
        <Link to="/data-status" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{locale === "fr" ? "État des données" : "Data status"}</Link>
        {" · "}
        <Link to="/settings" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{locale === "fr" ? "Réglages" : "Settings"}</Link>
      </p>
    </div>
  );
}
