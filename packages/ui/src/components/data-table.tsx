import type { Key, ReactNode } from "react";
import { cn } from "../lib/cn";

export type DataTableColumn<Row> = {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  align?: "left" | "right" | "center";
  /** Extra classes for this column's cells, e.g. a fixed width. */
  className?: string;
};

export type DataTableProps<Row> = {
  columns: DataTableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => Key;
  /** Accessible table name (visually hidden). */
  caption: string;
  /** Shown instead of rows when there are none. */
  empty?: ReactNode;
  /** Above the table: title, search, filters. */
  toolbar?: ReactNode;
  /** Below the table: "Showing 1–10 of 86", pagination, export. */
  footer?: ReactNode;
  /** Minimum table width before it scrolls sideways on small screens. */
  minWidth?: number;
  className?: string;
};

const alignClass = { left: "text-left", right: "text-right", center: "text-center" } as const;

/**
 * Presentational table. Filtering, searching and paging are done by the caller
 * (usually on the server), so the same table works for 20 or 2,000 rows.
 */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  caption,
  empty,
  toolbar,
  footer,
  minWidth = 720,
  className,
}: DataTableProps<Row>) {
  return (
    <section className={cn("overflow-hidden rounded-xl border border-border bg-surface", className)}>
      {toolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">{toolbar}</div>
      )}
      {rows.length === 0 && empty ? (
        empty
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm" style={{ minWidth }}>
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="text-xs text-text-muted">
                {columns.map((col) => (
                  <th
                    key={col.id}
                    scope="col"
                    className={cn("px-3 py-3 font-semibold first:pl-5 last:pr-5", alignClass[col.align ?? "left"], col.className)}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={rowKey(row)} className="border-t border-surface-muted">
                  {columns.map((col) => (
                    <td
                      key={col.id}
                      className={cn("px-3 py-3 align-middle first:pl-5 last:pr-5", alignClass[col.align ?? "left"], col.className)}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-sm text-text-muted">
          {footer}
        </div>
      )}
    </section>
  );
}
