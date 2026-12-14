import { Component, Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { SHELL_CONTRACT_VERSION } from "@access/shared";
import { skipLinkLabel } from "../a11y/index.ts";
import { BUILD_ID } from "../buildInfo.ts";
import { preloadRoute } from "../perf/routeChunks.ts";
import { useProfileState } from "../profile/ProfileProvider.tsx";
import { ErrorActions } from "./ErrorActions.tsx";
import { UpdatePrompt } from "./UpdatePrompt.tsx";
import { useApplyPreferences } from "./useApplyPreferences.ts";
import { useOnline } from "./useOnline.ts";

const LINKS = [
  ["/", "nav.home", true],
  ["/places", "nav.places", false],
  ["/map", "nav.map", false],
  ["/journey", "nav.journey", false],
  ["/finders", "nav.finders", false],
  ["/navigator", "nav.navigator", false],
  ["/games", "nav.games", false],
  ["/more", "nav.more", false],
  ["/help", "nav.help", false],
  ["/settings", "nav.settings", false],
  ["/offline", "nav.offline", false],
  ["/data-status", "nav.data", false],
  ["/about", "nav.about", false],
] as const;

/** On a phone these stay on screen; the rest sit behind the "All sections" button. Wider screens show every link. */
const ALWAYS_SHOWN = new Set<string>(["/", "/places", "/map", "/journey", "/finders"]);
const FIRST_EXTRA = LINKS.findIndex(([to]) => !ALWAYS_SHOWN.has(to));

function ShellError({ reset }: { reset: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="stack">
      <h1>{t("error.title")}</h1>
      <p>{t("error.body")}</p>
      <ErrorActions state="renderFailed" onRetry={reset} onNavigate={reset} />
    </div>
  );
}

class Boundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) return <ShellError reset={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}

export function AppShell() {
  const { t, i18n } = useTranslation();
  const { profile, setLanguage } = useProfileState();
  const online = useOnline();
  const location = useLocation();
  const language = i18n.language.startsWith("fr") ? "fr" : "en";
  const skipRouteFocus = useRef(true);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  useApplyPreferences(profile, language);

  // Choosing a section closes the phone list again.
  useEffect(() => { setSectionsOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (skipRouteFocus.current) {
      skipRouteFocus.current = false;
      return;
    }
    const main = document.getElementById("main");
    if (!(main instanceof HTMLElement)) return;

    const focusHeading = (): boolean => {
      const heading = main.querySelector("h1");
      if (heading instanceof HTMLElement) {
        heading.tabIndex = -1;
        heading.focus();
        return true;
      }
      return false;
    };

    // Lazy routes first render a Suspense status with no h1. Wait for the
    // heading, then move focus, so keyboard users land on the new page title.
    if (focusHeading()) return;
    const observer = new MutationObserver(() => {
      if (focusHeading()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [location.pathname]);

  return (
    <>
      <a className="a11y-skip-link" href="#main">{skipLinkLabel(language)}</a>
      <header className="site-header">
        <div className="header-bar">
          <Link className="app-mark" to="/">{t("appName")}</Link>
          <div className="language-switch" role="group" aria-label={t("language.label")}>
            <button type="button" className="lang-button" lang="en" aria-pressed={language === "en"} onClick={() => void setLanguage("en")}>
              {t("language.english")}
            </button>
            <button type="button" className="lang-button" lang="fr" aria-pressed={language === "fr"} onClick={() => void setLanguage("fr")}>
              {t("language.french")}
            </button>
          </div>
        </div>
        <nav aria-label={t("nav.primary")}>
          <ul className="nav-list" id="nav-sections" data-open={sectionsOpen ? "true" : "false"}>
            {LINKS.map(([to, key, end], index) => (
              <Fragment key={to}>
                {index === FIRST_EXTRA ? (
                  <li className="nav-toggle-item">
                    <button type="button" className="nav-link nav-toggle" aria-expanded={sectionsOpen} aria-controls="nav-sections" onClick={() => setSectionsOpen((open) => !open)}>
                      {t("nav.allSections")}
                    </button>
                  </li>
                ) : null}
                <li className={ALWAYS_SHOWN.has(to) ? undefined : "nav-extra"}>
                  <NavLink to={to} end={end} className="nav-link" onFocus={() => preloadRoute(to)} onPointerEnter={() => preloadRoute(to)}>{t(key)}</NavLink>
                </li>
              </Fragment>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="site-main">
        {language === "fr" ? <p className="translation-note" role="note">{t("language.provisional")}</p> : null}
        <p className="prototype-banner" role="note">{t("prototypeBanner")}</p>
        <UpdatePrompt />
        <Boundary resetKey={location.pathname}>
          <Outlet />
        </Boundary>
      </main>
      <footer className="site-footer">
        <p>{t("footer.prototype")}</p>
        <p>
          <span data-build-id={BUILD_ID}>{t("footer.build", { id: BUILD_ID })}</span>
          {" · "}
          <span>{t("footer.contract", { version: SHELL_CONTRACT_VERSION })}</span>
          {" · "}
          <span role="status">{online ? t("footer.online") : t("footer.offline")}</span>
        </p>
        <p>
          <Link className="text-link" to="/help">{t("footer.help")}</Link>
          {" · "}
          <Link className="text-link" to="/profile">{t("footer.privacy")}</Link>
        </p>
        <p>{t("noEndorsement")}</p>
      </footer>
    </>
  );
}
