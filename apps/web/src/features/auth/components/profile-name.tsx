"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@aakruti/i18n";
import { Alert, Button, Card, FormField, Input, User } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

/** "Your name" — what the sidebar and the activity log show for this admin. */
export function ProfileName({ t, name }: { t: Messages; name: string }) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [saved, setSaved] = useState(name);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await api<{ name: string }>("/auth/me", { method: "PATCH", body: { name: value } });
      setSaved(res.name);
      setNotice({ tone: "success", text: t.common.saved });
      router.refresh();
    } catch (err) {
      setNotice({ tone: "danger", text: errorMessage(t, err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft">
          <User className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col">
          <h2 className="text-md font-bold">{t.security.profileTitle}</h2>
          <p className="text-sm text-text-muted">{t.security.profileHint}</p>
        </div>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <form onSubmit={save} method="post" className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
        <FormField label={t.staff.name} className="flex-1">
          <Input value={value} onChange={(e) => setValue(e.target.value)} autoComplete="name" />
        </FormField>
        <Button type="submit" loading={busy} disabled={value.trim() === saved || value.trim().length < 2}>
          {t.common.save}
        </Button>
      </form>
    </Card>
  );
}
