import { Link } from "react-router-dom";
import type { PackRecord } from "@access/shared";
import { pointOf } from "../places/placeFacts.ts";
import { geoUri } from "../states/geo.ts";
import { outsideLinks } from "./outsideLinks.ts";
import { placeSentence } from "./placeSentence.ts";
import { tell, type Locale } from "./words.ts";

const TARGET = { minHeight: 44, display: "inline-flex", alignItems: "center" } as const;

/**
 * The top of a place page: the record in two or three plain sentences, then links that show the place
 * and lead to it. The links are ordinary links. Nothing is requested from another service until the
 * person follows one, and each carries the place's recorded position, never the person's.
 */
export function PlaceOutside({ record, locale }: { record: PackRecord; locale: Locale }) {
  const summary = placeSentence(record, locale);
  const point = pointOf(record);
  const links = point ? outsideLinks(point) : [];

  return (
    <div className="stack">
      <section className="panel stack" aria-labelledby="place-in-short">
        <h2 id="place-in-short">{tell(locale, "sentenceHeading")}</h2>
        <p>{summary.lines.join(" ")}</p>
      </section>
      <section className="stack place-section" aria-labelledby="place-outside">
        <h2 id="place-outside">{tell(locale, "outsideHeading")}</h2>
        {!point ? <p>{tell(locale, "outsideNoPoint")}</p> : (
          <>
            <ul className="nearby-list">
              <li><Link to="/near" state={{ place: record.id }} style={TARGET}>{tell(locale, "linkNear")}</Link></li>
              {links.map((link) => (
                <li key={link.id}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" style={TARGET}>{tell(locale, link.label)}</a>
                </li>
              ))}
              <li><a href={geoUri(point)} style={TARGET}>{tell(locale, "linkMapsApp")}</a></li>
            </ul>
            <p className="fine-print">{tell(locale, "outsideNote")}</p>
          </>
        )}
      </section>
    </div>
  );
}
