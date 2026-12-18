"use client";

import { useState, type FormEvent } from "react";
import type { DocumentView } from "@aakruti/core/documents";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, Button, Card, Dialog, EmptyState, FileText, FormField, Input, Skeleton, Upload } from "@aakruti/ui";
import { apiUpload } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { DocumentRows } from "./document-rows";
import { documentLabel, DocumentTypeField } from "./document-type-field";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale };

/** Staff: my documents — upload (the admin reviews it), and upload again if one was rejected. */
export function MyDocuments({ t, locale }: Props) {
  const { data, error, reload } = useApiData<{ rows: DocumentView[] }>(t, "/documents/mine");
  const [uploading, setUploading] = useState<{ replaces?: DocumentView } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rejected = data?.rows.filter((d) => d.status === "REJECTED").length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {rejected > 0 && <Alert tone="warning">{format(t.documents.rejectedAlert, { n: rejected })}</Alert>}
      <Button size="lg" leadingIcon={<Upload className="size-5" aria-hidden />} onClick={() => setUploading({})}>
        {t.documents.uploadMine}
      </Button>
      <Card className="overflow-hidden rounded-2xl">
        {!data ? (
          <Skeleton className="m-4 h-24" />
        ) : data.rows.length === 0 ? (
          <EmptyState icon={<FileText className="size-6" aria-hidden />} title={t.documents.empty} />
        ) : (
          <DocumentRows
            t={t}
            locale={locale}
            rows={data.rows}
            actions={(d) =>
              d.status === "REJECTED" ? (
                <Button size="sm" onClick={() => setUploading({ replaces: d })}>
                  {t.documents.uploadAgain}
                </Button>
              ) : null
            }
          />
        )}
      </Card>
      <p className="text-xs text-text-muted">{t.documents.reviewHint}</p>

      <UploadDialog
        t={t}
        target={uploading}
        onClose={() => setUploading(null)}
        onDone={() => {
          setUploading(null);
          setNotice(t.documents.uploadedForReview);
          void reload();
        }}
      />
    </div>
  );
}

function UploadDialog({
  t,
  target,
  onClose,
  onDone,
}: {
  t: Messages;
  target: { replaces?: DocumentView } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const old = target?.replaces;

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    if (!body.get("category")) return setError(t.documents.pickTypeFirst);
    setBusy(true);
    setError(null);
    try {
      if (old) body.set("replaces", old.id);
      await apiUpload("/documents/mine", body);
      onDone();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      title={old ? format(t.documents.replaceTitle, { title: documentLabel(t, old.title) }) : t.documents.uploadTitle}
      description={old?.reviewNote ? format(t.documents.rejectedNote, { note: old.reviewNote }) : undefined}
      closeLabel={t.common.close}
      variant="sheet"
    >
      {target && (
        <form ref={watchForm} key={old?.id ?? "new"} onSubmit={upload} method="post" encType="multipart/form-data" className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <DocumentTypeField t={t} initialTitle={old?.title} />
          <FormField label={t.documents.file} hint={t.documents.fileHint}>
            <Input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" capture="environment" className="h-auto py-2.5" />
          </FormField>
          <Button type="submit" size="lg" loading={busy} disabled={!formDirty} leadingIcon={<Upload className="size-5" aria-hidden />}>
            {t.documents.upload}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
