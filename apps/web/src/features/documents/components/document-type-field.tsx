"use client";

import { useState } from "react";
import { DOCUMENT_TYPES, documentTypeOf, type DocumentTypeId } from "@aakruti/core/documents";
import type { Messages } from "@aakruti/i18n";
import { FormField, Input, Select } from "@aakruti/ui";

/** A stored title in the reader's language when it's one of the listed papers. */
export function documentLabel(t: Messages, title: string): string {
  const known = documentTypeOf(title);
  return known ? t.documents.types[known.id] : title;
}

/** Upload form: pick the paper from a list (Aadhaar, PAN…); "Other" asks for a name. Posts `title` and `category`. */
export function DocumentTypeField({ t, initialTitle }: { t: Messages; initialTitle?: string }) {
  const known = initialTitle ? documentTypeOf(initialTitle) : undefined;
  const [kind, setKind] = useState<DocumentTypeId | "">(known?.id ?? (initialTitle ? "other" : ""));
  const type = DOCUMENT_TYPES.find((d) => d.id === kind);
  return (
    <>
      <FormField label={t.documents.docType}>
        <Select
          value={kind}
          onChange={(e) => setKind(e.target.value as DocumentTypeId)}
          placeholder={t.documents.pickType}
          options={DOCUMENT_TYPES.map((d) => ({ value: d.id, label: t.documents.types[d.id] }))}
        />
      </FormField>
      {type && <input type="hidden" name="category" value={type.category} />}
      {kind === "other" ? (
        <FormField label={t.documents.otherName}>
          <Input name="title" defaultValue={known ? "" : (initialTitle ?? "")} placeholder={t.documents.titlePlaceholder} />
        </FormField>
      ) : (
        type && <input type="hidden" name="title" value={type.en} />
      )}
    </>
  );
}
