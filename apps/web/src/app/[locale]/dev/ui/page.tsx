import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { otherLocale } from "@aakruti/i18n";
import { getDictionary } from "@/lib/i18n";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "Design system", robots: { index: false } };

/** Design-system showcase. Development only — never shipped to production. */
export default async function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale, t } = await getDictionary();
  return <Showcase t={t} locale={locale} otherHref={`/${otherLocale(locale)}/dev/ui`} />;
}
