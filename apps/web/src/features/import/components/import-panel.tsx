"use client";

import { useRef, useState, type DragEvent } from "react";
import type { ImportKind, ImportResult, ImportRow } from "@aakruti/core/salary";
import { format, type Messages } from "@aakruti/i18n";
import { Alert, Button, cn, FileSpreadsheet, StatusPill, Upload, X } from "@aakruti/ui";
import { apiUpload } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; onImported: (kind: ImportKind) => void };

const TONE = { create: "success", update: "info", add: "success", skip: "neutral", error: "danger" } as const;

/** Row reason in the reader's language (import messages first, then the app's error messages). */
function reason(t: Messages, r: ImportRow): string {
  if (!r.code) return "";
  const own = (t.import.reasons as Record<string, string>)[r.code];
  const shared = (t.errors as Record<string, string>)[r.code];
  return format(own ?? shared ?? t.errors.generic, r.params ?? {});
}

/**
 * Bring old Excel / CSV records in: drop or choose the file — the app tells from its columns whether it's
 * a staff list, attendance, past salaries or bonus / deductions — check the preview, then import.
 * Nothing is saved before "Import".
 */
export function ImportPanel({ t, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [over, setOver] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function send(f: File, dryRun: boolean) {
    const body = new FormData();
    body.set("kind", preview?.kind && !dryRun ? preview.kind : "auto");
    body.set("file", f);
    body.set("dryRun", dryRun ? "1" : "0");
    return apiUpload<ImportResult>("/import", body);
  }

  async function check(f: File) {
    setFile(f);
    setPreview(null);
    setDone(null);
    setError(null);
    setBusy("check");
    try {
      const res = await send(f, true);
      setPreview(res);
      setOnlyProblems(res.problems > 0 && res.ready === 0);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(null);
    }
  }

  async function run() {
    if (!file) return;
    setBusy("import");
    setError(null);
    try {
      const res = await send(file, false);
      setDone(res);
      setPreview(null);
      setFile(null);
      onImported(res.kind);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(null);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (f) void check(f);
  }

  const shown = preview ? (onlyProblems ? preview.rows.filter((r) => r.status === "error" || r.status === "skip") : preview.rows) : [];

  return (
    <div className="flex flex-col gap-4">
      {/* The file: drag it in or choose it */}
      <div className="flex flex-col gap-2">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors",
            over ? "border-primary bg-primary-soft" : "border-border-strong bg-surface-muted",
          )}
        >
          <Upload className="size-7 text-text-muted" aria-hidden />
          <span className="text-sm font-semibold">{t.import.drop}</span>
          <span className="text-xs text-text-muted">{t.import.or}</span>
          <Button type="button" variant="secondary" size="sm" leadingIcon={<Upload className="size-4" aria-hidden />} onClick={() => input.current?.click()} loading={busy === "check"}>
            {t.import.choose}
          </Button>
          <span className="text-xs text-text-muted">{t.import.types}</span>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            aria-label={t.import.choose}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void check(f);
            }}
          />
        </div>
        {file && (
          <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
            <FileSpreadsheet className="size-4 text-text-muted" aria-hidden />
            <span className="flex-1 truncate font-semibold">{file.name}</span>
            <span className="text-xs text-text-muted">{Math.max(1, Math.round(file.size / 1024))} KB</span>
            <button
              type="button"
              aria-label={t.import.removeFile}
              className="cursor-pointer rounded-full p-1 text-text-muted hover:bg-surface-muted"
              onClick={() => {
                setFile(null);
                setPreview(null);
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      {done && (
        <Alert tone={done.ready > 0 ? "success" : "warning"}>
          {format(t.import.done, { n: done.ready, kind: t.import.kinds[done.kind] })}
          {done.problems > 0 && ` ${format(t.import.doneSkipped, { n: done.problems })}`}
          {done.kind === "staff" && done.rows.some((r) => r.status === "create") && ` ${t.import.pinHint}`}
        </Alert>
      )}

      {/* Check, then import */}
      {preview && (
        <section className="flex flex-col gap-3" aria-live="polite">
          <span className="text-sm font-bold">{format(t.import.found, { kind: t.import.kinds[preview.kind] })}</span>
          {preview.missingColumns.length > 0 ? (
            <Alert tone="danger">{format(t.import.missingColumns, { columns: preview.missingColumns.join(", ") })}</Alert>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <StatusPill tone="success">{format(t.import.readyN, { n: preview.ready })}</StatusPill>
                {preview.problems > 0 && <StatusPill tone="danger">{format(t.import.problemsN, { n: preview.problems })}</StatusPill>}
                <span className="text-text-muted">{format(t.import.ofRows, { n: preview.total })}</span>
                {preview.problems > 0 && preview.ready > 0 && (
                  <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
                    {t.import.onlyProblems}
                  </label>
                )}
              </div>
              <div className="max-h-72 overflow-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <caption className="sr-only">{t.import.step3}</caption>
                  <thead className="sticky top-0 bg-surface-muted text-xs text-text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-semibold">{t.import.colRow}</th>
                      <th scope="col" className="px-3 py-2 text-left font-semibold">{t.import.colWho}</th>
                      <th scope="col" className="px-3 py-2 text-left font-semibold">{t.import.colDetail}</th>
                      <th scope="col" className="px-3 py-2 text-left font-semibold">{t.import.colResult}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.slice(0, 300).map((r) => (
                      <tr key={r.row} className="border-t border-surface-muted align-top">
                        <td className="px-3 py-2 text-text-muted tabular-nums">{r.row}</td>
                        <td className="px-3 py-2 font-semibold">{r.who}</td>
                        <td className="px-3 py-2 text-text-muted tabular-nums">{r.detail}</td>
                        <td className="px-3 py-2">
                          <span className="flex flex-col gap-1">
                            <StatusPill tone={TONE[r.status]} size="sm" dot={false} className="self-start">
                              {t.import.status[r.status]}
                            </StatusPill>
                            {r.code && <span className="text-xs text-text-muted">{reason(t, r)}</span>}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {shown.length > 300 && <p className="text-xs text-text-muted">{format(t.import.moreRows, { n: shown.length - 300 })}</p>}
              <Button type="button" size="lg" onClick={run} loading={busy === "import"} disabled={preview.ready === 0 || busy !== null}>
                {format(t.import.importN, { n: preview.ready })}
              </Button>
              {preview.problems > 0 && preview.ready > 0 && <p className="-mt-1 text-xs text-text-muted">{t.import.problemsLeftOut}</p>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
