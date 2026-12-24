import { useId, useState } from "react";
import { EMERGENCY_CONTACTS } from "@access/help/emergency-contacts";

const TARGET = { minHeight: 44, minWidth: 44, display: "inline-flex", alignItems: "center" } as const;
const ROW = { listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))", columnGap: "0.75rem" } as const;

/**
 * Emergency contacts from the static module.
 * The text is in the shell. It does not wait for a regional pack or a network response.
 *
 * Every number is on screen on every page, one press from a call, in a short row so the page's own
 * content starts near the top. What each number is for, and its official page, open underneath. That
 * part is added to the page only while it is open, so no link sits in the page where it cannot be seen.
 */
export function EmergencyContacts({ language }: { language: "en" | "fr" }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const french = language === "fr";
  const heading = french ? "Contacts d’urgence" : "Emergency contacts";
  const note = french
    ? "Ces numéros font partie de l’application. Ils restent à l’écran sans paquet régional et sans connexion."
    : "These numbers are part of the App. They stay on screen with no regional pack and no connection.";
  const more = french ? "À quoi sert chaque numéro" : "What each number is for";
  return (
    <section className="emergency-contacts" aria-labelledby="emergency-contacts-heading">
      <h2 id="emergency-contacts-heading">{heading}</h2>
      <ul style={ROW}>
        {EMERGENCY_CONTACTS.map((item) => (
          <li key={item.id}>
            <a href={`tel:${item.dial}`} style={TARGET} aria-describedby={`${id}-${item.id}`}>{item.contact}</a>
            {" "}
            <span id={`${id}-${item.id}`}>{item.name[language]}</span>
          </li>
        ))}
      </ul>
      <p>
        <button type="button" className="btn btn-quiet" style={TARGET} aria-expanded={open} aria-controls={`${id}-more`} onClick={() => setOpen((value) => !value)}>
          {more}
        </button>
      </p>
      <div id={`${id}-more`}>
        {open ? (
          <>
            <p>{note}</p>
            <ul>
              {EMERGENCY_CONTACTS.map((item) => (
                <li key={item.id}>
                  {item.contact}
                  {". "}
                  {item.name[language]}
                  {". "}
                  {item.detail[language]}
                  {item.url ? (
                    <>
                      {" "}
                      <a href={item.url} style={TARGET}>{item.url}</a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </section>
  );
}
