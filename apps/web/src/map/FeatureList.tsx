import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export type ListFeature = {
  id: string;
  name: string;
  statusCode: "yes" | "no" | "unknown" | "conflict";
  closure?: "closed" | "construction" | null;
  status: string;
  source: string;
  licence: string;
  retrievedAt: string;
  retrievedOn: string;
  tier: string;
  /** Show the OpenStreetMap credit once. The page footer also links to it. */
  osmCredit: boolean;
};

/** How many places the list draws at once. The rest stay one page away. */
export const MAP_PAGE_SIZE = 40;

function colon(locale: string): string {
  return locale === "fr" ? "\u00A0:" : ":";
}

function shown(value: string, unknownLabel: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toUpperCase() === "UNKNOWN") return unknownLabel;
  return trimmed;
}

export function FeatureList({
  features,
  locale,
  selectedId,
  onSelect,
  listId,
}: {
  features: ListFeature[];
  locale: "en" | "fr";
  selectedId: string | null;
  onSelect: (id: string) => void;
  listId: string;
}) {
  const { t } = useTranslation();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const [page, setPage] = useState(0);
  const [focusPage, setFocusPage] = useState(false);
  const mark = colon(locale);
  const unknown = t("map.unknown");
  const pages = Math.max(1, Math.ceil(features.length / MAP_PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * MAP_PAGE_SIZE;
  const visible = features.slice(start, start + MAP_PAGE_SIZE);

  useEffect(() => {
    setPage(0);
  }, [features]);
  useEffect(() => {
    if (!focusPage) return;
    setFocusPage(false);
    document.getElementById(listId)?.focus();
  }, [page, focusPage, listId]);

  useEffect(() => {
    if (!selectedId) return;
    const index = features.findIndex((feature) => feature.id === selectedId);
    if (index >= 0) setPage(Math.floor(index / MAP_PAGE_SIZE));
  }, [selectedId, features]);

  function move(next: number) {
    const count = visible.length;
    if (count === 0) return;
    const index = ((next % count) + count) % count;
    const feature = visible[index];
    const button = buttons.current[index];
    if (!feature || !button) return;
    onSelect(feature.id);
    button.focus();
  }

  if (features.length === 0) {
    return (
      <p id={listId} tabIndex={-1}>
        {t("map.empty")}
      </p>
    );
  }

  return (
    <div className="stack">
      <p role="status">
        {t("map.pageStatus", { from: start + 1, to: start + visible.length, total: features.length })}
      </p>
      <ul id={listId} className="feature-list" aria-label={t("map.list")} tabIndex={-1}>
        {visible.map((feature, index) => {
          const selected = feature.id === selectedId;
          const selectedOnPage = visible.some((item) => item.id === selectedId);
          return (
            <li key={feature.id}>
              <button
                type="button"
                ref={(node) => {
                  buttons.current[index] = node;
                }}
                tabIndex={selected || (!selectedOnPage && index === 0) ? 0 : -1}
                aria-current={selected ? "true" : undefined}
                onClick={() => onSelect(feature.id)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    move(index + 1);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    move(index - 1);
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    move(0);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    move(visible.length - 1);
                  }
                }}
              >
                {feature.closure ? <span className="feature-closure">{t(`map.closure.${feature.closure}`)}. </span> : null}
                <span className="feature-name">{feature.name}</span>
                <span className={`status status-${feature.statusCode}`}>{feature.status}</span>
                <span className="feature-detail">
                  {t("map.source")}{mark} {shown(feature.source, unknown)}. {t("map.licence")}{mark} {shown(feature.licence, unknown)}.{" "}
                  {feature.osmCredit ? `${t("map.attribution")}. ` : ""}
                  {t("map.retrieved")}{mark} {shown(feature.retrievedOn || feature.retrievedAt, unknown)}.{" "}
                  {t("map.tier")}{mark} {shown(feature.tier, unknown)}. {feature.status}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {pages > 1 ? (
        <div className="button-row" role="group" aria-label={t("map.pages")}>
          <button type="button" disabled={safePage === 0} onClick={() => { setFocusPage(true); setPage(safePage - 1); }}>{t("map.previous")}</button>
          <button type="button" disabled={safePage >= pages - 1} onClick={() => { setFocusPage(true); setPage(safePage + 1); }}>{t("map.next")}</button>
        </div>
      ) : null}
    </div>
  );
}
