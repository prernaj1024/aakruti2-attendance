"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Locale, Messages } from "@aakruti/i18n";
import { Alert, Button, CodeInput, FormField, Input } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; locale: Locale };

export function StaffLoginForm({ t, locale }: Props) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Until the page's script has loaded, a click would fall back to a plain
  // browser submit — so the button waits for hydration (usually under a second).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Password managers can fill the fields before the page is ready, without
    // telling React — so read the values from the fields themselves.
    const fields = new FormData(e.currentTarget);
    const values = { phone: String(fields.get("phone") ?? ""), pin: String(fields.get("pin") ?? "") };
    setPhone(values.phone);
    setPin(values.pin);
    setError(null);
    setBusy(true);
    try {
      await api("/auth/login", { body: { kind: "staff", ...values } });
      // Next keeps visited pages alive in the background (Activity): clear the
      // form so the next visit to this page starts empty.
      setPhone("");
      setPin("");
      setBusy(false);
      router.replace(`/${locale}/home`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(t, err));
      setPin("");
      setBusy(false);
    }
  }

  return (
    // method="post": even a fallback browser submit never puts the PIN in the URL.
    <form onSubmit={onSubmit} method="post" className="flex flex-col gap-5" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}
      <FormField label={t.auth.phone} hint={t.auth.phoneHint}>
        <Input
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          className="h-12 text-md"
        />
      </FormField>
      <FormField label={t.auth.pin} hint={t.auth.pinHint}>
        <CodeInput name="pin" mode="pin" length={6} value={pin} onChange={(e) => setPin(e.target.value)} required />
      </FormField>
      {/* Never disabled for empty-looking fields: autofilled values may not be visible to React yet. */}
      <Button type="submit" size="lg" fullWidth loading={busy} disabled={!ready}>
        {busy ? t.auth.signingIn : t.auth.signIn}
      </Button>
    </form>
  );
}
