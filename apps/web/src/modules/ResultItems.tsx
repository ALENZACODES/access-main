import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ModuleId, ModuleResult, Provenance } from "@access/shared";
import { httpsHref } from "../places/plainText.ts";

const PAGE_SIZE = 40;

type Locale = "en" | "fr";

export interface ItemView {
  key: string;
  label: string;
  /** Set when the label is in a language other than the screen's. */
  lang?: Locale;
  source: string | null;
  licence: string | null;
  date: string | null;
  tier: string | null;
  href?: string;
}

/** Lane message keys are not shell strings. The shell chooses its own sentence for each state. The linked-records sentence is only used when the list is not empty. */
export function statusKey(result: ModuleResult<unknown>): string {
  if (result.availability === "ready") {
    // The journey adapter names its own state (awaiting, no position, area not covered, planned); see lane-adapters.ts.
    if (result.moduleId === "journey" && /^journey\.[a-zA-Z]+$/.test(result.messageKey)) return result.messageKey;
    if (result.items.length === 0) {
      return result.messageKey === "finder.shell.noMatches" ? "modules.noMatches" : "modules.empty";
    }
    // A game has no source, licence, date or tier, so the records sentence would not be true for it.
    return result.moduleId === "games" ? "modules.gamesReady" : "modules.ready";
  }
  if (result.availability === "stub") return "modules.unavailable";
  return result.messageKey === "modules.contractError" ? "modules.contractError" : "modules.error";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, locale: Locale): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (isRecord(value) && typeof value[locale] === "string" && (value[locale] as string).trim()) return value[locale] as string;
  return null;
}

function fromProvenance(provenance: Provenance): Pick<ItemView, "source" | "licence" | "date" | "tier"> {
  return {
    source: provenance.source_name,
    licence: provenance.licence,
    date: provenance.source_date.slice(0, 10),
    tier: String(provenance.tier),
  };
}

/** Use the record's own tier. A missing or UNKNOWN value stays unknown and is not invented. */
function recordTier(item: Record<string, unknown>): string {
  const direct = item.tier;
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  if (typeof direct === "number" && Number.isFinite(direct)) return String(direct);
  const provenance = isRecord(item.provenance) ? item.provenance : null;
  const fromProvenanceTier = provenance?.tier;
  if (typeof fromProvenanceTier === "string" && fromProvenanceTier.trim()) return fromProvenanceTier.trim();
  if (typeof fromProvenanceTier === "number" && Number.isFinite(fromProvenanceTier)) return String(fromProvenanceTier);
  return "UNKNOWN";
}

/**
 * Turns a checked lane item into what the screen lists. The shell only gets
 * here after `guardModules` has accepted the result, so provenance is present
 * where the contract requires it. Nothing is filled in: a licence of UNKNOWN
 * is shown as Unknown.
 */
export function toItemView(id: ModuleId, item: unknown, locale: Locale, index: number): ItemView | null {
  if (!isRecord(item)) return null;
  const key = typeof item.id === "string" ? item.id : `item-${index}`;
  if (id === "navigator") {
    const label = text(item.name, locale);
    if (!label) return null;
    const page = locale === "fr" ? httpsHref(typeof item.frenchOfficialUrl === "string" ? item.frenchOfficialUrl : null) : null;
    return {
      key,
      label,
      source: text(item.sourceName, locale),
      licence: text(item.licenceNote, locale),
      date: text(item.retrievedOn, locale),
      tier: recordTier(item),
      href: page ?? httpsHref(typeof item.officialUrl === "string" ? item.officialUrl : undefined) ?? undefined,
    };
  }
  const label = text(item.name, locale) ?? text(item.title, locale) ?? text(item.summary, locale);
  if (!label) return null;
  const lang = item.locale === "en" || item.locale === "fr" ? (item.locale as Locale) : undefined;
  const meta = isRecord(item.provenance)
    ? fromProvenance(item.provenance as unknown as Provenance)
    : { source: null, licence: null, date: null, tier: null };
  const href = id === "games" ? `/more/games#${encodeURIComponent(key)}` : undefined;
  return { key, label, ...(lang && lang !== locale ? { lang } : {}), ...meta, ...(href ? { href } : {}) };
}

export function ResultItems({ id, items }: { id: ModuleId; items: readonly unknown[] }) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language.startsWith("fr") ? "fr" : "en";
  const views = items
    .map((item, index) => toItemView(id, item, locale, index))
    .filter((view): view is ItemView => view !== null);
  const [page, setPage] = useState(0);
  const [focusPage, setFocusPage] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => { setPage(0); }, [items]);
  useEffect(() => {
    if (!focusPage) return;
    setFocusPage(false);
    listRef.current?.focus();
  }, [page, focusPage]);
  const turn = (next: number) => {
    setFocusPage(true);
    setPage(next);
  };
  if (views.length === 0) return null;
  const pages = Math.max(1, Math.ceil(views.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * PAGE_SIZE;
  const shown = views.slice(start, start + PAGE_SIZE);
  const unknown = (value: string | null) => (value && value.toUpperCase() !== "UNKNOWN" ? value : t("modules.unknownValue"));
  return (
    <div className="stack">
    {pages > 1 ? <p role="status">{t("map.pageStatus", { from: start + 1, to: start + shown.length, total: views.length })}</p> : null}
    <ul className="stack result-items" ref={listRef} tabIndex={-1}>
      {shown.map((view) => (
        <li key={view.key}>
          {id === "finders" ? (
            <p className="result-name">
              <Link to={`/places/${encodeURIComponent(view.key)}`} style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                <span lang={view.lang}>{view.label}</span>
              </Link>
            </p>
          ) : (
            <p className="result-name" lang={view.lang}>{view.label}</p>
          )}
          {view.tier !== null ? (
            <dl className="result-meta">
              <div>
                <dt>{t("modules.itemSource")}</dt>
                <dd>{unknown(view.source)}</dd>
              </div>
              <div>
                <dt>{t("modules.itemLicence")}</dt>
                <dd>{unknown(view.licence)}</dd>
              </div>
              <div>
                <dt>{t("modules.itemDate")}</dt>
                <dd>{unknown(view.date)}</dd>
              </div>
              <div>
                <dt>{t("modules.itemTier")}</dt>
                <dd>{view.tier.toUpperCase() === "UNKNOWN" ? t("modules.unknownValue") : t("modules.itemTierValue", { tier: view.tier.replace(/^(tier|niveau)\s+/i, "") })}</dd>
              </div>
            </dl>
          ) : null}
          {view.href ? (
            <p>{view.href.startsWith("/")
              ? <Link to={view.href} style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{t("modules.play")}</Link>
              : <a href={view.href} target="_blank" rel="noopener noreferrer">{t("modules.officialPage")}</a>}
            </p>
          ) : null}
          {view.lang ? <p className="result-note">{t(view.lang === "en" ? "modules.inEnglish" : "modules.inFrench")}</p> : null}
        </li>
      ))}
    </ul>
    {pages > 1 ? (
      <div className="button-row">
        <button type="button" disabled={safePage === 0} onClick={() => turn(safePage - 1)}>{t("map.previous")}</button>
        <button type="button" disabled={safePage >= pages - 1} onClick={() => turn(safePage + 1)}>{t("map.next")}</button>
      </div>
    ) : null}
    </div>
  );
}
