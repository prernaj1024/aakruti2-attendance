"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MeResponse } from "@aakruti/core/auth";
import type { Locale, Messages } from "@aakruti/i18n";
import { Alert, Button, FormField, Input, Label, OtpInput, PasswordInput } from "@aakruti/ui";
import { api, ApiError } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; locale: Locale };
type Step = "credentials" | "code";

/** Two steps: email + password, then (if the authenticator is on) a 6-digit or backup code. */
export function AdminLoginForm({ t, locale }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Until the page's script has loaded, a click would fall back to a plain
  // browser submit — so the button waits for hydration (usually under a second).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Password managers can fill the fields before the page is ready, without
    // telling React — so read the credentials from the fields themselves.
    let creds = { email, password };
    if (step === "credentials") {
      const fields = new FormData(e.currentTarget);
      creds = { email: String(fields.get("email") ?? "").trim(), password: String(fields.get("password") ?? "") };
      setEmail(creds.email);
      setPassword(creds.password);
    }
    setError(null);
    setBusy(true);
    const second = step === "code" ? (useBackup ? { backupCode: code } : { totpCode: code }) : {};
    try {
      await api("/auth/login", { body: { kind: "admin", ...creds, ...second } });
      const me = await api<MeResponse>("/auth/me");
      // Next keeps visited pages alive in the background (Activity): never leave
      // a password or code in a hidden form — start fresh next time.
      setEmail("");
      setPassword("");
      setCode("");
      setUseBackup(false);
      setStep("credentials");
      setBusy(false);
      const destination = me.roles.includes("kiosk")
        ? `/${locale}/kiosk`
        : me.mfaSetupRequired
          ? `/${locale}/admin/security`
          : `/${locale}/admin`;
      router.replace(destination);
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === "totp_required") {
        setStep("code");
        return;
      }
      setCode("");
      setError(errorMessage(t, err));
    }
  }

  if (step === "code") {
    return (
      <form onSubmit={submit} method="post" className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{t.auth.codeTitle}</h2>
          {!useBackup && <p className="text-sm text-text-muted">{t.auth.codeSubtitle}</p>}
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        {useBackup ? (
          <FormField label={t.auth.backupCode} hint={t.auth.backupCodeHint}>
            <Input
              name="backupCode"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="h-12 font-en text-md tracking-widest uppercase"
              autoFocus
            />
          </FormField>
        ) : (
          <div className="flex flex-col gap-2.5">
            <Label htmlFor="login-totp">{t.auth.authCode}</Label>
            <OtpInput id="login-totp" name="totp" value={code} onChange={setCode} invalid={Boolean(error)} autoFocus />
          </div>
        )}
        <Button type="submit" size="lg" fullWidth loading={busy} disabled={useBackup ? code.length < 8 : code.length !== 6}>
          {t.auth.verify}
        </Button>
        <div className="flex flex-col items-center gap-2 text-sm">
          <button
            type="button"
            className="cursor-pointer font-semibold text-link hover:text-link-hover"
            onClick={() => {
              setUseBackup((v) => !v);
              setCode("");
              setError(null);
            }}
          >
            {useBackup ? t.auth.useAppCode : t.auth.useBackupCode}
          </button>
          <button
            type="button"
            className="cursor-pointer text-text-muted hover:text-text"
            onClick={() => {
              setStep("credentials");
              setCode("");
              setError(null);
            }}
          >
            {t.auth.back}
          </button>
        </div>
      </form>
    );
  }

  return (
    // method="post": even a fallback browser submit never puts the password in the URL.
    <form onSubmit={submit} method="post" className="flex flex-col gap-5" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}
      <FormField label={t.auth.email}>
        <Input
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="h-12"
        />
      </FormField>
      <FormField label={t.auth.password}>
        <PasswordInput
          name="password"
          showLabel={t.auth.showPassword}
          hideLabel={t.auth.hidePassword}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="h-12"
        />
      </FormField>
      {/* Never disabled for empty-looking fields: autofilled values may not be visible to React yet. */}
      <Button type="submit" size="lg" fullWidth loading={busy} disabled={!ready}>
        {busy ? t.auth.signingIn : t.auth.signIn}
      </Button>
    </form>
  );
}
