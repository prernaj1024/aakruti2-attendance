import type { ReactNode } from "react";

/** Common frame for staff screens: phone-width column with a title. */
export function StaffPage({ title, subtitle, action, children }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-6 pb-4">
      <header className="flex items-start justify-between gap-3 pr-16">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          {subtitle && <p className="text-sm text-text-muted">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </main>
  );
}
