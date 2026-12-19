import { Suspense } from "react";
import { connection } from "next/server";
import type { Locale, Messages } from "@aakruti/i18n";
import { serverEnv } from "@/lib/server/env";
import { DemoLogin } from "./demo-login";

type Props = { t: Messages; locale: Locale };

async function DemoLoginGate(props: Props) {
  // The login pages are prerendered; DEMO_MODE must be read at request time, not baked in at build.
  await connection();
  return serverEnv.demoMode ? <DemoLogin {...props} /> : null;
}

/** Renders the one-click demo sign-in only when DEMO_MODE is on. */
export function DemoLoginSlot(props: Props) {
  return (
    <Suspense fallback={null}>
      <DemoLoginGate {...props} />
    </Suspense>
  );
}
