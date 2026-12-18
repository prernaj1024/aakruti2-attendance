"use client";

import { useState, type ReactNode } from "react";
import { format, type Messages } from "@aakruti/i18n";
import { Button, Check, Copy, KeyRound } from "@aakruti/ui";

type Props = { t: Messages; name: string; pin: string; actions?: ReactNode };

/** Shows a freshly created PIN once, large and easy to read out or copy. */
export function PinReveal({ t, name, pin, actions }: Props) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary-soft">
        <KeyRound className="size-6" aria-hidden />
      </span>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-xl font-bold">{format(t.staff.pinTitle, { name })}</h2>
        <p className="max-w-sm text-sm text-text-muted">{format(t.staff.pinBody, { name })}</p>
      </div>
      <div aria-label={pin.split("").join(" ")} className="flex gap-2.5" role="img">
        {pin.split("").map((digit, i) => (
          <span
            key={i}
            aria-hidden
            className="flex h-16 w-14 items-center justify-center rounded-lg border-2 border-primary bg-primary-soft font-en text-3xl font-extrabold tabular-nums"
          >
            {digit}
          </span>
        ))}
      </div>
      <Button
        variant="secondary"
        leadingIcon={copied ? <Check className="size-4 text-status-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        onClick={async () => {
          await navigator.clipboard?.writeText(pin).catch(() => undefined);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? t.staff.pinCopied : t.staff.pinCopy}
      </Button>
      {actions && <div className="flex w-full flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-center">{actions}</div>}
    </div>
  );
}
