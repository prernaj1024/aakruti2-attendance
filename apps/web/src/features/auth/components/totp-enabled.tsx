"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Card,
  CardContent,
  Dialog,
  FormField,
  Label,
  OtpInput,
  PasswordInput,
  ShieldCheck,
  StatusPill,
} from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; enabledOn: string; backupLeft: number };

export function TotpEnabled({ t, enabledOn, backupLeft }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function disable() {
    setBusy(true);
    setError(null);
    try {
      await api("/auth/totp/disable", { body: { password, code } });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(errorMessage(t, err));
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-status-success-bg text-status-success">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold">{t.security.enabledTitle}</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
              <StatusPill tone="success" size="sm">
                {format(t.security.enabledSince, { date: enabledOn })}
              </StatusPill>
              <StatusPill tone={backupLeft <= 3 ? "warning" : "neutral"} size="sm" dot={false}>
                {format(t.security.backupLeft, { count: backupLeft })}
              </StatusPill>
            </div>
          </div>
        </div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {t.security.disableTitle}
        </Button>
      </CardContent>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          setError(null);
        }}
        title={t.security.disableTitle}
        description={t.security.disableBody}
        closeLabel={t.common.close}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              {t.common.cancel}
            </Button>
            <Button variant="danger" onClick={disable} loading={busy} disabled={!password || code.length !== 6}>
              {t.security.disable}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <FormField label={t.auth.password}>
            <PasswordInput
              showLabel={t.auth.showPassword}
              hideLabel={t.auth.hidePassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          <div className="flex flex-col gap-2.5">
            <Label htmlFor="disable-totp">{t.auth.authCode}</Label>
            <OtpInput id="disable-totp" value={code} onChange={setCode} />
          </div>
        </div>
      </Dialog>
    </Card>
  );
}
