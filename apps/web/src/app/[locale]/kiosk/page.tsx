import type { Metadata } from "next";
import { Suspense } from "react";
import { KioskScreen } from "@/features/attendance/components/kiosk-screen";
import { requireKiosk } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Entrance kiosk" };

/** Entrance tablet: big rotating QR code, clock and instructions. */
export default function KioskPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-inverse" />}>
      <Kiosk />
    </Suspense>
  );
}

async function Kiosk() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireKiosk()]);
  return <KioskScreen t={t} locale={locale} />;
}
