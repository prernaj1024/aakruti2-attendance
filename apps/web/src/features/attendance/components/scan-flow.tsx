"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import jsQR from "jsqr";
import type { CheckResponse } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, ArrowLeft, Button, Check, MapPin, QrCode, Smartphone, Spinner, X, cn } from "@aakruti/ui";
import { api, ApiError } from "@/lib/api-client";
import { ClockToggle } from "@/components/time-field";
import { useClock } from "@/lib/clock";
import { errorMessage } from "@/lib/errors";
import { formatDuration, formatRupees, formatTime } from "./format";

type Props = {
  t: Messages;
  locale: Locale;
  mode: "in" | "out";
  /** Admin turned on test mode: offer checking in without scanning. */
  testMode?: boolean;
};
type Step = "waiting" | "active" | "done" | "error";
type Fix = { lat: number; lng: number; accuracy: number };

const DEVICE_KEY = "aakruti_device_key";

/** A random id kept on this phone — identifies the registered phone (passkeys replace this later). */
function deviceKey(): string {
  try {
    let key = localStorage.getItem(DEVICE_KEY);
    if (!key) {
      key = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
      localStorage.setItem(DEVICE_KEY, key);
    }
    return key;
  } catch {
    return `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
  }
}

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Check-in / check-out: finds the location, scans the entrance QR with the
 * camera, then sends both to the server, which also checks the phone.
 */
export function ScanFlow({ t, locale, mode, testMode = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fixRef = useRef<Fix | null>(null);
  const sentRef = useRef(false);
  const [clock] = useClock();

  const [locStep, setLocStep] = useState<Step>("active");
  const [fix, setFix] = useState<Fix | null>(null);
  const [qrStep, setQrStep] = useState<Step>("waiting");
  const [phoneStep, setPhoneStep] = useState<Step>("waiting");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResponse | null>(null);
  const [devCode, setDevCode] = useState("");

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const submit = useCallback(
    async (qr: string) => {
      if (sentRef.current) return;
      sentRef.current = true;
      stopCamera();
      setQrStep("done");
      // Wait (briefly) for a location fix if it's still coming.
      const started = Date.now();
      while (!testMode && !fixRef.current && Date.now() - started < 10_000) await new Promise((r) => setTimeout(r, 250));
      // Test mode skips the location check on the server, so no fix is needed.
      const loc = fixRef.current ?? (testMode ? { lat: 0, lng: 0, accuracy: 1 } : null);
      if (!loc) {
        setLocStep("error");
        setError(errorMessage(t, new ApiError(400, "location_denied")));
        return;
      }
      setPhoneStep("active");
      try {
        const res = await api<CheckResponse>("/attendance/check", {
          body: { qr, lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, deviceKey: deviceKey() },
        });
        setPhoneStep("done");
        setResult(res);
        // No refresh here: it would restart the scanner and hide this result. "Done" goes to a fresh home page.
      } catch (err) {
        const code = err instanceof ApiError ? err.code : "";
        if (code === "phone_not_registered") setPhoneStep("error");
        else setPhoneStep("waiting");
        if (code === "outside_geofence" || code === "gps_inaccurate" || code === "no_location_set") setLocStep("error");
        if (code === "invalid_qr" || code === "qr_expired" || code === "qr_reused") setQrStep("error");
        setError(errorMessage(t, err));
      }
    },
    [stopCamera, t, testMode],
  );

  const [testBusy, setTestBusy] = useState(false);
  async function testCheck() {
    setTestBusy(true);
    setError(null);
    try {
      const { payload } = await api<{ payload: string }>("/attendance/test-code");
      sentRef.current = false;
      await submit(payload);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setTestBusy(false);
    }
  }

  const start = useCallback(async () => {
    sentRef.current = false;
    setError(null);
    setResult(null);
    setQrStep("active");
    setPhoneStep("waiting");
    setLocStep(fixRef.current ? "done" : "active");

    if (!window.isSecureContext) {
      setError(t.errors.insecure_context);
      setQrStep("error");
      return;
    }

    // Location: keep improving the fix while the camera runs.
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        const next = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        fixRef.current = next;
        setFix(next);
        setLocStep("done");
      },
      () => {
        setLocStep("error");
        setError(t.errors.location_denied);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
    );

    // Camera + QR detection.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();

      const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
      const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });

      const tick = async () => {
        if (!streamRef.current || sentRef.current) return;
        let text: string | null = null;
        if (video.readyState >= 2) {
          if (detector) {
            const codes = await detector.detect(video).catch(() => []);
            text = codes[0]?.rawValue ?? null;
          } else if (ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsQR(img.data, img.width, img.height)?.data ?? null;
          }
        }
        if (text?.startsWith("AAK1.")) void submit(text);
        else setTimeout(() => void tick(), 200);
      };
      void tick();
    } catch {
      setQrStep("error");
      setError(t.errors.camera_denied);
    }
  }, [submit, t]);

  useEffect(() => {
    void start();
    return stopCamera;
  }, [start, stopCamera]);

  if (result) {
    const s = result.session;
    const isIn = result.action === "check_in";
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-7 bg-background px-5 pt-16 pb-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-28 items-center justify-center rounded-full bg-status-success-bg">
            <span className="flex size-20 items-center justify-center rounded-full bg-status-success-solid">
              <Check className="size-10 text-white" strokeWidth={3} aria-hidden />
            </span>
          </span>
          <h1 className="text-2xl font-extrabold">{isIn ? t.attendance.successIn : t.attendance.successOut}</h1>
          <p className="text-md text-text-muted">{formatTime(isIn ? s.checkInAt : (s.checkOutAt ?? s.checkInAt), locale, clock)}</p>
          <ClockToggle t={t} />
        </div>
        <div className="flex flex-col rounded-2xl border border-border bg-surface px-5 py-1.5">
          <Row label={t.attendance.checkIn} value={formatTime(s.checkInAt, locale, clock)} />
          {s.checkOutAt && <Row label={t.attendance.checkOut} value={formatTime(s.checkOutAt, locale, clock)} />}
          {!isIn && <Row label={t.attendance.workedToday} value={formatDuration(s.workedMinutes, locale)} strong />}
          {s.nightPayPaise > 0 && (
            <Row label={format(t.attendance.nightPay, { amount: "" }).trim()} value={formatRupees(s.nightPayPaise, locale)} />
          )}
        </div>
        <Button asChild size="lg" fullWidth variant="inverse" className="mt-auto h-14">
          <Link href={`/${locale}/home`}>{t.attendance.done}</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col bg-inverse text-text-inverse">
      <header className="flex items-center gap-2 px-4 pt-5 pb-2">
        <Link
          href={`/${locale}/home`}
          className="inline-flex h-11 items-center gap-1 rounded-full px-2 text-base font-semibold text-text-inverse no-underline hover:bg-white/10"
        >
          <ArrowLeft className="size-5" aria-hidden />
          {t.attendance.cancel}
        </Link>
        <h1 className="flex-1 text-center text-md font-bold">{mode === "in" ? t.attendance.scanTitleIn : t.attendance.scanTitleOut}</h1>
        <span className="w-[88px]" aria-hidden />
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-4">
        <div className="relative aspect-square w-full max-w-[300px] overflow-hidden rounded-[28px] bg-black/40">
          <video ref={videoRef} muted playsInline className="absolute inset-0 size-full object-cover" />
          {(["top-0 left-0 border-t-[5px] border-l-[5px] rounded-tl-[28px]", "top-0 right-0 border-t-[5px] border-r-[5px] rounded-tr-[28px]", "bottom-0 left-0 border-b-[5px] border-l-[5px] rounded-bl-[28px]", "bottom-0 right-0 border-b-[5px] border-r-[5px] rounded-br-[28px]"] as const).map((pos) => (
            <span key={pos} aria-hidden className={cn("absolute size-12 border-primary-hover", pos)} />
          ))}
          {qrStep === "active" && (
            <span aria-hidden className="absolute inset-x-7 top-1/2 h-0.5 animate-pulse rounded-full bg-primary-hover shadow-[0_0_14px_2px] shadow-primary-hover/60" />
          )}
        </div>
        <p className="max-w-[300px] text-center text-base leading-relaxed text-text-inverse/85">{t.attendance.pointCamera}</p>
      </div>

      <section className="mx-auto flex w-full max-w-lg flex-col gap-4 rounded-t-[28px] bg-background px-5 pt-6 pb-8 text-text">
        <h2 className="text-md font-bold">{t.attendance.checking}</h2>
        <CheckRow
          state={locStep}
          icon={<MapPin className="size-[18px]" aria-hidden />}
          title={t.attendance.location}
          detail={fix ? format(t.attendance.locationOk, { meters: `±${Math.round(fix.accuracy)}` }) : t.attendance.locationWaiting}
          t={t}
        />
        <CheckRow state={phoneStep} icon={<Smartphone className="size-[18px]" aria-hidden />} title={t.attendance.phone} detail={t.attendance.phoneOk} t={t} />
        <CheckRow
          state={qrStep}
          icon={<QrCode className="size-[18px]" aria-hidden />}
          title={t.attendance.qr}
          detail={qrStep === "done" ? t.attendance.qrFound : t.attendance.qrWaiting}
          t={t}
        />
        {testMode && (
          <div className="flex flex-col gap-2 rounded-xl border-2 border-dashed border-primary bg-primary-soft p-3">
            <p className="text-sm font-semibold">{t.testQr.scanHint}</p>
            <Button loading={testBusy} onClick={() => void testCheck()}>
              {mode === "in" ? t.testQr.checkInNoScan : t.testQr.checkOutNoScan}
            </Button>
          </div>
        )}
        {error && (
          <div className="flex flex-col gap-3">
            <Alert tone="danger">{error}</Alert>
            <Button variant="secondary" size="sm" className="self-start" onClick={() => void start()}>
              {t.attendance.tryAgain}
            </Button>
          </div>
        )}
        {process.env.NODE_ENV !== "production" && (
          // Development only: lets the flow be tested on a laptop without a camera.
          <form
            className="flex gap-2 border-t border-dashed border-border pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (devCode) void submit(devCode.trim());
            }}
          >
            <input
              aria-label="Developer: paste kiosk code"
              placeholder="DEV: paste kiosk code"
              value={devCode}
              onChange={(e) => setDevCode(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 font-mono text-xs"
            />
            <Button type="submit" size="sm" variant="secondary">
              Send
            </Button>
          </form>
        )}
      </section>
    </main>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-surface-muted py-3.5 last:border-0">
      <span className={cn("text-sm", strong ? "font-bold" : "text-text-muted")}>{label}</span>
      <span className={cn("tabular-nums", strong ? "text-lg font-extrabold" : "text-base font-semibold")}>{value}</span>
    </div>
  );
}

function CheckRow({ state, icon, title, detail, t }: { state: Step; icon: ReactNode; title: string; detail: string; t: Messages }) {
  const badge = {
    done: { cls: "bg-status-success-bg text-status-success", text: t.attendance.statusDone, el: <Check className="size-[18px]" strokeWidth={3} aria-hidden /> },
    active: { cls: "bg-status-warning-bg text-status-warning ring-2 ring-primary-hover", text: t.attendance.statusScanning, el: <Spinner size="sm" /> },
    waiting: { cls: "bg-surface-muted text-text-muted", text: t.attendance.statusWaiting, el: icon },
    error: { cls: "bg-status-danger-bg text-status-danger", text: "", el: <X className="size-[18px]" strokeWidth={3} aria-hidden /> },
  }[state];
  return (
    <div className="flex items-center gap-3">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", badge.cls)}>{badge.el}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-semibold">{title}</span>
        <span className="truncate text-xs text-text-muted">{detail}</span>
      </div>
      {badge.text && <span className={cn("text-xs font-semibold", state === "done" ? "text-status-success" : "text-text-muted")}>{badge.text}</span>}
    </div>
  );
}
