import type { ComponentType, ReactNode } from "react";

export type { StatusTone } from "@aakruti/tokens";

/**
 * Components that navigate (nav bars, pagination) render links through this,
 * so the app can pass Next.js `Link` on web and its own link on native.
 */
export type LinkComponent = ComponentType<{
  href: string;
  className?: string;
  children?: ReactNode;
  "aria-current"?: "page" | undefined;
  "aria-label"?: string;
  title?: string;
}>;
