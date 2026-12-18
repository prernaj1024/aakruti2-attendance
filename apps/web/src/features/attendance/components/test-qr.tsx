"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { format, type Messages } from "@aakruti/i18n";
import { semantic } from "@aakruti/tokens";
import { Alert, Card, QrCode, Skeleton, Switch } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type TestQrResponse = { enabled: false } | { enabled: true; payload: string; expiresInSeconds: number; periodSeconds: number; workplaceName: string };

/**
 * Testing aid: shows the live check-in QR (the same one the entrance screen
 * shows) on the admin's screen, with the location check switched off.
 * Turn it off when testing is done.
 */
export function TestQr({ t }: { t: Messages }) {
  const [data, setData] = useState<TestQrResponse | null>(null);
  const [svg, setSvg] = useState("");
  const [left, setLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const expiresAt = useRef(0);
  const enabled = data?.enabled ?? false;

  // Fetch the current code; fetch again just after it expires.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    async function load() {
      try {
        const res = await api<TestQrResponse>("/test-qr");
        if (cancelled) return;
        setData(res);
        if (res.enabled) {
          expiresAt.current = Date.now() + res.expiresInSeconds * 1000;
          setSvg(await QRCode.toString(res.payload, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: semantic.text, light: "#FFFFFF" } }));
          timer = setTimeout(load, res.expiresInSeconds * 1000 + 200);
        }
      } catch (err) {
        if (!cancelled) setError(errorMessage(t, err));
      }
    }
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [t, enabled]);

  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000))), 250);
    return () => clearInterval(id);
  }, []);

  async function toggle(on: boolean) {
    setBusy(true);
    setError(null);
    try {
      setData(await api<TestQrResponse>("/test-qr", { body: { on } }));
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {error && <Alert tone="danger">{error}</Alert>}
      <Card className="flex items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex flex-col gap-1">
          <span className="font-bold">{t.testQr.switchLabel}</span>
          <span className="text-sm text-text-muted">{enabled ? t.testQr.onHint : t.testQr.offHint}</span>
        </div>
        <Switch checked={enabled} onCheckedChange={toggle} disabled={busy || !data} aria-label={t.testQr.switchLabel} />
      </Card>

      {enabled && <Alert tone="warning">{t.testQr.warning}</Alert>}

      {!data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : data.enabled ? (
        <Card className="flex flex-col items-center gap-5 rounded-2xl p-6 sm:p-8">
          <div
            className="w-72 max-w-full rounded-2xl bg-white p-4 shadow-sm [&_svg]:h-auto [&_svg]:w-full"
            role="img"
            aria-label={t.kiosk.qrLabel}
            // SVG made in the browser by the qrcode library from the server's signed code.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="text-sm font-semibold tabular-nums">{format(t.kiosk.newCodeIn, { seconds: left })}</p>
          <ol className="flex w-full max-w-md flex-col gap-2 text-sm">
            {[t.testQr.step1, t.testQr.step2, t.testQr.step3].map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-text">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </Card>
      ) : (
        <Card className="flex flex-col items-center gap-3 rounded-2xl p-10 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface-muted">
            <QrCode className="size-7 text-text-muted" aria-hidden />
          </span>
          <p className="font-semibold">{t.testQr.offTitle}</p>
          <p className="max-w-sm text-sm text-text-muted">{t.testQr.offHint}</p>
        </Card>
      )}
    </div>
  );
}
