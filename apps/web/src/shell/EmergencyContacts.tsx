import { EMERGENCY_CONTACTS, type EmergencyContact } from "@access/help/emergency-contacts";

/**
 * Emergency contacts from the static module.
 * The text is in the shell. It does not wait for a regional pack or a network response.
 */
export function EmergencyContacts({ language }: { language: "en" | "fr" }) {
  const heading = language === "fr" ? "Contacts d’urgence" : "Emergency contacts";
  const note = language === "fr"
    ? "Ces numéros font partie de l’application. Ils restent à l’écran sans paquet régional et sans connexion."
    : "These numbers are part of the App. They stay on screen with no regional pack and no connection.";
  return (
    <section className="emergency-contacts" aria-labelledby="emergency-contacts-heading">
      <h2 id="emergency-contacts-heading">{heading}</h2>
      <p>{note}</p>
      <ul>
        {EMERGENCY_CONTACTS.map((item) => (
          <li key={item.id}>
            <ContactLine item={item} language={language} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContactLine({ item, language }: { item: EmergencyContact; language: "en" | "fr" }) {
  return (
    <>
      <a href={`tel:${item.dial}`} style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{item.contact}</a>
      {". "}
      {item.name[language]}
      {". "}
      {item.detail[language]}
      {item.url ? (
        <>
          {" "}
          <a href={item.url} style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{item.url}</a>
        </>
      ) : null}
    </>
  );
}
