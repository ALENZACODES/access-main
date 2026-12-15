import { useEffect, useState } from "react";

/**
 * Phone width for the navigation, in CSS pixels: 40rem at the default 16px,
 * the same width as the phone rules in theme.css.
 */
export const COMPACT_NAV_MAX_WIDTH = 640;

function isCompact(): boolean {
  return typeof window !== "undefined" && window.innerWidth <= COMPACT_NAV_MAX_WIDTH;
}

/**
 * True on phone widths. The shell uses it to leave the extra sections out of
 * the page until the person opens them, instead of hiding them with CSS, so a
 * collapsed list has no zero-size links and wide screens have no toggle.
 *
 * It reads the page's own layout width only. It asks the browser no display
 * question (the privacy register allows two, contrast and reduced motion), and
 * the width is never stored or sent.
 */
export function useCompactNav(): boolean {
  const [compact, setCompact] = useState(isCompact);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setCompact(isCompact());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return compact;
}
