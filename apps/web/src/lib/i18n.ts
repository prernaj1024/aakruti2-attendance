import { locale as localeParam } from "next/root-params";
import { notFound } from "next/navigation";
import { getMessages, isLocale, type Locale } from "@aakruti/i18n";

/** Current locale from the `[locale]` segment (server only). */
export async function getLocale(): Promise<Locale> {
  const value = await localeParam();
  if (!isLocale(value)) notFound();
  return value;
}

/** Messages for the current locale (server only). */
export async function getDictionary() {
  const locale = await getLocale();
  return { locale, t: getMessages(locale) };
}

/** Same path in another locale: /en/dev/ui → /hi/dev/ui */
export function swapLocale(pathname: string, to: Locale): string {
  const parts = pathname.split("/");
  if (isLocale(parts[1])) parts[1] = to;
  else parts.splice(1, 0, to);
  return parts.join("/") || `/${to}`;
}
