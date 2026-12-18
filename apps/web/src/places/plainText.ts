/** Drop markup. Inner text stays. A value with no tags is unchanged. */
export function stripMarkup(value: string): string {
  const stripped = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);|&apos;/gi, "'");
  return stripped.replace(/\s+/g, " ").trim();
}

const CONSTRUCTION = /\b(?:under construction|construction|reconstruction|en travaux|chantier)\b/i;
const CLOSURE = /\b(?:clos(?:ed|ure|ing)|shut down|not open|temporarily unavailable|ferm(?:é|e|ée|es|ées)|fermeture)\b/i;

/** Closure or construction stated in a description. Construction wins when both appear. */
export function closureNotice(value: string): "closed" | "construction" | null {
  const text = stripMarkup(value);
  if (CONSTRUCTION.test(text)) return "construction";
  if (CLOSURE.test(text)) return "closed";
  return null;
}

/** An https address with no login. Anything else is not shown as a link. */
export function httpsHref(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}
