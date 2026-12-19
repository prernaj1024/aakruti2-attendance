"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale, Messages } from "@aakruti/i18n";
import { Alert, Button } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; locale: Locale };

/** Public demo only: one-click sign-in as the fictional admin or staff member. */
export function DemoLogin({ t, locale }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<"admin" | "staff" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn(as: "admin" | "staff") {
    setBusy(as);
    setError(null);
    try {
      const { home } = await api<{ home: string }>("/auth/demo", { body: { as } });
      router.replace(`/${locale}${home}`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(t, err));
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border-2 border-dashed border-primary bg-primary-soft p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-md font-bold">{t.demo.title}</h2>
        <p className="text-sm text-text-muted">{t.demo.body}</p>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => signIn("admin")} loading={busy === "admin"} disabled={busy !== null}>
          {t.demo.tryAdmin}
        </Button>
        <Button variant="secondary" onClick={() => signIn("staff")} loading={busy === "staff"} disabled={busy !== null}>
          {t.demo.tryStaff}
        </Button>
      </div>
      <p className="text-xs text-text-muted">{t.demo.note}</p>
    </section>
  );
}
