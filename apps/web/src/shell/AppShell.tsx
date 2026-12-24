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
import { useCompactNav } from "./useCompactNav.ts";
import { EmergencyContacts } from "./EmergencyContacts.tsx";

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
  // Near me and Rules follow Help: the keyboard path from a page's content round to Help is held to a
  // fixed number of Tab presses (e2e/release.spec.ts), and a link placed before Help would lengthen it.
  ["/near", "nav.near", false],
  ["/rules", "nav.rules", false],
  ["/settings", "nav.settings", false],
  ["/offline", "nav.offline", false],
  ["/data-status", "nav.data", false],
  ["/about", "nav.about", false],
] as const;

/** On a phone these stay on screen; the rest sit behind the "All sections" button. Wider screens show every link. */
const ALWAYS_SHOWN = new Set<string>(["/", "/places", "/map", "/journey", "/finders"]);
const FIRST_EXTRA = LINKS.findIndex(([to]) => !ALWAYS_SHOWN.has(to));

/** Same rule NavLink uses for aria-current, so the section you are on is never collapsed away. */
function isCurrent(pathname: string, to: string, end: boolean): boolean {
  if (pathname === to) return true;
  return !end && pathname.startsWith(to.endsWith("/") ? to : `${to}/`);
}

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
  const previousPath = useRef<string | null>(null);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const compactNav = useCompactNav();
  const toggleRef = useRef<HTMLButtonElement>(null);
  useApplyPreferences(profile, language);

  // Choosing a section, or widening the window, closes the phone list again.
  useEffect(() => { setSectionsOpen(false); }, [location.pathname, compactNav]);

  // While the phone list is open, Escape inside the navigation closes it and
  // returns focus to the button that opened it.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!compactNav || !sectionsOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!(event.target instanceof Node) || !navRef.current?.contains(event.target)) return;
      event.preventDefault();
      setSectionsOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [compactNav, sectionsOpen]);

  useEffect(() => {
    const from = previousPath.current;
    previousPath.current = location.pathname;
    if (skipRouteFocus.current) {
      skipRouteFocus.current = false;
      return;
    }
    // /data and /tools replace the address with /data-status and /more. That
    // arrival is a new page: keep focus at the top so the skip link is first.
    if (from === "/data" || from === "/tools" || from === "/data/" || from === "/tools/") {
      window.scrollTo(0, 0);
      const active = document.activeElement;
      if (active instanceof HTMLElement) active.blur();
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
        <nav ref={navRef} aria-label={t("nav.primary")}>
          {/* Wide screens list every section and have no toggle. On a phone the
              toggle follows the five main sections, and the other sections are
              added to the list only while it is open (the current one always
              stays), so keyboard order matches what is on screen. */}
          <ul className="nav-list" id="nav-sections">
            {LINKS.map(([to, key, end], index) => {
              const shown = !compactNav || sectionsOpen || ALWAYS_SHOWN.has(to) || isCurrent(location.pathname, to, end);
              return (
                <Fragment key={to}>
                  {compactNav && index === FIRST_EXTRA ? (
                    <li className="nav-toggle-item">
                      <button ref={toggleRef} type="button" className="nav-link nav-toggle" aria-expanded={sectionsOpen} aria-controls="nav-sections" onClick={() => setSectionsOpen((open) => !open)}>
                        {t("nav.allSections")}
                      </button>
                    </li>
                  ) : null}
                  {shown ? (
                    <li>
                      <NavLink to={to} end={end} className="nav-link" onFocus={() => preloadRoute(to)} onPointerEnter={() => preloadRoute(to)}>{t(key)}</NavLink>
                    </li>
                  ) : null}
                </Fragment>
              );
            })}
          </ul>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="site-main">
        {language === "fr" ? <p className="translation-note" role="note">{t("language.provisional")}</p> : null}
        <p className="prototype-banner" role="note">{t("prototypeBanner")}</p>
        <EmergencyContacts language={language} />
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
          <Link className="text-link" to="/privacy">{t("footer.privacyPage")}</Link>
          {" · "}
          <Link className="text-link" to="/accessibility">{t("footer.accessibility")}</Link>
          {" · "}
          <Link className="text-link" to="/sources">{t("footer.sources")}</Link>
          {" · "}
          <Link className="text-link" to="/profile">{t("footer.privacy")}</Link>
        </p>
        <p>{t("noEndorsement")}</p>
      </footer>
    </>
  );
}
