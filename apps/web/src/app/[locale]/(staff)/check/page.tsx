import type { Metadata } from "next";
import { Suspense } from "react";
import { ScanFlow } from "@/features/attendance/components/scan-flow";
import { testModeFor, today } from "@/features/attendance/server/service";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Check in" };

export default function CheckPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-inverse" />}>
      <Check />
    </Suspense>
  );
}

async function Check() {
  const [{ locale, t }, user] = await Promise.all([getDictionary(), requireStaff()]);
  const [data, testMode] = await Promise.all([today(user.userId), testModeFor(user.userId)]);
  const mode = data.session && !data.session.checkOutAt ? "out" : "in";
  return <ScanFlow t={t} locale={locale} mode={mode} testMode={testMode} />;
}
