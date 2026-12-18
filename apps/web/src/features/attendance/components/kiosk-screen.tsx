"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { KioskQrResponse } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { semantic } from "@aakruti/tokens";
import { LogoMark, cn } from "@aakruti/ui";
import { api } from "@/lib/api-client";

type Props = { t: Messages; locale: Locale };

const timeFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Runs all day on the entrance tablet. Fetches a fresh code just as the old
 * one expires, keeps the screen awake, and shows the last few scans.
 */
export function KioskScreen({ t, locale }: Props) {
  const [data, setData] = useState<KioskQrResponse | null>(null);
  const [svg, setSvg] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const expiresAt = useRef(0);

  // Fetch the current code; schedule the next fetch for when it expires.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    async function load() {
      try {
        const res = await api<KioskQrResponse>("/kiosk/qr");
        if (cancelled) return;
        setData(res);
        setOnline(true);
        expiresAt.current = Date.now() + res.expiresInSeconds * 1000;
        setSvg(
          await QRCode.toString(res.payload, {
            type: "svg",
            margin: 0,
            errorCorrectionLevel: "M",
            color: { dark: semantic.text, light: "#FFFFFF" },
          }),
        );
        timer = setTimeout(load, res.expiresInSeconds * 1000 + 200);
      } catch {
        if (cancelled) return;
        setOnline(false);
        timer = setTimeout(load, 3000);
      }
    }
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // Clock + countdown.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000)));
    }, 250);
    return () => clearInterval(id);
  }, []);

  // Keep the tablet screen on.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const request = () => nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    void request();
    const onVisible = () => document.visibilityState === "visible" && void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, []);

  const period = data?.periodSeconds ?? 30;
  const clock = timeFormat(locale).formatToParts(now);
  const hhmm = clock.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim();
  const dayPeriod = clock.find((p) => p.type === "dayPeriod")?.value;
  const dateText = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(now);

  return (
    <main className="flex min-h-dvh flex-col bg-inverse text-text-inverse lg:flex-row">
      {/* QR side */}
      <section className="flex flex-1 flex-col items-center justify-center gap-6 p-8 lg:p-14">
        <div
          role="img"
          aria-label={t.kiosk.qrLabel}
          className={cn(
            "aspect-square w-full max-w-[min(70vh,520px)] rounded-[28px] bg-white p-[6%] shadow-lg transition-opacity [&>svg]:size-full",
            (!svg || !online) && "opacity-40",
          )}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <div className="flex w-full max-w-[min(70vh,520px)] flex-col gap-2.5">
          <div className="h-2 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-primary-hover transition-[width] duration-300 ease-linear"
              style={{ width: `${(secondsLeft / period) * 100}%` }}
            />
          </div>
          <div className="flex justify-between text-base text-text-inverse/75">
            <span className="tabular-nums">{format(t.kiosk.newCodeIn, { seconds: secondsLeft })}</span>
            <span>{t.kiosk.screenshotsNote}</span>
          </div>
        </div>
      </section>

      {/* Info side */}
      <section className="flex flex-1 flex-col justify-center gap-10 p-8 lg:max-w-[560px] lg:p-14">
        <div className="flex items-center gap-4">
          <LogoMark size={56} tone="gold" />
          <div className="flex flex-col">
            <span className="text-xl font-extrabold tracking-[0.2em]">AAKRUTI</span>
            <span className="text-sm tracking-[0.12em] text-text-inverse/75 uppercase">
              {data?.workplaceName ?? t.app.company} · {t.kiosk.title}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-en text-[clamp(4rem,10vw,7.5rem)] leading-none font-extrabold tracking-tight tabular-nums">
            {hhmm}
            {dayPeriod && <span className="ml-3 text-[0.32em] font-bold text-primary-hover">{dayPeriod}</span>}
          </span>
          <span className="text-xl text-text-inverse/85">{dateText}</span>
        </div>

        <ol className="flex flex-col gap-4">
          {[t.kiosk.step1, t.kiosk.step2, t.kiosk.step3].map((step, i) => (
            <li key={step} className="flex items-center gap-4 text-xl">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/20 text-lg font-extrabold text-primary-soft">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-3">
          {data && data.recent.length > 0 && (
            <>
              <span className="text-sm font-bold tracking-[0.12em] text-text-inverse/70 uppercase">{t.kiosk.justNow}</span>
              <div className="flex flex-wrap gap-2.5">
                {data.recent.map((r) => (
                  <span key={`${r.name}-${r.time}`} className="rounded-full bg-white/10 px-4 py-2 text-base">
                    {r.name} · {timeFormat(locale).format(new Date(r.time))} · {r.action === "in" ? t.kiosk.in : t.kiosk.out}
                  </span>
                ))}
              </div>
            </>
          )}
          <span className="mt-2 inline-flex items-center gap-2 text-sm text-text-inverse/75">
            <span aria-hidden className={cn("size-2.5 rounded-full", online ? "bg-status-success-solid" : "bg-status-danger-solid")} />
            {online ? t.kiosk.online : t.kiosk.offline}
            <button
              type="button"
              onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}
              className="ml-auto cursor-pointer rounded-full px-3 py-1.5 text-text-inverse/75 hover:bg-white/10"
            >
              {t.kiosk.fullscreen}
            </button>
          </span>
        </div>
      </section>
    </main>
  );
}
