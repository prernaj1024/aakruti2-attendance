"use client";

import { useState, type FormEvent } from "react";
import type { DocumentView } from "@aakruti/core/documents";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, Button, Card, ConfirmDialog, Dialog, EmptyState, FileText, FormField, IconButton, Input, Skeleton, Trash2, Upload } from "@aakruti/ui";
import { DecisionDialog } from "@/components/decision-dialog";
import { DocumentRows } from "@/features/documents/components/document-rows";
import { documentLabel, DocumentTypeField } from "@/features/documents/components/document-type-field";
import { api, apiUpload } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; staffId: string; /** Called after any change (e.g. to refresh a list elsewhere). */ onChange?: () => void };

/** Staff profile: ID proofs, contracts — upload (PDF/photo), open, delete. */
export function StaffDocuments({ t, locale, staffId, onChange }: Props) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const docs = useApiData<{ rows: DocumentView[] }>(t, `/staff/${staffId}/documents`);
  const { data, error } = docs;
  const reload = async () => {
    await docs.reload();
    onChange?.();
  };
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<DocumentView | null>(null);
  const [reviewing, setReviewing] = useState<{ doc: DocumentView; approve: boolean } | null>(null);

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    if (!body.get("category")) return setFormError(t.documents.pickTypeFirst);
    setBusy(true);
    setFormError(null);
    try {
      await apiUpload(`/staff/${staffId}/documents`, body);
      setOpen(false);
      setNotice(t.documents.uploaded);
      void reload();
    } catch (err) {
      setFormError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between gap-3 px-5 pt-5">
        <h2 className="text-md font-bold">{t.staff.documentsSection}</h2>
        <Button size="sm" variant="secondary" leadingIcon={<Upload className="size-4" aria-hidden />} onClick={() => setOpen(true)}>
          {t.documents.upload}
        </Button>
      </div>
      <div className="flex flex-col gap-3 px-5 pt-3">
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
      </div>
      {!data ? (
        <Skeleton className="m-5 h-16" />
      ) : data.rows.length === 0 ? (
        <EmptyState icon={<FileText className="size-6" aria-hidden />} title={t.documents.empty} />
      ) : (
        <div className="mt-2 border-t border-border">
          <DocumentRows
            t={t}
            locale={locale}
            rows={data.rows}
            actions={(d) => (
              <span className="flex items-center gap-1.5">
                {d.status !== "REJECTED" && (
                  <Button size="sm" variant="secondary" onClick={() => setReviewing({ doc: d, approve: false })}>
                    {t.common.reject}
                  </Button>
                )}
                {d.status === "PENDING" && (
                  <Button size="sm" variant="success" onClick={() => setReviewing({ doc: d, approve: true })}>
                    {t.common.approve}
                  </Button>
                )}
                <IconButton aria-label={`${t.common.delete} ${d.title}`} variant="ghost" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setRemoving(d)} />
              </span>
            )}
          />
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen} title={t.documents.uploadTitle} closeLabel={t.common.close}>
        <form ref={watchForm} onSubmit={upload} method="post" encType="multipart/form-data" className="flex flex-col gap-4" noValidate>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <DocumentTypeField t={t} />
          <FormField label={t.documents.file} hint={t.documents.fileHint}>
            <Input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="h-auto py-2.5" />
          </FormField>
          <Button type="submit" loading={busy} disabled={!formDirty} leadingIcon={<Upload className="size-4" aria-hidden />}>
            {t.documents.upload}
          </Button>
        </form>
      </Dialog>

      <DecisionDialog
        t={t}
        open={reviewing !== null}
        onOpenChange={(o) => !o && setReviewing(null)}
        approve={reviewing?.approve ?? true}
        title={reviewing ? format(reviewing.approve ? t.documents.approveTitle : t.documents.rejectTitle, { title: documentLabel(t, reviewing.doc.title) }) : ""}
        description={reviewing && !reviewing.approve ? t.documents.rejectBody : undefined}
        onDecide={async (note) => {
          if (!reviewing) return;
          await api(`/documents/${reviewing.doc.id}/review`, { body: { approve: reviewing.approve, note } });
          void reload();
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing ? format(t.documents.deleteTitle, { title: documentLabel(t, removing.title) }) : ""}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone="danger"
        onConfirm={async () => {
          if (!removing) return;
          try {
            await api(`/documents/${removing.id}`, { method: "DELETE" });
            void reload();
          } catch (err) {
            setFormError(errorMessage(t, err));
          } finally {
            setRemoving(null);
          }
        }}
      />
    </Card>
  );
}
