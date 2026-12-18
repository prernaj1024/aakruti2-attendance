"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { PinResponse, StaffDetail as Detail, StaffDevice } from "@aakruti/core/staff";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  FormField,
  Input,
  Smartphone,
  StatCard,
  StatusPill,
} from "@aakruti/ui";
import { formatRupees } from "@/features/attendance/components/format";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { PinPanel } from "./pin-panel";
import { PinReveal } from "./pin-reveal";
import { StaffDocuments } from "./staff-documents";
import { StaffLeave } from "./staff-leave";
import { StaffMonth } from "./staff-month";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; staff: Detail; currentMonth: string };

const dateText = (iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", ...opts }).format(new Date(iso));

/** "Android · Chrome" from a stored user agent. */
function deviceName(label: string | null): string {
  if (!label) return "—";
  const os = /iphone|ipad/i.test(label) ? "iPhone" : /android/i.test(label) ? "Android" : /windows/i.test(label) ? "Windows" : /mac os/i.test(label) ? "Mac" : "Phone";
  const browser = /edg\//i.test(label) ? "Edge" : /chrome|crios/i.test(label) ? "Chrome" : /safari/i.test(label) ? "Safari" : /firefox/i.test(label) ? "Firefox" : "";
  return browser ? `${os} · ${browser}` : os;
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-md font-bold">{title}</h2>
          {hint && <p className="text-sm text-text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function StaffDetail({ t, locale, staff, currentMonth }: Props) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [newPin, setNewPin] = useState<string | null>(null);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showMonth, setShowMonth] = useState(false);

  const active = staff.status === "ACTIVE";
  const fail = (err: unknown) => setNotice({ tone: "danger", text: errorMessage(t, err) });

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  const resetPin = () =>
    run("pin", async () => {
      const res = await api<PinResponse>(`/staff/${staff.id}/reset-pin`, { method: "POST" });
      setConfirmReset(false);
      setNewPin(res.pin);
      router.refresh();
    });

  const toggleStatus = () =>
    run("status", async () => {
      await api(`/staff/${staff.id}/status`, { body: { active: !active } });
      setConfirmStatus(false);
      router.refresh();
    });

  const deviceAction = (d: StaffDevice, action: "approve" | "revoke") =>
    run(`device-${d.id}`, async () => {
      await api(`/devices/${d.id}`, { body: { action } });
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <Card className="flex flex-col gap-5 rounded-2xl p-5 sm:flex-row sm:items-center sm:p-6">
        <Avatar name={staff.name} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold">{staff.name}</h1>
            <StatusPill tone={active ? "success" : "neutral"} size="sm">{active ? t.staff.active : t.staff.inactive}</StatusPill>
          </div>
          <dl className="mt-1 flex flex-wrap gap-2 text-sm">
            {[
              { label: t.staff.designation, value: staff.designation ?? "—" },
              { label: t.staff.phone, value: staff.phone ?? "—" },
              {
                label: t.staff.joinedOn,
                value: staff.joinedOn ? dateText(`${staff.joinedOn}T12:00:00Z`, locale, { dateStyle: "long" }) : t.staff.joinedNotSet,
                missing: !staff.joinedOn,
              },
            ].map((f) => (
              <div key={f.label} className="flex items-baseline gap-1.5 rounded-full bg-surface-muted px-3 py-1">
                <dt className="text-xs text-text-muted">{f.label}</dt>
                <dd className={f.missing ? "font-semibold text-status-warning" : "font-semibold tabular-nums"}>{f.value}</dd>
              </div>
            ))}
          </dl>
          <p className={staff.salaryPaise === null ? "text-sm font-semibold text-status-danger" : "text-sm font-semibold"}>
            {staff.salaryPaise === null ? t.staff.salaryNotSet : format(t.staff.perMonth, { amount: formatRupees(staff.salaryPaise, locale) })}
          </p>
        </div>
        <Button variant="secondary" onClick={() => setEditOpen(true)}>
          {t.staff.edit}
        </Button>
      </Card>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Section
            title={t.staff.monthSection}
            action={
              <Button variant="secondary" size="sm" aria-expanded={showMonth} onClick={() => setShowMonth((v) => !v)}>
                {showMonth ? t.staff.hideMonth : t.staff.attendanceMonth}
              </Button>
            }
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatCard value={staff.month.present} label={t.attendance.present} />
              <StatCard value={staff.month.late} label={t.attendance.late} tone={staff.month.late >= 3 ? "warning" : undefined} />
              <StatCard value={staff.month.earlyLeave} label={t.attendance.early} tone={staff.month.earlyLeave >= 3 ? "warning" : undefined} />
              <StatCard value={staff.month.halfDay} label={t.attendance.halfDay} />
            </div>
          </Section>
          {showMonth && <StaffMonth t={t} locale={locale} staffId={staff.id} currentMonth={currentMonth} />}
          <StaffDocuments t={t} locale={locale} staffId={staff.id} />
        </div>

        <div className="flex flex-col gap-5">
          <PinPanel t={t} staffId={staff.id} name={staff.name} active={active} onReset={() => setConfirmReset(true)} />

          <StaffLeave t={t} locale={locale} staffId={staff.id} name={staff.name} />

          <Section title={t.staff.phonesSection} hint={t.staff.phonesHint}>
            {staff.devices.length === 0 ? (
              <p className="rounded-lg bg-surface-muted px-4 py-3 text-sm text-text-muted">{t.staff.noPhones}</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {staff.devices.map((d) => (
                  <li key={d.id} className="flex flex-col gap-3 rounded-lg border border-border p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted">
                        <Smartphone className="size-4" aria-hidden />
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-semibold">{deviceName(d.label)}</span>
                        <span className="text-xs text-text-muted">
                          {d.lastUsedAt
                            ? format(t.staff.lastUsed, { date: dateText(d.lastUsedAt, locale, { dateStyle: "medium" }) })
                            : format(t.staff.addedOn, { date: dateText(d.createdAt, locale, { dateStyle: "medium" }) })}
                        </span>
                      </div>
                      <StatusPill
                        tone={d.status === "APPROVED" ? "success" : d.status === "PENDING" ? "warning" : "neutral"}
                        size="sm"
                        dot={false}
                      >
                        {d.status === "APPROVED" ? t.staff.deviceApproved : d.status === "PENDING" ? t.staff.devicePending : t.staff.deviceRevoked}
                      </StatusPill>
                    </div>
                    {d.status !== "REVOKED" && (
                      <div className="flex gap-2">
                        {d.status === "PENDING" && (
                          <Button size="sm" variant="success" loading={busy === `device-${d.id}`} onClick={() => deviceAction(d, "approve")}>
                            {t.staff.approve}
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" disabled={busy === `device-${d.id}`} onClick={() => deviceAction(d, "revoke")}>
                          {t.staff.remove}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={t.staff.statusSection} hint={format(t.staff.signedInOn, { count: staff.activeSessions })}>
            <Button variant={active ? "secondary" : "primary"} className={active ? "text-status-danger" : undefined} onClick={() => setConfirmStatus(true)}>
              {active ? t.staff.deactivate : t.staff.reactivate}
            </Button>
          </Section>
        </div>
      </div>

      <EditDialog t={t} staff={staff} open={editOpen} onOpenChange={setEditOpen} onSaved={() => {
        setNotice({ tone: "success", text: t.staff.saved });
        router.refresh();
      }} />

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={format(t.staff.resetPinTitle, { name: staff.name })}
        description={format(t.staff.resetPinBody, { name: staff.name })}
        confirmLabel={t.staff.resetPin}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        loading={busy === "pin"}
        onConfirm={resetPin}
      />

      <Dialog open={newPin !== null} onOpenChange={(o) => !o && setNewPin(null)} title={t.staff.pinSection} closeLabel={t.common.close}>
        {newPin && (
          <PinReveal
            t={t}
            name={staff.name}
            pin={newPin}
            actions={
              <Button size="lg" onClick={() => setNewPin(null)}>
                {t.staff.pinDone}
              </Button>
            }
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmStatus}
        onOpenChange={setConfirmStatus}
        title={format(active ? t.staff.deactivateTitle : t.staff.reactivateTitle, { name: staff.name })}
        description={format(active ? t.staff.deactivateBody : t.staff.reactivateBody, { name: staff.name })}
        confirmLabel={active ? t.staff.deactivate : t.staff.reactivate}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone={active ? "danger" : "primary"}
        loading={busy === "status"}
        onConfirm={toggleStatus}
      />
    </div>
  );
}

function EditDialog({
  t,
  staff,
  open,
  onOpenChange,
  onSaved,
}: {
  t: Messages;
  staff: Detail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/staff/${staff.id}`, {
        method: "PATCH",
        body: {
          name: String(f.get("name") ?? ""),
          phone: String(f.get("phone") ?? ""),
          designation: String(f.get("designation") ?? ""),
          joinedOn: String(f.get("joinedOn") ?? ""),
          salaryRupees: f.get("salary") === "" ? null : Number(f.get("salary")),
        },
      });
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.staff.profile} closeLabel={t.common.close} variant="sheet">
      <form ref={watchForm} onSubmit={save} method="post" className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <FormField label={t.staff.name}>
          <Input name="name" defaultValue={staff.name} />
        </FormField>
        <FormField label={t.staff.phone}>
          <Input name="phone" type="tel" inputMode="numeric" defaultValue={staff.phone ?? ""} className="font-en" />
        </FormField>
        <FormField label={t.staff.designation} labelSuffix={t.common.optional}>
          <Input name="designation" defaultValue={staff.designation ?? ""} />
        </FormField>
        <FormField label={t.staff.joinedOn} labelSuffix={t.common.optional}>
          <Input name="joinedOn" type="date" defaultValue={staff.joinedOn ?? ""} className="font-en" />
        </FormField>
        <FormField label={t.staff.salary} hint={t.staff.salaryHint}>
          <Input
            name="salary"
            type="number"
            inputMode="numeric"
            min={0}
            step={100}
            defaultValue={staff.salaryPaise === null ? "" : staff.salaryPaise / 100}
            className="font-en"
          />
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            {t.common.cancel}
          </Button>
          <Button type="submit" loading={busy} disabled={!formDirty}>
            {t.staff.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
