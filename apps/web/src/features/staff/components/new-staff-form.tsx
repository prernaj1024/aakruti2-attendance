"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { PinResponse } from "@aakruti/core/staff";
import type { Locale, Messages } from "@aakruti/i18n";
import { Alert, Button, Card, FormField, Input } from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { PinReveal } from "./pin-reveal";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale };

/** Add a staff member, then show their new PIN once. */
export function NewStaffForm({ t, locale }: Props) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<(PinResponse & { name: string }) | null>(null);
  const [formKey, setFormKey] = useState(0);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const body = {
      name: String(fields.get("name") ?? ""),
      phone: String(fields.get("phone") ?? ""),
      designation: String(fields.get("designation") ?? ""),
      joinedOn: String(fields.get("joinedOn") ?? ""),
      salaryRupees: fields.get("salary") ? Number(fields.get("salary")) : null,
    };
    setBusy(true);
    setError(null);
    try {
      const res = await api<PinResponse>("/staff", { body });
      setCreated({ ...res, name: body.name.trim() });
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <Card className="rounded-2xl p-6 sm:p-10">
        <PinReveal
          t={t}
          name={created.name}
          pin={created.pin}
          actions={
            <>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  setCreated(null);
                  setFormKey((k) => k + 1);
                }}
              >
                {t.staff.addAnother}
              </Button>
              <Button asChild size="lg">
                <Link href={`/${locale}/admin/staff/${created.id}`}>{t.staff.openProfile}</Link>
              </Button>
            </>
          }
        />
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl p-6 sm:p-8">
      <form ref={watchForm} key={formKey} onSubmit={submit} method="post" className="flex flex-col gap-5" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <FormField label={t.staff.name}>
          <Input name="name" autoComplete="off" required className="h-12" />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label={t.staff.phone} hint={t.staff.phoneHint}>
            <Input name="phone" type="tel" inputMode="numeric" autoComplete="off" placeholder="98765 43210" required className="h-12 font-en" />
          </FormField>
          <FormField label={t.staff.designation} hint={t.staff.designationHint} labelSuffix={t.common.optional}>
            <Input name="designation" autoComplete="off" className="h-12" />
          </FormField>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label={t.staff.joinedOn} labelSuffix={t.common.optional}>
            <Input name="joinedOn" type="date" className="h-12 font-en" />
          </FormField>
          <FormField label={t.staff.salary} hint={t.staff.salaryHint}>
            <Input name="salary" type="number" inputMode="numeric" min={0} step={100} className="h-12 font-en" />
          </FormField>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" size="lg" loading={busy} disabled={!formDirty}>
            {t.staff.create}
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href={`/${locale}/admin/staff`}>{t.common.cancel}</Link>
          </Button>
        </div>
      </form>
    </Card>
  );
}
