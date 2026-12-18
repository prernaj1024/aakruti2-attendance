import "server-only";
import ExcelJS from "exceljs";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { PayslipView, SalaryRunResponse } from "@aakruti/core/salary";

/**
 * Files for the office: the month's salary sheet (Excel) and a payslip (PDF).
 * The PDF uses the built-in Helvetica font, so it is in English; the in-app
 * payslip page follows the reader's language.
 */

const rupees = (paise: number) => paise / 100;
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

export async function salarySheet(run: SalaryRunResponse): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "AAKRUTI";
  const ws = wb.addWorksheet(`Salary ${run.month}`, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  ws.columns = [
    { header: "Name", key: "name", width: 24 },
    { header: "Role", key: "role", width: 14 },
    { header: "Monthly salary (₹)", key: "salary", width: 16 },
    { header: "Daily rate (₹)", key: "rate", width: 12 },
    { header: "Days employed", key: "employed", width: 12 },
    { header: "Worked days", key: "worked", width: 11 },
    { header: "Sundays", key: "sundays", width: 9 },
    { header: "Holidays", key: "holidays", width: 9 },
    { header: "Sunday work", key: "sundayWork", width: 11 },
    { header: "Paid leave", key: "paidLeave", width: 10 },
    { header: "Unpaid leave", key: "unpaidLeave", width: 11 },
    { header: "Absent", key: "absent", width: 8 },
    { header: "Half days not covered", key: "half", width: 12 },
    { header: "Late marks", key: "late", width: 9 },
    { header: "Early leaves", key: "early", width: 10 },
    { header: "Deduction days", key: "dedDays", width: 11 },
    { header: "Base (₹)", key: "base", width: 12 },
    { header: "Deductions (₹)", key: "ded", width: 13 },
    { header: "Night shifts", key: "nights", width: 10 },
    { header: "Night pay (₹)", key: "night", width: 12 },
    { header: "Adjustments (₹)", key: "adj", width: 13 },
    { header: "Net pay (₹)", key: "net", width: 13 },
    { header: "Notes", key: "notes", width: 40 },
  ];
  for (const l of run.lines) {
    const b = l.breakdown;
    ws.addRow(
      b
        ? {
            name: l.name,
            role: l.designation ?? "",
            salary: rupees(b.monthlySalaryPaise),
            rate: rupees(b.dailyRatePaise),
            employed: b.employedDays,
            worked: b.workedDays,
            sundays: b.weeklyOffDays,
            holidays: b.holidayDays,
            sundayWork: b.sundayWorkDays,
            paidLeave: b.paidLeaveDays,
            unpaidLeave: b.unpaidLeaveDays,
            absent: b.absentDays,
            half: b.halfDaysUncovered,
            late: b.lateMarks,
            early: b.earlyMarks,
            dedDays: b.deductionDays,
            base: rupees(b.basePaise),
            ded: rupees(b.deductionPaise),
            nights: b.nightShifts,
            night: rupees(b.nightPayPaise),
            adj: rupees(b.adjustmentPaise),
            net: rupees(b.netPaise),
            notes: l.adjustments.map((a) => `${a.amountPaise >= 0 ? "+" : ""}${rupees(a.amountPaise)}: ${a.note}`).join("; "),
          }
        : { name: l.name, role: l.designation ?? "", notes: "Monthly salary not set" },
    );
  }
  const total = ws.addRow({
    name: "Total",
    ded: rupees(run.totals.deductions),
    night: rupees(run.totals.night),
    net: rupees(run.totals.net),
  });
  total.font = { bold: true };
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).alignment = { wrapText: true, vertical: "middle" };
  ws.getRow(1).height = 32;
  for (const key of ["salary", "rate", "base", "ded", "night", "adj", "net"]) ws.getColumn(key).numFmt = "#,##0.00";
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function payslipPdf(p: PayslipView): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Payslip ${p.month} — ${p.staff.name}`);
  doc.setCreator("AAKRUTI");
  const page = doc.addPage([595, 842]); // A4
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const brown = rgb(0.24, 0.16, 0.1);
  const muted = rgb(0.42, 0.36, 0.29);
  const gold = rgb(0.72, 0.53, 0.04);
  // Helvetica can't draw ₹ or Devanagari: use "Rs." and drop anything else outside Latin-1.
  // The built-in PDF font only has Latin-1: swap common punctuation for plain look-alikes first.
  const safe = (s: string) =>
    s
      .replace(/₹/g, "Rs. ")
      .replace(/[–—]/g, "-")
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/…/g, "...")
      .replace(/[^\x20-\xFF]/g, "?");
  const money = (paise: number) =>
    `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  const text = (pg: PDFPage, s: string, x: number, y: number, font: PDFFont = regular, size = 10, color = brown) =>
    pg.drawText(safe(s), { x, y, size, font, color });
  const right = (pg: PDFPage, s: string, xRight: number, y: number, font: PDFFont = regular, size = 10, color = brown) =>
    pg.drawText(safe(s), { x: xRight - font.widthOfTextAtSize(safe(s), size), y, size, font, color });

  let y = 790;
  text(page, "AAKRUTI", 48, y, bold, 22, gold);
  right(page, "PAYSLIP", 547, y, bold, 14);
  y -= 18;
  text(page, safe(p.workplaceName), 48, y, regular, 10, muted);
  right(page, monthLabel(p.month), 547, y, regular, 11);
  y -= 14;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: gold });

  y -= 28;
  const b = p.breakdown;
  const details: [string, string][] = [
    ["Name", p.staff.name],
    ["Role", p.staff.designation ?? "-"],
    ["Phone", p.staff.phone ?? "-"],
    ["Joined", p.staff.joinedOn ?? "-"],
    ["Monthly salary", money(b.monthlySalaryPaise)],
    ["Daily rate (salary / 30)", money(b.dailyRatePaise)],
  ];
  for (let i = 0; i < details.length; i += 2) {
    for (let j = 0; j < 2 && i + j < details.length; j++) {
      const [k, v] = details[i + j]!;
      const x = j === 0 ? 48 : 310;
      text(page, k, x, y, regular, 9, muted);
      text(page, v, x, y - 13, bold, 11);
    }
    y -= 36;
  }

  const table = (title: string, rows: [string, string][]) => {
    y -= 6;
    text(page, title, 48, y, bold, 11, gold);
    y -= 8;
    page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 0.5, color: muted });
    for (const [k, v] of rows) {
      y -= 18;
      text(page, k, 48, y);
      right(page, v, 547, y);
    }
    y -= 14;
  };

  if (b.imported) {
    // From the old Excel records: only the money is known.
    text(page, safe(`From earlier records (imported)${b.importNote ? ` - ${b.importNote}` : ""}`), 48, y, regular, 10, muted);
    y -= 14;
    table("Pay", [
      ["Monthly salary", money(b.monthlySalaryPaise)],
      ["Deductions", `- ${money(b.deductionPaise)}`],
      ["Bonus / other", `${b.adjustmentPaise >= 0 ? "+" : "-"} ${money(Math.abs(b.adjustmentPaise))}`],
    ]);
  } else {
    table("Attendance", [
      ["Days employed this month", `${b.employedDays} of ${b.daysInMonth}`],
      ["Days worked", String(b.workedDays)],
      ["Sundays (paid)", String(b.weeklyOffDays)],
      ["Festival holidays (paid)", String(b.holidayDays)],
      ["Sunday work (recorded; comp-off earned separately)", String(b.sundayWorkDays)],
      ["Paid leave", String(b.paidLeaveDays)],
      ["Late marks / early leaves", `${b.lateMarks} / ${b.earlyMarks}`],
      ["Night shifts paid", String(b.nightShifts)],
    ]);

    const deductions: [string, string][] = [
      ["Unpaid leave (days)", String(b.unpaidLeaveDays)],
      ["Absent (days)", String(b.absentDays)],
      ["Half days not covered by leave (days)", String(b.halfDaysUncovered)],
      ["1/2 day per 3 late marks (days)", String(b.lateDeductionDays)],
      ["1/2 day per 3 early leaves (days)", String(b.earlyDeductionDays)],
    ];
    table("Deductions", deductions);

    const pay: [string, string][] = [
      ["Base pay", money(b.basePaise)],
      [`Deductions (${b.deductionDays} days x daily rate)`, `- ${money(b.deductionPaise)}`],
      [`Night-shift pay (${b.nightShifts} nights)`, `+ ${money(b.nightPayPaise)}`],
      ...p.adjustments.map<[string, string]>((a) => [`Adjustment: ${a.note}`, `${a.amountPaise >= 0 ? "+" : "-"} ${money(Math.abs(a.amountPaise))}`]),
    ];
    table("Pay", pay);
  }

  page.drawRectangle({ x: 48, y: y - 30, width: 499, height: 40, color: rgb(0.98, 0.95, 0.86) });
  text(page, "Net pay", 62, y - 15, bold, 13);
  right(page, money(b.netPaise), 533, y - 15, bold, 15);
  y -= 70;

  text(page, `Locked on ${new Date(p.lockedAt).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}. Generated by the AAKRUTI app.`, 48, y, regular, 8, muted);
  return doc.save();
}
