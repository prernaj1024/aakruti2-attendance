"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import type { Locale, Messages } from "@aakruti/i18n";
import { Alert, Button, QrCode, ScanLine, Spinner, X } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * "Scan QR code to sign in": opens the camera and signs the staff member in
 * with the one-time QR the admin shows on their profile page.
 */
export function QrLogin({ t, locale }: { t: Messages; locale: Locale }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const doneRef = useRef(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const signIn = useCallback(
    async (token: string) => {
      doneRef.current = true;
      stop();
      setBusy(true);
      try {
        await api("/auth/login", { body: { kind: "qr", token } });
        router.replace(`/${locale}/home`);
        router.refresh();
      } catch (err) {
        setError(errorMessage(t, err));
        setBusy(false);
      }
    },
    [locale, router, stop, t],
  );

  const start = useCallback(async () => {
    setError(null);
    doneRef.current = false;
    if (!window.isSecureContext || !navigator.mediaDevices) {
      setError(t.errors.insecure_context);
      return;
    }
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
        if (!streamRef.current || doneRef.current) return;
        let text: string | null = null;
        if (video.readyState >= 2) {
          if (detector) text = (await detector.detect(video).catch(() => []))[0]?.rawValue ?? null;
          else if (ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsQR(img.data, img.width, img.height)?.data ?? null;
          }
        }
        if (text?.startsWith("AAKL.")) void signIn(text);
        else {
          if (text?.startsWith("AAK1.")) setError(t.auth.qrIsCheckIn);
          setTimeout(() => void tick(), 200);
        }
      };
      void tick();
    } catch {
      setError(t.errors.camera_denied);
    }
  }, [signIn, t]);

  useEffect(() => {
    if (!open) return;
    void start();
    return stop;
  }, [open, start, stop]);

  if (!open) {
    return (
      <Button variant="secondary" size="lg" fullWidth leadingIcon={<QrCode className="size-5" aria-hidden />} onClick={() => setOpen(true)}>
        {t.auth.scanQr}
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-inverse text-text-inverse">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="flex items-center gap-2 font-bold">
          <ScanLine className="size-5" aria-hidden />
          {t.auth.scanQrTitle}
        </span>
        <button
          type="button"
          aria-label={t.common.close}
          onClick={() => {
            stop();
            setOpen(false);
          }}
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden className="relative size-64 rounded-3xl border-4 border-primary shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Spinner size="lg" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {error ? (
          <>
            <Alert tone="danger">{error}</Alert>
            <Button
              onClick={() => {
                stop();
                void start();
              }}
            >
              {t.attendance.tryAgain}
            </Button>
          </>
        ) : (
          <p className="text-center text-sm text-text-inverse/80">{t.auth.scanQrHint}</p>
        )}
      </div>
    </div>
  );
}
