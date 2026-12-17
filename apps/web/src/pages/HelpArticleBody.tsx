import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { HelpArticleRecord } from "@access/help";
import { httpsHref } from "../places/plainText.ts";

type Phase = "loading" | "ready" | "withheld" | "missing" | "failed";

/**
 * Readable help articles. Unreviewed safety articles stay hidden.
 * Approved general articles show their English and French bodies.
 */
export function HelpArticleBody({ id, locale }: { id?: string; locale: "en" | "fr" }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState(0);
  const [articles, setArticles] = useState<readonly HelpArticleRecord[]>([]);
  const [selected, setSelected] = useState<HelpArticleRecord | null>(null);

  useEffect(() => {
    let active = true;
    setPhase("loading");
    void import("@access/help").then(
      (mod) => {
        if (!active) return;
        const visible = mod.publicHelpArticles(mod.ALL_HELP_ARTICLES);
        setArticles(visible);
        if (!id) {
          setSelected(null);
          setPhase("ready");
          return;
        }
        const found = mod.ALL_HELP_ARTICLES.find((article) => article.id === id) ?? null;
        if (!found) {
          setSelected(null);
          setPhase("missing");
          return;
        }
        if (!mod.isPublicHelpArticle(found)) {
          setSelected(null);
          setPhase("withheld");
          return;
        }
        setSelected(found);
        setPhase("ready");
      },
      () => { if (active) setPhase("failed"); },
    );
    return () => { active = false; };
  }, [id, attempt]);

  const copy = locale === "fr"
    ? {
        list: "Articles",
        withheld: "Cet article de sécurité n’est pas publié. Il reste caché tant qu’il n’est pas revu.",
        missing: "Cet article n’est pas dans l’aide.",
        failed: "Les articles d’aide n’ont pas pu être chargés.",
        retry: "Réessayer",
        loading: "Chargement des articles…",
      }
    : {
        list: "Articles",
        withheld: "This safety article is not published. It stays hidden until it has been reviewed.",
        missing: "This article is not in Help.",
        failed: "Help articles could not be loaded.",
        retry: "Try again",
        loading: "Loading articles…",
      };

  return (
    <section className="stack" aria-labelledby="help-article-bodies">
      <h2 id="help-article-bodies">{copy.list}</h2>
      {phase === "loading" ? <p role="status">{copy.loading}</p> : null}
      {phase === "failed" ? (
        <div className="stack">
          <p role="status">{copy.failed}</p>
          <button type="button" style={{ minHeight: 44 }} onClick={() => setAttempt((count) => count + 1)}>{copy.retry}</button>
        </div>
      ) : null}
      {phase === "withheld" ? <p role="status">{copy.withheld}</p> : null}
      {phase === "missing" ? <p role="status">{copy.missing}</p> : null}
      {phase === "ready" && articles.length > 0 ? (
        <ul className="stack">
          {articles.map((article) => (
            <li key={article.id}>
              <Link to={`/help/${encodeURIComponent(article.id)}`} style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                {article[locale].title}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {selected ? <ArticleText article={selected} locale={locale} /> : null}
    </section>
  );
}

function ArticleText({ article, locale }: { article: HelpArticleRecord; locale: "en" | "fr" }) {
  const body = article[locale];
  return (
    <article className="stack" lang={locale}>
      <h3>{body.title}</h3>
      <p>{body.summary}</p>
      {body.sections.map((section) => (
        <section key={section.heading} className="stack">
          <h4>{section.heading}</h4>
          {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </section>
      ))}
      <ul>
        {article.sources.flatMap((source) => {
          const href = httpsHref(source.url);
          if (!href) return [];
          const label = source.title[locale] || source.title.en;
          return [<li key={href}><a href={href}>{label}</a></li>];
        })}
      </ul>
    </article>
  );
}
