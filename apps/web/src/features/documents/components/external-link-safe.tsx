import type { AnchorHTMLAttributes } from "react";

/** A link that opens in a new tab without giving the new page access to this one. */
export function ExternalLinkSafe(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a target="_blank" rel="noopener noreferrer" {...props} />;
}
