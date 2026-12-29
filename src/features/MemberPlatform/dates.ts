import type { PlatformLanguage } from "./MemberLanguage";

const locales: Record<PlatformLanguage, string> = { en: "en-GB", nb: "nb-NO" };

function formatters(options: Intl.DateTimeFormatOptions) {
  const create = (language: PlatformLanguage) => new Intl.DateTimeFormat(locales[language], { ...options, timeZone: "Europe/Oslo" });
  return { en: create("en"), nb: create("nb") };
}

const day = formatters({ day: "numeric", month: "short", year: "numeric" });
const shortDay = formatters({ day: "numeric", month: "short" });
const dayTime = formatters({ dateStyle: "medium", timeStyle: "short" });
const time = formatters({ timeStyle: "short" });

function format(formatter: Record<PlatformLanguage, Intl.DateTimeFormat>, value: string, language: PlatformLanguage) {
  // Noon keeps a calendar date on the same day in Oslo.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? value : formatter[language].format(date);
}

/** 20 Oct 2026. Accepts a calendar date or a timestamp, shown in Oslo time. */
export const dateLabel = (value: string, language: PlatformLanguage = "en") => format(day, value, language);
/** 20 Oct, for places where the year is clear or shown in a tooltip. */
export const shortDateLabel = (value: string, language: PlatformLanguage = "en") => format(shortDay, value, language);
/** 20 Oct 2026, 13:00. */
export const dateTimeLabel = (value: string, language: PlatformLanguage = "en") => format(dayTime, value, language);
/** 13:00. */
export const timeLabel = (value: string, language: PlatformLanguage = "en") => format(time, value, language);
