"use client";

import { useState, type FormEvent } from "react";
import type { Schedule } from "@aakruti/core/attendance";
import type { LeaveTypeView } from "@aakruti/core/leave";
import type { KioskCredentials, KioskView } from "@aakruti/core/settings";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Copy,
  Dialog,
  EmptyState,
  FormField,
  Input,
  Monitor,
  Pencil,
  Plus,
  Skeleton,
  StatusPill,
  Switch,
} from "@aakruti/ui";
import { Tabs } from "@/components/tabs";
import { formatTime } from "@/features/attendance/components/format";
import { WorkshopLocation } from "@/features/attendance/components/workshop-location";
import { leaveTypeName } from "@/features/leave/components/my-leave";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { useDirtyForm } from "@/lib/use-dirty-form";

export type SettingsTab = "shift" | "leave" | "kiosks" | "workshop";
type Props = { t: Messages; locale: Locale; initialTab?: SettingsTab };

/** Admin settings: shift rules, leave types, entrance screens, workshop location. */
export function SettingsPanel({ t, locale, initialTab = "shift" }: Props) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  return (
    <div className="flex flex-col gap-5">
      <Tabs
        label={t.settings.title}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "shift", label: t.settings.tabShift },
          { value: "leave", label: t.settings.tabLeave },
          { value: "kiosks", label: t.settings.tabKiosks },
          { value: "workshop", label: t.settings.tabWorkshop },
        ]}
      />
      {tab === "shift" && <ShiftRules t={t} />}
      {tab === "leave" && <LeaveTypes t={t} locale={locale} />}
      {tab === "kiosks" && <Kiosks t={t} locale={locale} />}
      {tab === "workshop" && <WorkshopLocation t={t} />}
    </div>
  );
}

// ---------- Shift rules ----------

