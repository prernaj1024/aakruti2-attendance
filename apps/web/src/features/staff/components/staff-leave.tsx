"use client";

import { useState, type FormEvent } from "react";
import type { LeaveBalance } from "@aakruti/core/leave";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, Button, Card, Dialog, FormField, Input, Select, Skeleton } from "@aakruti/ui";
import { formatDate, formatDays } from "@/features/attendance/components/format";
import { leaveTypeName } from "@/features/leave/components/my-leave";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; staffId: string; name: string };

/** Staff profile: leave balances, with a per-person adjustment (+/− days, with a note). */
export function StaffLeave({ t, locale, staffId, name }: Props) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const { data, error, setData } = useApiData<{ balances: LeaveBalance[] }>(t, `/staff/${staffId}/leave`);
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ledgerTypes = data?.balances.filter((b) => b.type.balanceKind === "LEDGER") ?? [];

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError(null);
    try {
      setData(
        await api<{ balances: LeaveBalance[] }>(`/staff/${staffId}/leave`, {
          body: { leaveTypeId: String(f.get("leaveTypeId")), days: Number(f.get("days")), note: String(f.get("note") ?? "") },
        }),
      );
      setOpen(false);
      setNotice(t.staff.adjusted);
    } catch (err) {
      setFormError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-md font-bold">{t.staff.leaveSection}</h2>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)} disabled={ledgerTypes.length === 0}>
          {t.staff.adjust}
        </Button>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {!data ? (
        <Skeleton className="h-24" />
      ) : (
        <dl className="grid grid-cols-2 gap-2">
          {data.balances
            .filter((b) => b.available !== null)
            .map((b) => (
              <div key={b.type.id} className="flex flex-col rounded-lg bg-surface-muted px-3 py-2.5">
                <dt className="text-xs text-text-muted">{leaveTypeName(b.type, locale)}</dt>
                <dd className="text-xl font-extrabold tabular-nums">{formatDays(b.available ?? 0)}</dd>
                {b.pending > 0 && <dd className="text-xs text-status-warning">{format(t.leave.pendingDays, { n: formatDays(b.pending) })}</dd>}
                {b.expiries?.[0] && <dd className="text-xs text-text-muted">{format(t.leave.expires, { n: 1, date: formatDate(b.expiries[0], locale) })}</dd>}
              </div>
            ))}
        </dl>
      )}
      <Dialog open={open} onOpenChange={setOpen} title={format(t.staff.adjustTitle, { name })} closeLabel={t.common.close}>
        <form ref={watchForm} onSubmit={save} method="post" className="flex flex-col gap-4" noValidate>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <FormField label={t.leave.type}>
            <Select name="leaveTypeId" options={ledgerTypes.map((b) => ({ value: b.type.id, label: leaveTypeName(b.type, locale) }))} />
          </FormField>
          <FormField label={t.staff.adjustDays} hint={t.staff.adjustHint}>
            <Input name="days" type="number" step={0.5} className="max-w-32 font-en" />
          </FormField>
          <FormField label={t.common.note}>
            <Input name="note" placeholder={t.staff.adjustNote} />
          </FormField>
          <Button type="submit" loading={busy} disabled={!formDirty}>
            {t.common.save}
          </Button>
        </form>
      </Dialog>
    </Card>
  );
}
