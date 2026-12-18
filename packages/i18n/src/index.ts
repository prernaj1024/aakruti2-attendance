import en from "../messages/en.json" with { type: "json" };
import hi from "../messages/hi.json" with { type: "json" };

export const locales = ["en", "hi"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** English is the reference; Hindi must have exactly the same keys. */
export type Messages = typeof en;

const catalogs: Record<Locale, Messages> = { en, hi };

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "en" || value === "hi";
}

export function getMessages(locale: Locale): Messages {
  return catalogs[locale];
}

/** Replace `{name}` placeholders: format("Page {n}", { n: 2 }) → "Page 2". */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/** The other supported language (used by the language switch). */
export function otherLocale(locale: Locale): Locale {
  return locale === "en" ? "hi" : "en";
}
