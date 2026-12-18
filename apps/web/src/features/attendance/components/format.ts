import type { Locale } from "@aakruti/i18n";

/** "2h 38m" / "2 घं 38 मि" */
export function formatDuration(minutes: number, locale: Locale): string {
  const h = Math.floor(minutes / 60);
  const m = Math.max(0, minutes % 60);
  return locale === "hi" ? `${h} घं ${m} मि` : `${h}h ${String(m).padStart(2, "0")}m`;
}

/** "9:04 am" (or "09:04" with clock "24") in IST, whatever the device's timezone. */
export function formatTime(iso: string | Date, locale: Locale, clock: "12" | "24" = "12"): string {
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    hour: clock === "24" ? "2-digit" : "numeric",
    minute: "2-digit",
    ...(clock === "24" ? { hourCycle: "h23" as const } : { hour12: true }),
    timeZone: "Asia/Kolkata",
  }).format(typeof iso === "string" ? new Date(iso) : iso);
}

/** "9:04a" / "6:30p" in IST — for small grid cells. */
export function formatTimeShort(iso: string | Date, locale: Locale): string {
  return formatTime(iso, locale).replace(/\s*([ap])\.?m\.?$/i, (_, x: string) => x.toLowerCase());
}

/** "9:00" → "9:00 am" for shift times. */
export function formatClock(hhmm: string, locale: Locale): string {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return formatTime(new Date(Date.UTC(2000, 0, 1, h, m) - 330 * 60_000), locale);
}

export function formatRupees(paise: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

/** "26 Oct" / "Mon, 26 Oct 2026" for a work date ("YYYY-MM-DD"). */
export function formatDate(date: string, locale: Locale, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { timeZone: "UTC", ...opts }).format(new Date(`${date}T00:00:00Z`));
}

/** "26 Oct – 28 Oct", or one date when they match. */
export function formatDateRange(start: string, end: string, locale: Locale): string {
  return start === end ? formatDate(start, locale) : `${formatDate(start, locale)} – ${formatDate(end, locale)}`;
}

/** "18:30" (24 h) in IST — for time inputs. */
export function clockOf(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/** 1 → "1", 0.5 → "½", 2.5 → "2½" */
export function formatDays(days: number): string {
  const whole = Math.floor(days);
  const half = days - whole >= 0.5;
  return half ? `${whole || ""}½` : String(whole);
}

/** "October 2026" for "2026-10". */
export const formatMonth = (month: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

/** "2026-10-26" + 3 → "2026-10-29" */
export function addDaysTo(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
