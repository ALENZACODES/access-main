/** Opening hours in plain words. Unparsed source text is left unchanged. */

const OSM_DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

const DAY_INDEX: Record<string, number> = {
  mo: 0, tu: 1, we: 2, th: 3, fr: 4, sa: 5, su: 6,
  mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6,
  monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6,
};

const DAY_NAME = {
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  fr: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
} as const;

type Locale = "en" | "fr";

function dayName(index: number, locale: Locale): string {
  return DAY_NAME[locale][index] ?? "";
}

function daysPhrase(indexes: number[], locale: Locale): string | null {
  if (indexes.length === 0 || indexes.some((index) => index < 0 || index > 6)) return null;
  const unique = [...new Set(indexes)].sort((a, b) => a - b);
  const contiguous = unique.every((day, index) => index === 0 || day === unique[index - 1]! + 1);
  if (unique.length === 7) return locale === "fr" ? "tous les jours" : "every day";
  if (contiguous && unique.length > 1) {
    const from = dayName(unique[0]!, locale);
    const to = dayName(unique[unique.length - 1]!, locale);
    return locale === "fr" ? `${from} à ${to}` : `${from} to ${to}`;
  }
  return unique.map((day) => dayName(day, locale)).join(", ");
}

function clock(hours: number, minutes: number, locale: Locale): string | null {
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  if (locale === "fr") return minutes === 0 ? `${hours} h` : `${hours} h ${String(minutes).padStart(2, "0")}`;
  const suffix = hours < 12 ? "a.m." : "p.m.";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  const minuteText = minutes === 0 ? "" : `:${String(minutes).padStart(2, "0")}`;
  return `${hour12}${minuteText} ${suffix}`;
}

function rangePhrase(start: string, end: string, locale: Locale): string | null {
  const open = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(start);
  const close = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(end);
  if (!open || !close) return null;
  const from = clock(Number(open[1]), Number(open[2]), locale);
  const to = clock(Number(close[1]), Number(close[2]), locale);
  if (!from || !to) return null;
  return locale === "fr" ? `${from} à ${to}` : `${from} to ${to}`;
}

function osmDays(token: string): number[] | null {
  const parts = token.split(",");
  const indexes: number[] = [];
  for (const part of parts) {
    const range = /^([A-Za-z]{2})(?:-([A-Za-z]{2}))?$/.exec(part.trim());
    if (!range) return null;
    const from = OSM_DAYS.indexOf(range[1] as (typeof OSM_DAYS)[number]);
    const to = range[2] ? OSM_DAYS.indexOf(range[2] as (typeof OSM_DAYS)[number]) : from;
    if (from < 0 || to < from) return null;
    for (let day = from; day <= to; day += 1) indexes.push(day);
  }
  return indexes;
}

function formatRule(days: number[], start: string, end: string, locale: Locale): string | null {
  const when = daysPhrase(days, locale);
  const hours = rangePhrase(start, end, locale);
  if (!when || !hours) return null;
  return `${when}, ${hours}`;
}

function formatOsm(text: string, locale: Locale): string | null {
  const trimmed = text.trim();
  if (/^24\/7$/.test(trimmed)) return locale === "fr" ? "tous les jours, toute la journée" : "every day, all day";
  const rules = trimmed.split(/\s*;\s*/);
  const lines: string[] = [];
  for (const rule of rules) {
    const match = /^([A-Za-z]{2}(?:-[A-Za-z]{2})?(?:,[A-Za-z]{2}(?:-[A-Za-z]{2})?)*)\s+([0-2]\d:[0-5]\d)-([0-2]\d:[0-5]\d)$/.exec(rule.trim());
    if (!match) return null;
    const days = osmDays(match[1] ?? "");
    if (!days) return null;
    const line = formatRule(days, match[2] ?? "", match[3] ?? "", locale);
    if (!line) return null;
    lines.push(line);
  }
  return lines.join(". ");
}

function englishDay(word: string): number | null {
  const index = DAY_INDEX[word.toLowerCase().replace(/\./g, "")];
  return index === undefined ? null : index;
}

function englishClock(hourText: string, minuteText: string | undefined, suffix: string): string | null {
  let hours = Number(hourText);
  const minutes = minuteText ? Number(minuteText) : 0;
  if (!Number.isInteger(hours) || hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
  const pm = /^p\.?m\.?$/i.test(suffix);
  if (!pm && !/^a\.?m\.?$/i.test(suffix)) return null;
  if (hours === 12) hours = pm ? 12 : 0;
  else if (pm) hours += 12;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatEnglishProse(text: string, locale: Locale): string | null {
  const match = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:\s+to\s+(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun))?,?\s+(\d{1,2})(?::(\d{2}))?\s*([ap]\.m\.)\s+to\s+(\d{1,2})(?::(\d{2}))?\s*([ap]\.m\.)$/i.exec(text.trim());
  if (!match) return null;
  const fromDay = englishDay(match[1] ?? "");
  const toDay = match[2] ? englishDay(match[2]) : fromDay;
  if (fromDay === null || toDay === null || toDay < fromDay) return null;
  const days: number[] = [];
  for (let day = fromDay; day <= toDay; day += 1) days.push(day);
  const start = englishClock(match[3] ?? "", match[4], match[5] ?? "");
  const end = englishClock(match[6] ?? "", match[7], match[8] ?? "");
  if (!start || !end) return null;
  return formatRule(days, start, end, locale);
}

/** A readable hour string, or null when the source text is not a form this app can read. */
export function formatOpeningHours(value: string, locale: Locale): string | null {
  const text = value.trim();
  if (!text || text.toUpperCase() === "UNKNOWN") return null;
  return formatOsm(text, locale) ?? formatEnglishProse(text, locale);
}