function ShiftRules({ t }: { t: Messages }) {
  const { data, error } = useApiData<Schedule>(t, "/settings/schedule");
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Save is enabled only once something has been changed since the last save.
  const [dirty, setDirty] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data) return;
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setNotice(null);
    try {
      await api("/settings/schedule", {
        method: "PUT",
        body: {
          shiftStart: s("shiftStart"),
          shiftEnd: s("shiftEnd"),
          earliestCheckIn: s("earliestCheckIn"),
          lateGraceMinutes: Number(s("lateGraceMinutes")),
          halfDayLine: s("halfDayLine"),
          autoCheckoutAt: s("autoCheckoutAt"),
          breaks: data.breaks.map((_, i) => ({ start: s(`break${i}Start`), end: s(`break${i}End`) })),
          nightPayTiers: data.nightPayTiers.map((_, i) => ({ from: s(`tier${i}From`), paise: Math.round(Number(s(`tier${i}Pay`)) * 100) })),
        },
      });
      setNotice({ tone: "success", text: t.settings.saved });
      setDirty(false);
    } catch (err) {
      setNotice({ tone: "danger", text: errorMessage(t, err) });
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  const time = (name: string, label: string, value: string) => (
    <FormField label={label}>
      <Input name={name} type="time" defaultValue={value} required className="font-en" />
    </FormField>
  );

  return (
    <Card className="rounded-2xl p-5 sm:p-6">
      <form
        onSubmit={save}
        onChange={() => {
          setDirty(true);
          setNotice(null);
        }}
        method="post"
        className="flex flex-col gap-6"
        noValidate
      >
        <Alert tone="info">{t.settings.shiftHint}</Alert>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          {time("shiftStart", t.settings.shiftStart, data.shiftStart)}
          {time("shiftEnd", t.settings.shiftEnd, data.shiftEnd)}
          {time("earliestCheckIn", t.settings.earliestCheckIn, data.earliestCheckIn)}
          <FormField label={t.settings.lateGrace}>
            <Input name="lateGraceMinutes" type="number" min={0} max={180} defaultValue={data.lateGraceMinutes} className="font-en" />
          </FormField>
          {time("halfDayLine", t.settings.halfDayLine, data.halfDayLine)}
          {time("autoCheckoutAt", t.settings.autoCheckout, data.autoCheckoutAt)}
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-md font-bold">{t.settings.breaks}</legend>
          {data.breaks.map((b, i) => (
            <div key={i} className="grid grid-cols-[90px_1fr_1fr] items-end gap-3">
              <span className="pb-3 text-sm font-semibold text-text-muted">{format(t.settings.breakN, { n: i + 1 })}</span>
              <Input aria-label={`${format(t.settings.breakN, { n: i + 1 })} start`} name={`break${i}Start`} type="time" defaultValue={b.start} className="font-en" />
              <Input aria-label={`${format(t.settings.breakN, { n: i + 1 })} end`} name={`break${i}End`} type="time" defaultValue={b.end} className="font-en" />
            </div>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-md font-bold">{t.settings.tiers}</legend>
          {data.nightPayTiers.map((tier, i) => (
            <div key={i} className="grid grid-cols-2 gap-3 sm:max-w-md">
              <FormField label={t.settings.tierFrom}>
                <Input name={`tier${i}From`} type="time" defaultValue={tier.from} className="font-en" />
              </FormField>
              <FormField label={t.settings.tierPay}>
                <Input name={`tier${i}Pay`} type="number" min={0} step={10} defaultValue={tier.paise / 100} className="font-en" />
              </FormField>
            </div>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={busy} disabled={!dirty}>
            {t.settings.save}
          </Button>
          {!dirty && <span className="text-sm text-text-muted">{t.settings.noChanges}</span>}
        </div>
      </form>
    </Card>
  );
}

// ---------- Leave types ----------

function LeaveTypes({ t, locale }: { t: Messages; locale: Locale }) {
  const { data, error, reload } = useApiData<{ rows: LeaveTypeView[] }>(t, "/leave/types");
  const [editing, setEditing] = useState<LeaveTypeView | null>(null);
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Skeleton className="h-72 w-full rounded-2xl" />;
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">{t.settings.leaveHint}</Alert>
      <div className="grid gap-3 sm:grid-cols-2">
        {data.rows.map((ty) => (
          <Card key={ty.id} className="flex flex-col gap-3 rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="flex items-center gap-2">
                  <span className="text-md font-bold">{leaveTypeName(ty, locale)}</span>
                  <span className="rounded bg-surface-muted px-1.5 py-0.5 font-en text-xs font-semibold text-text-muted">{ty.code}</span>
                </span>
                <span className="flex flex-wrap gap-1.5">
                  <StatusPill tone={ty.paid ? "success" : "danger"} size="sm" dot={false}>
                    {ty.paid ? t.settings.paid : t.settings.unpaid}
                  </StatusPill>
                  {!ty.active && (
                    <StatusPill tone="neutral" size="sm" dot={false}>
                      {t.staff.inactive}
                    </StatusPill>
                  )}
                </span>
              </div>
              <Button size="sm" variant="secondary" leadingIcon={<Pencil className="size-4" aria-hidden />} onClick={() => setEditing(ty)}>
                {t.common.edit}
              </Button>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {ty.balanceKind === "LEDGER" && (
                <>
                  <dt className="text-text-muted">{t.settings.monthlyCredit}</dt>
                  <dd className="font-semibold tabular-nums">{ty.monthlyCredit}</dd>
                  <dt className="text-text-muted">{t.settings.carryForward}</dt>
                  <dd className="font-semibold">{ty.carryForward ? t.common.yes : t.common.no}</dd>
                </>
              )}
              <dt className="text-text-muted">{t.settings.restricted}</dt>
              <dd className="font-semibold">
                {ty.clubbingRestricted ? (ty.clubbableWith.length ? `${t.settings.allowedWith}: ${ty.clubbableWith.join(", ")}` : t.common.yes) : t.common.no}
              </dd>
            </dl>
          </Card>
        ))}
      </div>
      <EditLeaveType
        t={t}
        locale={locale}
        type={editing}
        all={data.rows}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void reload();
        }}
      />
    </div>
  );
}

function EditLeaveType({
  t,
  locale,
  type,
  all,
  onClose,
  onSaved,
}: {
  t: Messages;
  locale: Locale;
  type: LeaveTypeView | null;
  all: LeaveTypeView[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restricted, setRestricted] = useState(false);
  const [carry, setCarry] = useState(true);
  const [active, setActive] = useState(true);
  const [allowed, setAllowed] = useState<string[]>([]);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (type && openedFor !== type.id) {
    setOpenedFor(type.id);
    setRestricted(type.clubbingRestricted);
    setCarry(type.carryForward);
    setActive(type.active);
    setAllowed(type.clubbableWith);
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!type) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/leave/types/${type.id}`, {
        method: "PATCH",
        body: {
          name: String(f.get("name") ?? ""),
          nameHi: String(f.get("nameHi") ?? ""),
          ...(type.balanceKind === "LEDGER" ? { monthlyCredit: Number(f.get("monthlyCredit") ?? 0), carryForward: carry } : {}),
          clubbingRestricted: restricted,
          clubbableWith: restricted ? allowed : [],
          active,
        },
      });
      setOpenedFor(null);
      onSaved();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={type !== null}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          setOpenedFor(null);
          onClose();
        }
      }}
      title={type ? format(t.settings.editType, { name: leaveTypeName(type, locale) }) : ""}
      closeLabel={t.common.close}
      variant="sheet"
    >
      {type && (
        <form ref={watchForm} key={type.id} onSubmit={save} method="post" className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid grid-cols-2 gap-3">
            <FormField label={t.staff.name}>
              <Input name="name" defaultValue={type.name} />
            </FormField>
            <FormField label={t.settings.nameHi}>
              <Input name="nameHi" defaultValue={type.nameHi ?? ""} className="font-hi" />
            </FormField>
          </div>
          {type.balanceKind === "LEDGER" && (
            <>
              <FormField label={t.settings.monthlyCredit}>
                <Input name="monthlyCredit" type="number" min={0} max={10} step={0.5} defaultValue={type.monthlyCredit} className="max-w-32 font-en" />
              </FormField>
              <label className="flex items-center justify-between gap-3 text-sm font-semibold">
                {t.settings.carryForward}
                <Switch checked={carry} onCheckedChange={setCarry} aria-label={t.settings.carryForward} />
              </label>
            </>
          )}
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">
            {t.settings.restricted}
            <Switch checked={restricted} onCheckedChange={setRestricted} aria-label={t.settings.restricted} />
          </label>
          {restricted && (
            <fieldset className="flex flex-col gap-2 rounded-lg bg-surface-muted p-3">
              <legend className="sr-only">{t.settings.allowedWith}</legend>
              <span className="text-xs font-semibold text-text-muted">{t.settings.allowedWith}</span>
              {all
                .filter((o) => o.id !== type.id)
                .map((o) => (
                  <label key={o.code} className="flex items-center gap-3 text-sm">
                    <Checkbox
                      checked={allowed.includes(o.code)}
                      onCheckedChange={(c) => setAllowed((cur) => (c ? [...cur, o.code] : cur.filter((x) => x !== o.code)))}
                    />
                    {leaveTypeName(o, locale)}
                  </label>
                ))}
            </fieldset>
          )}
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">
            {t.settings.active}
            <Switch checked={active} onCheckedChange={setActive} aria-label={t.settings.active} />
          </label>
          <Button type="submit" loading={busy} disabled={!formDirty}>
            {t.common.save}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

// ---------- Kiosks ----------

function Kiosks({ t, locale }: { t: Messages; locale: Locale }) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const { data, error, reload } = useApiData<{ rows: KioskView[] }>(t, "/kiosks");
  const [adding, setAdding] = useState(false);
  const [credentials, setCredentials] = useState<KioskCredentials | null>(null);
  const [confirm, setConfirm] = useState<{ kiosk: KioskView; action: "reset" | "remove" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setNotice(null);
    try {
      setCredentials(await api<KioskCredentials>("/kiosks", { body: { name: String(f.get("name") ?? "") } }));
      setAdding(false);
      void reload();
    } catch (err) {
      setNotice(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">{t.settings.kiosksHint}</p>
        <Button leadingIcon={<Plus className="size-4" aria-hidden />} onClick={() => setAdding(true)}>
          {t.settings.addKiosk}
        </Button>
      </div>
      {(error || notice) && <Alert tone="danger">{error ?? notice}</Alert>}
      {!data ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : data.rows.length === 0 ? (
        <Card className="rounded-2xl">
          <EmptyState icon={<Monitor className="size-6" aria-hidden />} title={t.settings.noKiosks} />
        </Card>
      ) : (
        <Card className="divide-y divide-border overflow-hidden rounded-2xl">
          {data.rows.map((k) => (
            <div key={k.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <span className="flex size-11 items-center justify-center rounded-full bg-surface-muted">
                <Monitor className="size-5" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{k.name}</span>
                <span className="truncate font-en text-sm text-text-muted">{k.email}</span>
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusPill tone={k.activeSessions ? "success" : "neutral"} size="sm">
                  {k.activeSessions ? t.settings.online : t.settings.offline}
                </StatusPill>
                {k.lastSeenAt && <span className="text-xs text-text-muted">{format(t.settings.lastSeen, { time: formatTime(k.lastSeenAt, locale) })}</span>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setConfirm({ kiosk: k, action: "reset" })}>
                  {t.settings.resetPassword}
                </Button>
                <Button size="sm" variant="ghost" className="text-status-danger" onClick={() => setConfirm({ kiosk: k, action: "remove" })}>
                  {t.settings.remove}
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Dialog open={adding} onOpenChange={setAdding} title={t.settings.addKiosk} closeLabel={t.common.close}>
        <form ref={watchForm} onSubmit={create} method="post" className="flex flex-col gap-4" noValidate>
          <FormField label={t.settings.kioskName}>
            <Input name="name" placeholder={t.settings.kioskNamePlaceholder} required />
          </FormField>
          <Button type="submit" loading={busy} disabled={!formDirty}>
            {t.common.add}
          </Button>
        </form>
      </Dialog>

      <Dialog open={credentials !== null} onOpenChange={(o) => !o && setCredentials(null)} title={t.settings.credentialsTitle} description={t.settings.credentialsBody} closeLabel={t.common.close}>
        {credentials && (
          <div className="flex flex-col gap-3">
            <CopyField label={t.settings.email} value={credentials.email} t={t} />
            <CopyField label={t.settings.password} value={credentials.password} t={t} />
            <Button onClick={() => setCredentials(null)}>{t.common.done}</Button>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm ? format(confirm.action === "reset" ? t.settings.resetTitle : t.settings.removeTitle, { name: confirm.kiosk.name }) : ""}
        description={confirm?.action === "reset" ? t.settings.resetBody : t.settings.removeBody}
        confirmLabel={confirm?.action === "reset" ? t.settings.resetPassword : t.settings.remove}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone={confirm?.action === "remove" ? "danger" : "primary"}
        loading={busy}
        onConfirm={async () => {
          if (!confirm) return;
          setBusy(true);
          try {
            if (confirm.action === "reset") setCredentials(await api<KioskCredentials>(`/kiosks/${confirm.kiosk.id}`, { method: "POST" }));
            else await api(`/kiosks/${confirm.kiosk.id}`, { method: "DELETE" });
            void reload();
          } catch (err) {
            setNotice(errorMessage(t, err));
          } finally {
            setBusy(false);
            setConfirm(null);
          }
        }}
      />
    </div>
  );
}

function CopyField({ label, value, t }: { label: string; value: string; t: Messages }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-muted px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-text-muted">{label}</span>
        <span className="truncate font-en text-md font-bold select-all">{value}</span>
      </div>
      <Button
        size="sm"
        variant="secondary"
        leadingIcon={<Copy className="size-4" aria-hidden />}
        onClick={async () => {
          await navigator.clipboard?.writeText(value).catch(() => undefined);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? t.common.copied : t.common.copy}
      </Button>
    </div>
  );
}
