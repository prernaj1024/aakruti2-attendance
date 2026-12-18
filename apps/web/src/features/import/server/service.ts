import "server-only";
import { checkOutInstantInWorkDay, instantInWorkDay } from "@aakruti/core/attendance";
import { daysInMonth } from "@aakruti/core/calendar";
import { adjustmentSchema, type ImportKind, type ImportResult, type ImportRow, type SalaryBreakdown } from "@aakruti/core/salary";
import { createStaffSchema, updateStaffSchema } from "@aakruti/core/staff";
import { phoneSchema } from "@aakruti/core/auth";
import type { Permission } from "@aakruti/core/rbac";
import { db } from "@aakruti/db";
import { dateColumn, scheduleFor, todayWorkDate } from "@aakruti/server";
import { writeDay } from "@/features/attendance/server/corrections";
import { addAdjustment } from "@/features/salary/server/service";
import { createStaff, updateStaff } from "@/features/staff/server/service";
import { audit, staffWhere, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { mapColumns, parseBool, parseDate, parseMoney, parseMonth, parseTime, readSheet, text, type SheetRow } from "./read-sheet";

/** Who may bring in each kind of old record. */
export const IMPORT_PERMISSION: Record<ImportKind, Permission> = {
  staff: "staff.manage",
  attendance: "attendance.correct.any",
  salary: "salary.lock",
  adjustments: "salary.run",
};

/** Header names each field accepts (already lower-case, letters and digits only). */
const WHO = {
  phone: ["phone", "mobile", "mobileno", "mobilenumber", "phoneno", "phonenumber", "contact", "contactno", "number"],
  name: ["name", "staffname", "employeename", "employee", "fullname", "staff", "worker", "naam"],
};
export const COLUMNS = {
  staff: {
    ...WHO,
    role: ["role", "designation", "post", "work", "department", "kaam"],
    joined: ["joiningdate", "joinedon", "joined", "doj", "dateofjoining", "joindate", "startdate"],
    salary: ["monthlysalary", "salary", "salaryrs", "monthlypay", "pay"],
  },
  attendance: {
    ...WHO,
    date: ["date", "day", "workdate", "attendancedate", "tarikh"],
    in: ["checkin", "in", "intime", "timein", "checkintime", "entry", "arrival"],
    out: ["checkout", "out", "outtime", "timeout", "checkouttime", "exit", "leaving"],
    night: ["nightshift", "night"],
    status: ["status", "attendance", "present"],
    note: ["note", "remark", "remarks", "reason", "comment"],
  },
  salary: {
    ...WHO,
    month: ["month", "salarymonth", "period", "monthyear"],
    salary: ["monthlysalary", "salary", "basesalary", "gross", "grosssalary"],
    deductions: ["deductions", "deduction", "cut", "katauti", "less"],
    bonus: ["bonus", "incentive", "extra", "allowance", "other"],
    net: ["netpay", "net", "netsalary", "paid", "amountpaid", "inhand", "payable", "total"],
    note: ["note", "remark", "remarks", "comment"],
  },
  adjustments: {
    ...WHO,
    month: ["month", "salarymonth", "period", "monthyear"],
    amount: ["amount", "amountrs", "rs", "rupees", "value"],
    type: ["type", "kind", "bonusdeduction"],
    note: ["note", "remark", "remarks", "reason", "comment", "description"],
  },
} as const;

/** Columns a sheet must have (one name from each group). */
const REQUIRED: Record<ImportKind, string[][]> = {
  staff: [["name"], ["phone"]],
  attendance: [["phone", "name"], ["date"], ["in", "status"]],
  salary: [["phone", "name"], ["month"], ["salary", "net"]],
  adjustments: [["phone", "name"], ["month"], ["amount"]],
};

type Staff = { id: string; name: string; phone: string | null };
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Brings the office's old Excel / CSV records in. With `dryRun` nothing is saved: every row is
 * checked and the preview says what would happen. Rows with a problem are left out, the rest saved.
 */
/** Which kind of record a sheet holds, from its columns (most specific first). */
const DETECT_ORDER: ImportKind[] = ["attendance", "salary", "adjustments", "staff"];
export function detectKind(headers: string[]): ImportKind | null {
  return (
    DETECT_ORDER.find((k) => {
      const cols = mapColumns(headers, COLUMNS[k] as Record<string, readonly string[]> as Record<string, string[]>);
      return REQUIRED[k].every((group) => group.some((f) => cols[f] !== -1));
    }) ?? null
  );
}

export async function runImport(
  adminId: string,
  requested: ImportKind | "auto",
  file: File,
  dryRun: boolean,
  ip: string | null,
  /** Checks the admin may import this kind (called once the kind is known, before anything is read). */
  allow: (kind: ImportKind) => void,
): Promise<ImportResult> {
  const workplaceId = await workplaceIdOf(adminId);
  const { headers, rows } = await readSheet(file);
  const kind = requested === "auto" ? detectKind(headers) : requested;
  if (!kind) throw new AppError("import_unknown_kind", 422);
  allow(kind);
  const cols = mapColumns(headers, COLUMNS[kind] as Record<string, readonly string[]> as Record<string, string[]>);
  const missingColumns = REQUIRED[kind].filter((group) => group.every((f) => cols[f] === -1)).map((group) => group.join(" / "));
  const empty: ImportResult = { kind, dryRun, total: rows.length, ready: 0, problems: rows.length, missingColumns, rows: [] };
  if (missingColumns.length) return empty;

  const get = (r: SheetRow, f: string) => (cols[f] === undefined || cols[f] === -1 ? null : (r.values[cols[f]!] ?? null));
  const staff: Staff[] = await db.user.findMany({ where: staffWhere(workplaceId), select: { id: true, name: true, phone: true } });

  /** The person a row is about: by phone, else by exact name. */
  const findPerson = (r: SheetRow): Staff | ImportRow["code"] => {
    const rawPhone = text(get(r, "phone"));
    if (rawPhone) {
      const p = phoneSchema.safeParse(rawPhone);
      if (!p.success) return "invalid_phone";
      return staff.find((s) => s.phone === p.data) ?? "import_staff_not_found";
    }
    const name = text(get(r, "name")).toLowerCase();
    if (!name) return "import_who_missing";
    const matches = staff.filter((s) => s.name.toLowerCase() === name);
    if (matches.length > 1) return "import_name_twice";
    return matches[0] ?? "import_staff_not_found";
  };
  const whoOf = (r: SheetRow) => text(get(r, "name")) || text(get(r, "phone")) || "—";

  const out: ImportRow[] = [];
  const handlers: Record<ImportKind, (r: SheetRow) => Promise<ImportRow>> = {
    staff: async (r) => {
      const who = whoOf(r);
      const phone = phoneSchema.safeParse(text(get(r, "phone")));
      if (!phone.success) return { row: r.row, who, detail: text(get(r, "phone")), status: "error", code: "invalid_phone" };
      const joinedRaw = get(r, "joined");
      const joinedOn = text(joinedRaw) ? parseDate(joinedRaw) : "";
      if (joinedOn === null) return { row: r.row, who, detail: text(joinedRaw), status: "error", code: "import_bad_date" };
      const salaryRaw = get(r, "salary");
      const salary = text(salaryRaw) ? parseMoney(salaryRaw) : null;
      if (text(salaryRaw) && (salary === null || salary < 0)) return { row: r.row, who, detail: text(salaryRaw), status: "error", code: "import_bad_amount" };
      const input = {
        name: text(get(r, "name")),
        phone: phone.data,
        designation: text(get(r, "role")),
        joinedOn,
        ...(salary !== null ? { salaryRupees: Math.round(salary) } : {}),
      };
      const detail = [input.phone, input.designation, joinedOn, salary !== null ? rupees(salary) : ""].filter(Boolean).join(" · ");
      const existing = staff.find((s) => s.phone === phone.data);
      if (existing) {
        const upd = updateStaffSchema.safeParse({ ...input, name: input.name || undefined, designation: input.designation || undefined, joinedOn: joinedOn || undefined });
        if (!upd.success) return { row: r.row, who, detail, status: "error", code: upd.error.issues[0]?.message ?? "invalid_input" };
        if (!dryRun) await updateStaff(adminId, existing.id, upd.data, ip);
        return { row: r.row, who: existing.name, detail, status: "update" };
      }
      const create = createStaffSchema.safeParse(input);
      if (!create.success) return { row: r.row, who, detail, status: "error", code: create.error.issues[0]?.message ?? "invalid_input" };
      const taken = await db.user.findUnique({ where: { phone: phone.data }, select: { id: true } });
      if (taken) return { row: r.row, who, detail, status: "error", code: "phone_taken" };
      if (!dryRun) {
        const made = await createStaff(adminId, create.data, ip);
        staff.push({ id: made.id, name: create.data.name, phone: create.data.phone });
      } else staff.push({ id: `new-${r.row}`, name: create.data.name, phone: create.data.phone });
      return { row: r.row, who, detail, status: "create" };
    },

    attendance: async (r) => {
      const person = findPerson(r);
      const who = typeof person === "object" ? person.name : whoOf(r);
      if (typeof person !== "object") return { row: r.row, who, detail: "", status: "error", code: person };
      const date = parseDate(get(r, "date"));
      if (!date) return { row: r.row, who, detail: text(get(r, "date")), status: "error", code: "import_bad_date" };
      const inRaw = get(r, "in");
      const outRaw = get(r, "out");
      // "Absent" / "Leave" rows: nothing to store (absence is worked out from no check-in).
      if (!text(inRaw) && /^(a|ab|absent|l|leave|off|holiday|h|sunday|s|-)$/i.test(text(get(r, "status")))) {
        return { row: r.row, who, detail: `${date} · ${text(get(r, "status"))}`, status: "skip", code: "import_not_present" };
      }
      const checkIn = parseTime(inRaw);
      const checkOut = text(outRaw) ? parseTime(outRaw) : null;
      if (!checkIn) return { row: r.row, who, detail: `${date} · ${text(inRaw)}`, status: "error", code: "import_bad_time" };
      if (text(outRaw) && !checkOut) return { row: r.row, who, detail: `${date} · ${text(outRaw)}`, status: "error", code: "import_bad_time" };
      const night = parseBool(get(r, "night"));
      const detail = `${date} · ${checkIn}–${checkOut ?? "…"}${night ? " · night" : ""}`;
      if (date > todayWorkDate()) return { row: r.row, who, detail, status: "error", code: "time_in_future" };
      const schedule = await scheduleFor(workplaceId, date);
      if (checkOut) {
        const a = instantInWorkDay(date, checkIn, schedule.dayCutoff);
        const b = checkOutInstantInWorkDay(date, checkOut, schedule.dayCutoff);
        if (b <= a) return { row: r.row, who, detail, status: "error", code: "invalid_range" };
      }
      const run = await db.salaryRun.findUnique({ where: { workplaceId_month: { workplaceId, month: date.slice(0, 7) } }, select: { status: true } });
      if (run?.status === "LOCKED") return { row: r.row, who, detail, status: "error", code: "month_locked", params: { month: date.slice(0, 7) } };
      const existing = await db.attendanceSession.findUnique({ where: { userId_workDate: { userId: person.id, workDate: dateColumn(date) } }, select: { id: true } });
      if (existing) return { row: r.row, who, detail, status: "skip", code: "import_day_exists" };
      if (!dryRun) {
        await writeDay({
          userId: person.id,
          workplaceId,
          workDate: date,
          checkIn,
          checkOut,
          nightShift: night,
          flag: "imported",
          note: text(get(r, "note")) || "Imported from Excel",
        });
      }
      return { row: r.row, who, detail, status: "add" };
    },

    salary: async (r) => {
      const person = findPerson(r);
      const who = typeof person === "object" ? person.name : whoOf(r);
      if (typeof person !== "object") return { row: r.row, who, detail: "", status: "error", code: person };
      const month = parseMonth(get(r, "month"));
      if (!month) return { row: r.row, who, detail: text(get(r, "month")), status: "error", code: "import_bad_month" };
      if (month >= todayWorkDate().slice(0, 7)) return { row: r.row, who, detail: month, status: "error", code: "import_month_not_past" };
      const nums = { salary: get(r, "salary"), deductions: get(r, "deductions"), bonus: get(r, "bonus"), net: get(r, "net") };
      const parsed = Object.fromEntries(Object.entries(nums).map(([k, v]) => [k, text(v) ? parseMoney(v) : undefined])) as Record<keyof typeof nums, number | null | undefined>;
      const bad = Object.entries(parsed).find(([, v]) => v === null);
      if (bad) return { row: r.row, who, detail: `${month} · ${text(nums[bad[0] as keyof typeof nums])}`, status: "error", code: "import_bad_amount" };
      const deductions = Math.abs(parsed.deductions ?? 0);
      const bonus = parsed.bonus ?? 0;
      const monthly = parsed.salary ?? (parsed.net ?? 0) + deductions - bonus;
      const net = parsed.net ?? monthly - deductions + bonus;
      if (monthly < 0 || net < 0) return { row: r.row, who, detail: month, status: "error", code: "import_bad_amount" };
      const detail = `${month} · ${rupees(monthly)} − ${rupees(deductions)}${bonus ? ` ${bonus > 0 ? "+" : "−"} ${rupees(Math.abs(bonus))}` : ""} = ${rupees(net)}`;
      const run = await db.salaryRun.findUnique({ where: { workplaceId_month: { workplaceId, month } }, include: { lines: { where: { userId: person.id }, select: { id: true } } } });
      if (run && run.status !== "LOCKED") return { row: r.row, who, detail, status: "error", code: "import_month_in_app", params: { month } };
      if (run?.lines.length) return { row: r.row, who, detail, status: "skip", code: "import_payslip_exists" };
      if (!dryRun) {
        const paise = (n: number) => Math.round(n * 100);
        const breakdown: SalaryBreakdown = {
          month,
          daysInMonth: daysInMonth(month),
          employedDays: 0,
          workedDays: 0,
          weeklyOffDays: 0,
          holidayDays: 0,
          sundayWorkDays: 0,
          paidLeaveDays: 0,
          unpaidLeaveDays: 0,
          absentDays: 0,
          halfDaysUncovered: 0,
          lateMarks: 0,
          earlyMarks: 0,
          lateDeductionDays: 0,
          earlyDeductionDays: 0,
          deductionDays: 0,
          nightShifts: 0,
          monthlySalaryPaise: paise(monthly),
          dailyRatePaise: Math.round(paise(monthly) / 30),
          basePaise: paise(monthly),
          deductionPaise: paise(deductions),
          nightPayPaise: 0,
          adjustmentPaise: paise(bonus),
          netPaise: paise(net),
          imported: true,
          importNote: text(get(r, "note")) || null,
        };
        const saved = await db.salaryRun.upsert({
          where: { workplaceId_month: { workplaceId, month } },
          update: {},
          create: { workplaceId, month, status: "LOCKED", lockedAt: new Date(), lockedById: adminId },
        });
        await db.salaryLine.create({
          data: {
            runId: saved.id,
            userId: person.id,
            monthlySalaryPaise: breakdown.monthlySalaryPaise,
            basePaise: breakdown.basePaise,
            deductionPaise: breakdown.deductionPaise,
            nightPayPaise: 0,
            adjustmentPaise: breakdown.adjustmentPaise,
            netPaise: breakdown.netPaise,
            breakdown,
          },
        });
      }
      return { row: r.row, who, detail, status: "add" };
    },

    adjustments: async (r) => {
      const person = findPerson(r);
      const who = typeof person === "object" ? person.name : whoOf(r);
      if (typeof person !== "object") return { row: r.row, who, detail: "", status: "error", code: person };
      const month = parseMonth(get(r, "month"));
      if (!month) return { row: r.row, who, detail: text(get(r, "month")), status: "error", code: "import_bad_month" };
      const raw = parseMoney(get(r, "amount"));
      if (raw === null || raw === 0) return { row: r.row, who, detail: `${month} · ${text(get(r, "amount"))}`, status: "error", code: "import_bad_amount" };
      const cut = /^(d|deduction|deduct|cut|fine|advance|minus|-)/i.test(text(get(r, "type")));
      const amount = cut ? -Math.abs(raw) : raw;
      const note = text(get(r, "note")) || (amount > 0 ? "Bonus (imported)" : "Deduction (imported)");
      const detail = `${month} · ${amount > 0 ? "+" : "−"} ${rupees(Math.abs(amount))} · ${note}`;
      if (month > todayWorkDate().slice(0, 7)) return { row: r.row, who, detail, status: "error", code: "month_in_future" };
      const run = await db.salaryRun.findUnique({ where: { workplaceId_month: { workplaceId, month } }, select: { status: true } });
      if (run?.status === "LOCKED") return { row: r.row, who, detail, status: "error", code: "month_locked", params: { month } };
      const input = adjustmentSchema.safeParse({ userId: person.id, amountRupees: amount, note });
      if (!input.success) return { row: r.row, who, detail, status: "error", code: input.error.issues[0]?.message ?? "invalid_input" };
      if (!dryRun) await addAdjustment(adminId, month, input.data, ip);
      return { row: r.row, who, detail, status: "add" };
    },
  };

  for (const r of rows) {
    try {
      out.push(await handlers[kind](r));
    } catch (err) {
      const code = err instanceof AppError ? err.code : "generic";
      out.push({ row: r.row, who: whoOf(r), detail: "", status: "error", code, params: err instanceof AppError ? (err.details as Record<string, string | number>) : undefined });
    }
  }

  const ready = out.filter((r) => r.status !== "error" && r.status !== "skip").length;
  if (!dryRun && ready > 0) {
    await audit({ actorId: adminId, action: `import.${kind}`, entityType: "import", entityId: workplaceId, after: { file: file.name, rows: rows.length, saved: ready }, ipAddress: ip });
  }
  return { kind, dryRun, total: rows.length, ready, problems: rows.length - ready, missingColumns, rows: out };
}

