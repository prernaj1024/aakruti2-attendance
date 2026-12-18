import "server-only";
import ExcelJS from "exceljs";
import type { ImportKind } from "@aakruti/core/salary";

type Column = { header: string; width: number; numFmt?: string; example: (string | number | Date)[] };

/** The columns of each template (English headers; the importer also accepts many other names). */
const TEMPLATES: Record<ImportKind, { title: string; help: string[]; columns: Column[] }> = {
  staff: {
    title: "Staff list",
    help: [
      "One row per person. Name and Phone are required.",
      "A phone number already in the app updates that person (role, joining date, salary).",
      "A new phone number adds a new staff member. Their 4-digit PIN: open the person in Staff, then Show PIN.",
      "Joining date: 01-09-2026, 1 Sep 2026 or an Excel date. Salary: monthly, in rupees.",
    ],
    columns: [
      { header: "Name", width: 24, example: ["Ramesh Kumar", "Sunita Devi"] },
      { header: "Phone", width: 14, numFmt: "@", example: ["9876543210", "9123456780"] },
      { header: "Role", width: 16, example: ["Polisher", "Setter"] },
      { header: "Joining date", width: 14, numFmt: "dd-mmm-yyyy", example: [new Date(Date.UTC(2024, 3, 1)), new Date(Date.UTC(2025, 0, 15))] },
      { header: "Monthly salary (₹)", width: 18, numFmt: "#,##0", example: [15000, 18000] },
    ],
  },
  attendance: {
    title: "Attendance",
    help: [
      "One row per person per day they came. Phone (or exact Name), Date and Check-in are required.",
      "Late marks, half days, early leaves and night pay are worked out with today's shift rules.",
      "Absent / leave days can be left out — or write Absent in Status; they are not stored.",
      "Days that already have attendance in the app are skipped. Months already locked can't take new days.",
      "Time: 9:05 am, 18:30 or an Excel time. A check-out up to 2:00 am counts as the same night.",
    ],
    columns: [
      { header: "Phone", width: 14, numFmt: "@", example: ["9876543210", "9876543210"] },
      { header: "Name", width: 22, example: ["Ramesh Kumar", "Ramesh Kumar"] },
      { header: "Date", width: 14, numFmt: "dd-mmm-yyyy", example: [new Date(Date.UTC(2026, 7, 3)), new Date(Date.UTC(2026, 7, 4))] },
      { header: "Check-in", width: 11, example: ["9:02 am", "9:45 am"] },
      { header: "Check-out", width: 11, example: ["6:10 pm", "11:30 pm"] },
      { header: "Night shift (yes/no)", width: 18, example: ["no", "yes"] },
      { header: "Status", width: 10, example: ["", ""] },
      { header: "Note", width: 28, example: ["", "Bridal order"] },
    ],
  },
  salary: {
    title: "Past salaries",
    help: [
      "One row per person per month already paid before the app. They become that month's payslips.",
      "Phone (or exact Name), Month and either Monthly salary or Net pay are required.",
      "Net pay is worked out (salary − deductions + bonus) if left empty.",
      "Only past months. A person who already has a payslip for that month is skipped.",
    ],
    columns: [
      { header: "Phone", width: 14, numFmt: "@", example: ["9876543210", "9123456780"] },
      { header: "Name", width: 22, example: ["Ramesh Kumar", "Sunita Devi"] },
      { header: "Month", width: 12, numFmt: "@", example: ["Aug 2026", "Aug 2026"] },
      { header: "Monthly salary (₹)", width: 18, numFmt: "#,##0", example: [15000, 18000] },
      { header: "Deductions (₹)", width: 15, numFmt: "#,##0", example: [500, 0] },
      { header: "Bonus (₹)", width: 12, numFmt: "#,##0", example: [0, 1000] },
      { header: "Net pay (₹)", width: 13, numFmt: "#,##0", example: [14500, 19000] },
      { header: "Note", width: 28, example: ["1 day absent", "Raksha Bandhan bonus"] },
    ],
  },
  adjustments: {
    title: "Bonus and deductions",
    help: [
      "One row per bonus or deduction. Phone (or exact Name), Month and Amount are required.",
      "Use a minus amount, or write Deduction in Type, to take money off (advance, fine).",
      "The month must not be locked yet. Each row shows on that person's payslip with its note.",
    ],
    columns: [
      { header: "Phone", width: 14, numFmt: "@", example: ["9876543210", "9123456780"] },
      { header: "Name", width: 22, example: ["Ramesh Kumar", "Sunita Devi"] },
      { header: "Month", width: 12, numFmt: "@", example: ["Oct 2026", "Oct 2026"] },
      { header: "Amount (₹)", width: 12, numFmt: "#,##0", example: [1000, 2000] },
      { header: "Type (bonus/deduction)", width: 22, example: ["bonus", "deduction"] },
      { header: "Note", width: 30, example: ["Diwali bonus", "Salary advance"] },
    ],
  },
};

/** An empty "Data" sheet to fill in, an "Example" sheet and a "How to fill" sheet. */
export async function importTemplate(kind: ImportKind): Promise<{ file: Buffer; name: string }> {
  const t = TEMPLATES[kind];
  const wb = new ExcelJS.Workbook();
  wb.creator = "AAKRUTI";
  const head = (ws: ExcelJS.Worksheet) => {
    ws.columns = t.columns.map((c) => ({ header: c.header, width: c.width, style: c.numFmt ? { numFmt: c.numFmt } : {} }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB8892E" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };

  const data = wb.addWorksheet("Data");
  head(data);
  const example = wb.addWorksheet("Example");
  head(example);
  for (let i = 0; i < t.columns[0]!.example.length; i++) example.addRow(t.columns.map((c) => c.example[i] ?? ""));

  const help = wb.addWorksheet("How to fill");
  help.getColumn(1).width = 110;
  help.addRow([`AAKRUTI — ${t.title} import`]).font = { bold: true, size: 14 };
  help.addRow([]);
  help.addRow(["Fill the “Data” sheet (keep the first row as it is), save, and upload it in Salary → Bulk add."]);
  for (const line of t.help) help.addRow([`• ${line}`]);
  help.addRow([]);
  help.addRow(["The “Example” sheet shows filled-in rows. It is not imported."]);

  const file = Buffer.from(await wb.xlsx.writeBuffer());
  return { file, name: `aakruti-${kind}-template.xlsx` };
}
