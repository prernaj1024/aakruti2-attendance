import type { SalaryBreakdown } from "@aakruti/core/salary";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { cn } from "@aakruti/ui";
import { formatDays, formatRupees } from "@/features/attendance/components/format";

type Props = {
  t: Messages;
  locale: Locale;
  b: SalaryBreakdown;
  adjustments: { amountPaise: number; note: string }[];
  /** Admin view shows the monthly salary and daily rate too. */
  showRates?: boolean;
};

function Row({ label, value, tone, strong }: { label: string; value: string; tone?: "minus" | "plus"; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-2", strong && "font-bold")}>
      <dt className={cn("text-sm", !strong && "text-text-muted")}>{label}</dt>
      <dd
        className={cn(
          "text-sm font-semibold tabular-nums",
          tone === "minus" && "text-status-danger",
          tone === "plus" && "text-status-success",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Every number on a payslip, grouped as attendance and pay. Used by staff and admin views. */
export function PayslipBreakdown({ t, locale, b, adjustments, showRates = true }: Props) {
  const p = t.payslip;
  const rupees = (paise: number) => formatRupees(paise, locale);
  const d = (n: number) => formatDays(n);
  // From the old Excel records: only the money is known, not the days.
  if (b.imported) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-md bg-surface-muted px-3 py-2 text-sm text-text-muted">
          {p.importedNote}
          {b.importNote ? ` · ${b.importNote}` : ""}
        </p>
        <section>
          <h3 className="border-b border-border pb-2 text-xs font-bold tracking-wide text-text-muted uppercase">{p.pay}</h3>
          <dl className="divide-y divide-surface-muted">
            <Row label={p.monthlySalary} value={rupees(b.monthlySalaryPaise)} />
            {b.deductionPaise > 0 && <Row label={p.importedDeductions} value={`− ${rupees(b.deductionPaise)}`} tone="minus" />}
            {b.adjustmentPaise !== 0 && (
              <Row
                label={p.importedBonus}
                value={`${b.adjustmentPaise > 0 ? "+" : "−"} ${rupees(Math.abs(b.adjustmentPaise))}`}
                tone={b.adjustmentPaise > 0 ? "plus" : "minus"}
              />
            )}
          </dl>
          <div className="mt-3 flex items-center justify-between rounded-lg bg-primary-soft px-4 py-3.5">
            <span className="font-bold">{p.net}</span>
            <span className="text-2xl font-extrabold tabular-nums">{rupees(b.netPaise)}</span>
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <section>
        <h3 className="border-b border-border pb-2 text-xs font-bold tracking-wide text-text-muted uppercase">{p.attendance}</h3>
        <dl className="divide-y divide-surface-muted">
          <Row label={p.employed} value={format(p.ofDays, { n: b.employedDays, total: b.daysInMonth })} />
          <Row label={p.worked} value={d(b.workedDays)} />
          <Row label={p.sundays} value={d(b.weeklyOffDays)} />
          {b.holidayDays > 0 && <Row label={p.holidays} value={d(b.holidayDays)} />}
          {b.sundayWorkDays > 0 && <Row label={p.sundayWork} value={d(b.sundayWorkDays)} />}
          {b.paidLeaveDays > 0 && <Row label={p.paidLeave} value={d(b.paidLeaveDays)} />}
          {b.unpaidLeaveDays > 0 && <Row label={p.unpaidLeave} value={d(b.unpaidLeaveDays)} tone="minus" />}
          {b.absentDays > 0 && <Row label={p.absent} value={d(b.absentDays)} tone="minus" />}
          {b.halfDaysUncovered > 0 && <Row label={p.halfDays} value={d(b.halfDaysUncovered)} tone="minus" />}
          <Row label={p.lateMarks} value={String(b.lateMarks)} />
          {b.lateDeductionDays > 0 && <Row label={p.lateDeduction} value={d(b.lateDeductionDays)} tone="minus" />}
          <Row label={p.earlyMarks} value={String(b.earlyMarks)} />
          {b.earlyDeductionDays > 0 && <Row label={p.earlyDeduction} value={d(b.earlyDeductionDays)} tone="minus" />}
        </dl>
      </section>
      <section>
        <h3 className="border-b border-border pb-2 text-xs font-bold tracking-wide text-text-muted uppercase">{p.pay}</h3>
        <dl className="divide-y divide-surface-muted">
          {showRates && <Row label={p.monthlySalary} value={rupees(b.monthlySalaryPaise)} />}
          {showRates && <Row label={p.dailyRate} value={rupees(b.dailyRatePaise)} />}
          <Row label={p.base} value={rupees(b.basePaise)} />
          {b.deductionPaise > 0 && <Row label={format(p.deductions, { days: d(b.deductionDays) })} value={`− ${rupees(b.deductionPaise)}`} tone="minus" />}
          {b.nightPayPaise > 0 && <Row label={format(p.nightPay, { n: b.nightShifts })} value={`+ ${rupees(b.nightPayPaise)}`} tone="plus" />}
          {adjustments.map((a, i) => (
            <Row
              key={i}
              label={`${p.adjustment}: ${a.note}`}
              value={`${a.amountPaise >= 0 ? "+" : "−"} ${rupees(Math.abs(a.amountPaise))}`}
              tone={a.amountPaise >= 0 ? "plus" : "minus"}
            />
          ))}
        </dl>
        <div className="mt-3 flex items-center justify-between rounded-lg bg-primary-soft px-4 py-3.5">
          <span className="font-bold">{p.net}</span>
          <span className="text-2xl font-extrabold tabular-nums">{rupees(b.netPaise)}</span>
        </div>
      </section>
    </div>
  );
}
