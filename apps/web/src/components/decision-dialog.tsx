"use client";

import { useState, type ReactNode } from "react";
import type { Messages } from "@aakruti/i18n";
import { Alert, Button, Dialog, FormField, Textarea } from "@aakruti/ui";
import { errorMessage } from "@/lib/errors";

type Props = {
  t: Messages;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** approve = true shows the green button, false the red one. */
  approve: boolean;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  onDecide: (note: string) => Promise<void>;
};

/** Approve / reject with an optional note to the staff member. */
export function DecisionDialog({ t, open, onOpenChange, approve, title, description, children, onDecide }: Props) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide() {
    setBusy(true);
    setError(null);
    try {
      await onDecide(note.trim());
      setNote("");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setError(null);
        onOpenChange(o);
      }}
      title={title}
      description={description}
      closeLabel={t.common.close}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            {t.common.cancel}
          </Button>
          <Button variant={approve ? "success" : "danger"} onClick={decide} loading={busy}>
            {approve ? t.common.approve : t.common.reject}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {children}
        {error && <Alert tone="danger">{error}</Alert>}
        <FormField label={t.common.noteOptional}>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>
      </div>
    </Dialog>
  );
}
