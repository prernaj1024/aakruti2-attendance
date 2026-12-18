import "server-only";
import ExcelJS from "exceljs";
import { AppError } from "@/lib/server/errors";

/**
 * Reading the office's old Excel / CSV sheets. Headers are matched loosely ("Mobile No.",
 * "Phone", "phone number" all mean phone) and cells may be real Excel dates/times or
 * text such as "14/09/2026", "6:30 pm" or "Sep 2026".
 */

export const MAX_ROWS = 5000;
export const MAX_BYTES = 5 * 1024 * 1024;

/** "Monthly salary (₹)" → "monthlysalary" */
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export type SheetRow = { row: number; values: unknown[] };

function cellValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  if ("result" in o) return cellValue(o.result);
  if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
  if (typeof o.text === "string") return o.text;
  return null;
}

/** Small CSV reader: quotes, commas (or semicolons), CRLF. */
function parseCsv(text: string): unknown[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: unknown[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const blank = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** First worksheet (or the one named "Data"): the header row and every non-empty row after it. */
export async function readSheet(file: File): Promise<{ headers: string[]; rows: SheetRow[] }> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_BYTES) throw new AppError("import_too_big", 422, { mb: MAX_BYTES / 1024 / 1024 });
  if (name.endsWith(".xls")) throw new AppError("import_old_xls", 422);
  const buf = Buffer.from(await file.arrayBuffer());
  let table: SheetRow[] = [];

  if (name.endsWith(".csv")) {
    table = parseCsv(buf.toString("utf8").replace(/^﻿/, "")).map((values, i) => ({ row: i + 1, values }));
  } else if (name.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf as unknown as ArrayBuffer);
    } catch {
      throw new AppError("import_unreadable", 422);
    }
    const ws = wb.getWorksheet("Data") ?? wb.worksheets[0];
    if (!ws) throw new AppError("import_empty", 422);
    ws.eachRow({ includeEmpty: false }, (r, n) => {
      table.push({ row: n, values: (r.values as unknown[]).slice(1).map(cellValue) });
    });
  } else {
    throw new AppError("import_file_type", 422);
  }

  const nonEmpty = table.filter((r) => r.values.some((v) => !blank(v)));
  const [head, ...rows] = nonEmpty;
  if (!head || rows.length === 0) throw new AppError("import_empty", 422);
  if (rows.length > MAX_ROWS) throw new AppError("import_too_many", 422, { max: MAX_ROWS });
  return { headers: head.values.map((v) => (blank(v) ? "" : String(v))), rows };
}

/**
 * Finds each field's column: exact header names first, then headers that start with one
 * ("Night shift (yes/no)" → nightshift). Returns column index per field (or -1).
 */
export function mapColumns<F extends string>(headers: string[], aliases: Record<F, string[]>): Record<F, number> {
  const normalized = headers.map(norm);
  const used = new Set<number>();
  const out = {} as Record<F, number>;
  const fields = Object.keys(aliases) as F[];
  for (const f of fields) out[f] = -1;
  for (const pass of ["exact", "prefix"] as const) {
    for (const f of fields) {
      if (out[f] !== -1) continue;
      const i = normalized.findIndex(
        (h, idx) => !used.has(idx) && h !== "" && aliases[f].some((a) => (pass === "exact" ? h === a : a.length >= 4 && h.startsWith(a))),
      );
      if (i !== -1) {
        out[f] = i;
        used.add(i);
      }
    }
  }
  return out;
}

// ---------- cell parsers ----------

export const text = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  return String(v).trim();
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase());
const pad = (n: number) => String(n).padStart(2, "0");
const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

function ymd(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 2000 || y > 2100) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Excel serial day number → Date (Excel's day 0 is 30 Dec 1899). */
const fromSerial = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(n * 86_400_000));

/** A date → "YYYY-MM-DD". Day comes first in Indian dates: 05/09/2026 is 5 September. */
export function parseDate(v: unknown): string | null {
  if (v instanceof Date) return v.getUTCFullYear() < 1901 ? null : ymd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === "number") {
    if (v < 20_000 || v > 80_000) return null;
    const d = fromSerial(v);
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = text(v).toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return ymd(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) return ymd(fullYear(+m[3]!), +m[2]!, +m[1]!);
  m = s.match(/^(\d{1,2})[\s-]+([a-z]{3,})[\s,.-]+(\d{2,4})$/);
  if (m && monthIndex(m[2]!) >= 0) return ymd(fullYear(+m[3]!), monthIndex(m[2]!) + 1, +m[1]!);
  m = s.match(/^([a-z]{3,})[\s-]+(\d{1,2}),?[\s-]+(\d{2,4})$/);
  if (m && monthIndex(m[1]!) >= 0) return ymd(fullYear(+m[3]!), monthIndex(m[1]!) + 1, +m[2]!);
  return null;
}

/** A clock time → "HH:MM" (24-hour). Accepts 9:05, 09:05 am, 6.30 PM, 18:30, 9 am, Excel times. */
export function parseTime(v: unknown): string | null {
  const fromMinutes = (min: number) => {
    const total = ((Math.round(min) % 1440) + 1440) % 1440;
    return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
  };
  if (v instanceof Date) return fromMinutes(v.getUTCHours() * 60 + v.getUTCMinutes() + Math.round(v.getUTCSeconds() / 60));
  if (typeof v === "number") return v >= 0 ? fromMinutes((v % 1) * 1440) : null;
  const s = text(v).toLowerCase().replace(/\s+/g, " ");
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*([ap])?\.?\s*m?\.?$/);
  if (!m) return null;
  let h = +m[1]!;
  const min = m[2] ? +m[2] : 0;
  if (!m[2] && !m[3]) return null; // a bare number isn't a time
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === "p" ? 12 : 0);
  } else if (h > 23) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** A month → "YYYY-MM": 2026-09, 09/2026, Sep 2026, September-26, or any date in it. */
export function parseMonth(v: unknown): string | null {
  if (v instanceof Date || typeof v === "number") return parseDate(v)?.slice(0, 7) ?? null;
  const s = text(v).toLowerCase();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (m && +m[2]! >= 1 && +m[2]! <= 12) return `${m[1]}-${pad(+m[2]!)}`;
  m = s.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (m && +m[1]! >= 1 && +m[1]! <= 12) return `${m[2]}-${pad(+m[1]!)}`;
  m = s.match(/^([a-z]{3,})[\s,.'-]+(\d{2,4})$/);
  if (m && monthIndex(m[1]!) >= 0) return `${fullYear(+m[2]!)}-${pad(monthIndex(m[1]!) + 1)}`;
  return parseDate(v)?.slice(0, 7) ?? null;
}

/** Rupees: 12500, "₹12,500", "Rs. 12,500.00", "-500", "(500)". Null when empty or not a number. */
export function parseMoney(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = text(v).replace(/₹|rs\.?|inr|,|\s/gi, "");
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

export const parseBool = (v: unknown) => /^(y|yes|true|1|✓|✔|haan|ha|night|हाँ)$/i.test(text(v));
