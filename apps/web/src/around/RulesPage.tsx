import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "../shell/useDocumentTitle.ts";
import { RULE_GROUPS, RULES, type RuleGroup } from "./rules.ts";
import { tell, type Locale, type WordKey } from "./words.ts";

const TARGET = { minHeight: 44, display: "inline-flex", alignItems: "center" } as const;
const GROUP_HEADING: Record<RuleGroup, WordKey> = { province: "rulesProvince", city: "rulesCity", report: "rulesReport" };

/** Rules for getting around: each item is a short reading of one official page, with its link and read date. */
export function RulesPage() {
  const { i18n } = useTranslation();
  const locale: Locale = i18n.language.startsWith("fr") ? "fr" : "en";
  useDocumentTitle(tell(locale, "rulesTitle"));
  return (
    <div className="stack">
      <h1>{tell(locale, "rulesTitle")}</h1>
      <p className="lead">{tell(locale, "rulesLead")}</p>
      <p className="callout" role="note">{tell(locale, "rulesNotice")}</p>
      <p className="fine-print">{tell(locale, "rulesScope")}</p>
      <nav aria-labelledby="rules-jump">
        <h2 id="rules-jump">{tell(locale, "rulesJump")}</h2>
        <ul className="nearby-list">
          {RULE_GROUPS.map((group) => (
            <li key={group}><a href={`#rules-${group}`} style={TARGET}>{tell(locale, GROUP_HEADING[group])}</a></li>
          ))}
        </ul>
      </nav>
      {RULE_GROUPS.map((group) => (
        <section key={group} className="stack" aria-labelledby={`rules-${group}`}>
          <h2 id={`rules-${group}`} tabIndex={-1}>{tell(locale, GROUP_HEADING[group])}</h2>
          {RULES.filter((rule) => rule.group === group).map((rule) => (
            <article key={rule.id} className="panel stack" aria-labelledby={`rule-${rule.id}`}>
              <h3 id={`rule-${rule.id}`}>{rule.title[locale]}</h3>
              <ul>
                {rule.points[locale].map((point) => <li key={point}>{point}</li>)}
              </ul>
              <p className="result-note">
                <a href={rule.source.url} target="_blank" rel="noopener noreferrer" style={TARGET}>{tell(locale, "ruleSource", { name: rule.source.name[locale] })}</a>
                {" "}
                {tell(locale, "ruleRead", { date: rule.readOn })}
              </p>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
