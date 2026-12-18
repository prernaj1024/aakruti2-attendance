"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { TotpEnableResponse, TotpSetupResponse } from "@aakruti/core/auth";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Check,
  Checkbox,
  ChevronDown,
  Copy,
  Download,
  IconButton,
  Label,
  LockKeyhole,
  OtpInput,
  ProgressDashes,
  ShieldCheck,
  Smartphone,
  cn,
} from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; locale: Locale; required: boolean };
type Stage = { kind: "intro" } | { kind: "scan"; setup: TotpSetupResponse } | { kind: "codes"; codes: string[] };

const STAGES = ["intro", "scan", "codes"] as const;
const AUTH_APPS = ["Google Authenticator"];

/** Install app → scan QR + verify code → save backup codes, in one centered card. */
export function TotpSetup({ t, locale, required }: Props) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ kind: "intro" });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState<"key" | "codes" | null>(null);
  const [saved, setSaved] = useState(false);

  const step = STAGES.indexOf(stage.kind);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const setup = await api<TotpSetupResponse>("/auth/totp/setup", { method: "POST" });
      setCode("");
      setShowKey(false);
      setStage({ kind: "scan", setup });
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e?: FormEvent) {
    e?.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<TotpEnableResponse>("/auth/totp/enable", { body: { code } });
      setStage({ kind: "codes", codes: res.backupCodes });
    } catch (err) {
      setError(errorMessage(t, err));
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, what: "key" | "codes") {
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  }

  function download(codes: string[]) {
    const blob = new Blob([`AAKRUTI backup codes\n\n${codes.join("\n")}\n\nEach code works once.\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: "aakruti-backup-codes.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="w-full max-w-[560px] rounded-2xl border border-border bg-surface p-6 shadow-md sm:p-10">
      {/* Icon + progress */}
      <div className="mb-8 flex items-center justify-between">
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-full [&>svg]:size-6",
            stage.kind === "codes" ? "bg-status-success-bg text-status-success" : "bg-primary-soft text-text",
          )}
        >
          {stage.kind === "intro" && <Smartphone aria-hidden />}
          {stage.kind === "scan" && <LockKeyhole aria-hidden />}
          {stage.kind === "codes" && <ShieldCheck aria-hidden />}
        </span>
        <ProgressDashes total={STAGES.length} current={step} label={format(t.security.stepOf, { n: step + 1, total: STAGES.length })} />
      </div>

      {stage.kind === "intro" && (
        <div className="flex flex-col gap-6">
          <Heading title={t.security.introTitle} subtitle={t.security.introBody} />
          {required && <Alert tone="warning">{t.security.requiredNotice}</Alert>}
          <ul className="flex flex-wrap gap-2">
            {AUTH_APPS.map((app) => (
              <li key={app} className="rounded-full border border-border bg-surface-muted px-3.5 py-1.5 font-en text-sm font-semibold">
                {app}
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-2 text-sm text-text-subtle">
            <ShieldCheck className="size-4 shrink-0 text-status-success" aria-hidden />
            {t.security.introWhy}
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button size="lg" fullWidth onClick={start} loading={busy} className="mt-2">
            {t.security.haveApp}
          </Button>
        </div>
      )}

      {stage.kind === "scan" && (
        <form onSubmit={verify} noValidate className="flex flex-col gap-6">
          <Heading title={t.security.setupTitle} subtitle={t.security.setupSubtitle} />

          <div className="flex flex-col items-center gap-3">
            <div
              role="img"
              aria-label={t.security.qrAlt}
              className="size-60 rounded-2xl bg-surface-muted p-7 [&>svg]:size-full"
              // SVG generated on our own server from a fixed template.
              dangerouslySetInnerHTML={{ __html: stage.setup.qrSvg }}
            />
            <button
              type="button"
              aria-expanded={showKey}
              aria-controls="manual-key"
              onClick={() => setShowKey((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-link hover:text-link-hover"
            >
              {t.security.cantScan}
              <ChevronDown className={cn("size-4 transition-transform", showKey && "rotate-180")} aria-hidden />
            </button>
            {showKey && (
              <div id="manual-key" className="w-full rounded-xl border border-border bg-surface-muted/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">{t.security.setupKey}</span>
                  <button
                    type="button"
                    onClick={() => copy(stage.setup.manualKey.replace(/\s/g, ""), "key")}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                      copied === "key"
                        ? "border-status-success-bg bg-status-success-bg text-status-success"
                        : "border-border-strong bg-surface text-text hover:bg-surface-muted",
                    )}
                  >
                    {copied === "key" ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                    {copied === "key" ? t.security.copied : t.security.copy}
                  </button>
                </div>
                {/* Screen readers get the whole key; the grid is for the eye. */}
                <p className="sr-only">{stage.setup.manualKey}</p>
                <div
                  aria-hidden
                  className="grid grid-cols-4 gap-x-2 gap-y-2.5 rounded-lg bg-surface px-3 py-3 text-center font-mono text-[15px] font-semibold tracking-[0.14em] text-text tabular-nums select-all"
                >
                  {stage.setup.manualKey.split(" ").map((chunk, i) => (
                    <span key={i}>{chunk}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <Label htmlFor="totp-code">{t.security.verificationCode}</Label>
            <OtpInput
              id="totp-code"
              name="totp"
              value={code}
              onChange={(v) => {
                setCode(v);
                if (error) setError(null);
              }}
              invalid={Boolean(error)}
              aria-describedby="totp-code-hint"
            />
            {error ? (
              <p role="alert" className="text-sm font-medium text-status-danger">
                {error}
              </p>
            ) : (
              <p id="totp-code-hint" className="text-sm text-text-muted">
                {t.security.codeHint}
              </p>
            )}
          </div>

          <Actions>
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              disabled={busy}
              onClick={() => {
                setStage({ kind: "intro" });
                setError(null);
              }}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" size="lg" fullWidth loading={busy} disabled={code.length !== 6}>
              {t.security.proceed}
            </Button>
          </Actions>
        </form>
      )}

      {stage.kind === "codes" && (
        <div className="flex flex-col gap-6">
          <Heading title={t.security.backupTitle} subtitle={t.security.backupBody} />
          <div className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">{t.security.codesLabel}</span>
              <IconButton
                variant="ghost"
                aria-label={copied === "codes" ? t.security.copied : t.security.copy}
                icon={copied === "codes" ? <Check className="size-4 text-status-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                onClick={() => copy(stage.codes.join("\n"), "codes")}
                className="size-9"
              />
            </div>
            <ol className="grid grid-cols-2 gap-2">
              {stage.codes.map((c, i) => (
                <li key={c} className="flex items-center gap-2.5 rounded-lg bg-surface px-3 py-2.5">
                  <span className="w-4 text-right text-xs font-semibold text-text-muted tabular-nums">{i + 1}</span>
                  <span className="font-mono text-sm font-semibold tracking-wider sm:text-base">{c}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex items-center gap-3">
            <Checkbox id="backup-codes-saved" checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
            <Label htmlFor="backup-codes-saved" className="cursor-pointer">
              {t.security.savedCheck}
            </Label>
          </div>
          <Actions>
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              leadingIcon={<Download className="size-4" aria-hidden />}
              onClick={() => download(stage.codes)}
            >
              {t.security.download}
            </Button>
            <Button
              size="lg"
              fullWidth
              disabled={!saved}
              onClick={() => {
                // Don't keep backup codes in a page Next keeps alive in the background.
                setStage({ kind: "intro" });
                setSaved(false);
                router.replace(`/${locale}/admin`);
                router.refresh();
              }}
            >
              {t.security.continue}
            </Button>
          </Actions>
        </div>
      )}
    </section>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
      <p className="text-sm leading-relaxed text-text-muted">{subtitle}</p>
    </div>
  );
}

/** Two equal buttons side by side; stacked (primary on top) on narrow phones. */
function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-4 flex flex-col-reverse gap-3 sm:grid sm:grid-cols-2 sm:gap-4">{children}</div>;
}
