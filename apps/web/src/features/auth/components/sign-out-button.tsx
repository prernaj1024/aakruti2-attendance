"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, IconButton, LogOut, type ButtonProps } from "@aakruti/ui";
import { api } from "@/lib/api-client";

type Props = {
  label: string;
  redirectTo: string;
  /** Round icon button (label becomes its accessible name) — for compact bars. */
  iconOnly?: boolean;
} & Pick<ButtonProps, "variant" | "size" | "fullWidth" | "className">;

export function SignOutButton({ label, redirectTo, variant = "secondary", iconOnly, className, ...rest }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace(redirectTo);
    router.refresh();
  }

  if (iconOnly) {
    return (
      <IconButton
        variant="inverse"
        aria-label={label}
        icon={<LogOut className="size-5" aria-hidden />}
        onClick={signOut}
        disabled={busy}
        className={className}
      />
    );
  }

  return (
    <Button
      variant={variant}
      loading={busy}
      leadingIcon={<LogOut className="size-4" aria-hidden />}
      onClick={signOut}
      className={className}
      {...rest}
    >
      {label}
    </Button>
  );
}
