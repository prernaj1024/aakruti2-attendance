"use client";

import { useEffect, useState } from "react";
import type { LoginQrResponse, PinResponse } from "@aakruti/core/staff";
import { format, type Messages } from "@aakruti/i18n";
import { Alert, Button, Card, Copy, Dialog, KeyRound, QrCode, cn } from "@aakruti/ui";
import { api, ApiError } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; staffId: string; name: string; active: boolean; onReset: () => void };

/** Admin view of a staff member's PIN (shown on request, every look logged) and a one-time sign-in QR. */
export function PinPanel({ t, staffId, name, active, onReset }: Props) {
  const [pin, setPin] = useState<string | null>(null);
  const [notViewable, setNotViewable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<LoginQrResponse | null>(null);

  async function toggle() {
    if (pin) return setPin(null);
    setBusy(true);
    setError(null);
    try {
      setPin((await api<PinResponse>(`/staff/${staffId}/pin`)).pin);
    } catch (err) {
      if (err instanceof ApiError && err.code === "pin_not_viewable") setNotViewable(true);
      else setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  async function newQr() {
    setError(null);
    try {
      setQr(await api<LoginQrResponse>(`/staff/${staffId}/login-qr`, { method: "POST" }));
    } catch (err) {
      setError(errorMessage(t, err));
    }
  }

  return (
    <Card className="flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-md font-bold">{t.staff.pinSection}</h2>
          <p className="text-sm text-text-muted">{t.staff.pinViewHint}</p>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft">
          <KeyRound className="size-5" aria-hidden />
        </span>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {notViewable && <Alert tone="warning">{t.staff.pinNotViewable}</Alert>}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted px-4 py-3">
        <span className={cn("font-en text-2xl font-extrabold tracking-[0.35em] tabular-nums", !pin && "text-text-muted")} aria-live="polite">
          {pin ?? "••••"}
        </span>
        <div className="flex gap-2">
          {pin && (
            <Button
              size="sm"
              variant="ghost"
              leadingIcon={<Copy className="size-4" aria-hidden />}
              onClick={async () => {
                await navigator.clipboard?.writeText(pin).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? t.common.copied : t.common.copy}
            </Button>
          )}
          <Button size="sm" variant="secondary" loading={busy} onClick={toggle}>
            {pin ? t.staff.hidePin : t.staff.showPin}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" leadingIcon={<QrCode className="size-4" aria-hidden />} onClick={newQr} disabled={!active}>
          {t.staff.loginQr}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setPin(null);
            setNotViewable(false);
            onReset();
          }}
          disabled={!active}
        >
          {t.staff.resetPin}
        </Button>
      </div>

      <Dialog
        open={qr !== null}
        onOpenChange={(o) => !o && setQr(null)}
        title={format(t.staff.loginQrTitle, { name })}
        description={t.staff.loginQrBody}
        closeLabel={t.common.close}
      >
        {qr && <QrBox t={t} qr={qr} onRenew={newQr} />}
      </Dialog>
    </Card>
  );
}

function QrBox({ t, qr, onRenew }: { t: Messages; qr: LoginQrResponse; onRenew: () => void }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.round((Date.parse(qr.expiresAt) - Date.now()) / 1000)));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.round((Date.parse(qr.expiresAt) - Date.now()) / 1000))), 1000);
    return () => clearInterval(id);
  }, [qr.expiresAt]);
  const expired = left === 0;
  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className={cn("w-64 max-w-full rounded-xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full", expired && "opacity-20")}
        // SVG made on our server by the qrcode library from a random token.
        dangerouslySetInnerHTML={{ __html: qr.qrSvg }}
      />
      {expired ? (
        <>
          <p className="text-sm font-semibold text-status-danger">{t.staff.loginQrExpired}</p>
          <Button onClick={onRenew}>{t.staff.newQr}</Button>
        </>
      ) : (
        <p className="text-sm text-text-muted tabular-nums">
          {format(t.staff.loginQrExpires, { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` })}
        </p>
      )}
    </div>
  );
}
