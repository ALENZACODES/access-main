import type { PackRecord, UserProfile } from "@access/shared";
import { compareProfile, type FitAnswer } from "./profileFit.ts";

type Locale = "en" | "fr";

const EQUIPMENT: Record<string, { en: string; fr: string }> = {
  power_chair: { en: "Power wheelchair", fr: "Fauteuil motorisé" },
  manual_chair: { en: "Manual wheelchair", fr: "Fauteuil manuel" },
  scooter: { en: "Mobility scooter", fr: "Trottinette motorisée" },
  walker: { en: "Walker", fr: "Déambulateur" },
  walking_with_chair_in_car: { en: "Walking, with a wheelchair in the vehicle", fr: "Marche, avec un fauteuil dans le véhicule" },
  other: { en: "Other", fr: "Autre" },
};

const SIDE: Record<string, { en: string; fr: string }> = {
  left: { en: "Left", fr: "Gauche" },
  right: { en: "Right", fr: "Droite" },
  both: { en: "Both", fr: "Les deux" },
  front: { en: "Front", fr: "Avant" },
};

function answerWords(answer: FitAnswer, locale: Locale): string {
  if (answer === "yes") return locale === "fr" ? "Le chiffre enregistré est suffisant." : "The recorded measurement is enough.";
  if (answer === "no") return locale === "fr" ? "Le chiffre enregistré est plus petit que ce que vous avez enregistré." : "The recorded measurement is smaller than what you saved.";
  if (answer === "conflict") return locale === "fr" ? "Les mesures enregistrées ne concordent pas. Inconnu." : "The recorded measurements do not agree. Unknown.";
  if (answer === "not-saved") return locale === "fr" ? "Rien n’est enregistré dans votre profil pour ceci." : "Nothing is saved in your profile for this.";
  return locale === "fr" ? "Ce n’est pas enregistré pour ce lieu. Inconnu." : "This is not recorded for this place. Unknown.";
}

/**
 * Saved chair width, length, transfer side and equipment, compared only with
 * measurements this record actually has. A missing measurement stays Unknown.
 */
export function ProfileFitNote({ profile, record, locale }: { profile: UserProfile | null; record: PackRecord; locale: Locale }) {
  const fit = compareProfile(profile, record);
  if (!fit) return null;
  const equipment = fit.equipment ? EQUIPMENT[fit.equipment]?.[locale] ?? fit.equipment : null;
  const side = fit.transfer.saved ? SIDE[fit.transfer.saved]?.[locale] ?? fit.transfer.saved : null;
  const recordedSide = fit.transfer.recorded ? SIDE[fit.transfer.recorded.toLowerCase()]?.[locale] ?? fit.transfer.recorded : null;
  return (
    <section className="stack" aria-labelledby="profile-fit">
      <h2 id="profile-fit">{locale === "fr" ? "Votre profil enregistré et cette fiche" : "Your saved profile and this record"}</h2>
      {equipment ? <p>{locale === "fr" ? `Équipement enregistré\u00a0: ${equipment}. Cette fiche ne dit pas pour quel équipement elle a été mesurée. Inconnu.` : `Saved equipment: ${equipment}. This record does not say which equipment it was measured for. Unknown.`}</p> : null}
      <p>{locale === "fr" ? `Largeur du fauteuil\u00a0: ${fit.width.saved ?? "—" } mm. Largeur de porte enregistrée\u00a0: ${fit.width.recorded ?? "—" } mm. ${answerWords(fit.width.answer, locale)}` : `Chair width: ${fit.width.saved ?? "—"} mm. Recorded door width: ${fit.width.recorded ?? "—"} mm. ${answerWords(fit.width.answer, locale)}`}</p>
      <p>{locale === "fr" ? `Longueur du fauteuil\u00a0: ${fit.length.saved ?? "—" } mm. Longueur libre enregistrée\u00a0: ${fit.length.recorded ?? "—" } mm. ${answerWords(fit.length.answer, locale)}` : `Chair length: ${fit.length.saved ?? "—"} mm. Recorded clear length: ${fit.length.recorded ?? "—"} mm. ${answerWords(fit.length.answer, locale)}`}</p>
      <p>{locale === "fr"
        ? `Côté de transfert enregistré\u00a0: ${side ?? "—"}. Cette fiche indique\u00a0: ${recordedSide ?? "—"}. ${fit.transfer.answer === "yes" ? "Ils correspondent." : fit.transfer.answer === "no" ? "Ils ne correspondent pas." : answerWords(fit.transfer.answer, locale)}`
        : `Saved transfer side: ${side ?? "—"}. This record says: ${recordedSide ?? "—"}. ${fit.transfer.answer === "yes" ? "They match." : fit.transfer.answer === "no" ? "They do not match." : answerWords(fit.transfer.answer, locale)}`}</p>
    </section>
  );
}
