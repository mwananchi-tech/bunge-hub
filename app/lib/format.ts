/**
 * Dates, counts and plurals, formatted the same everywhere.
 *
 * Pages render twice: on the Worker, whose locale is en-US and whose clock is
 * UTC, and again in the reader's browser, with their own locale and time zone.
 * `toLocaleString()` with no arguments formats differently in each (12,345 vs
 * 12.345; a date late at night falls on different days), so React's hydration
 * then mismatches. Every format here pins the locale and the time zone, so
 * both sides print the same text. Use these, never a bare toLocale*String.
 */

const LOCALE = "en-KE";
/** Parliament's dates are Kenyan dates, whoever is reading. */
const TIME_ZONE = "Africa/Nairobi";

const DATE_STYLES = {
  /** 3 Dec 2026 */
  short: { day: "numeric", month: "short", year: "numeric" },
  /** 3 December 2026 */
  long: { day: "numeric", month: "long", year: "numeric" },
  /** Thursday, 3 December 2026 */
  full: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
  /** December 2026 */
  month: { month: "long", year: "numeric" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof DATE_STYLES;

const dateFormats = new Map<DateStyle, Intl.DateTimeFormat>();

/** A date as Kenyan readers write it, in one of the house styles. */
export function formatDate(value: Date | string, style: DateStyle = "short"): string {
  let format = dateFormats.get(style);
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE, { ...DATE_STYLES[style], timeZone: TIME_ZONE });
    dateFormats.set(style, format);
  }
  return format.format(new Date(value));
}

/** Today's date in Nairobi as YYYY-MM-DD, for comparing with date columns. */
export function todayInKenya(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}

const countFormat = new Intl.NumberFormat(LOCALE);

/** A count with thousands separators: 12,345. Accepts the strings Postgres
 *  returns for bigint counts. */
export function formatCount(n: number | string | bigint): string {
  return countFormat.format(Number(n));
}

/** A count and its noun: "1 speech", "12,345 speeches". */
export function plural(n: number, one: string, many: string): string {
  return `${formatCount(n)} ${n === 1 ? one : many}`;
}
