// Formatting + date helpers (ported from the vanilla app, unit taken from the store where needed).
import { i18n } from "@/i18n/i18n";
import { LANGUAGES, normalizeLanguage } from "@/i18n/languages";

export { isoOf, todayISO, weekdayFromNumber, weekdayOf } from "@/shared/lib/dates.js";

const currentLocale = (): string =>
  LANGUAGES[normalizeLanguage(i18n.resolvedLanguage || i18n.language)].locale;

// Numbers follow the UI language, like the dates above — a hardcoded locale put Swiss
// apostrophes ("7'535 kg") in front of every user, in every language.
export const fmtNum = (n: number): string =>
  (Math.round(n * 10) / 10).toLocaleString(currentLocale());

export const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
