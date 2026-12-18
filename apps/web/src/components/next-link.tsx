import Link from "next/link";
import type { LinkComponent } from "@aakruti/ui";

/** Next.js Link in the shape the design-system navigation components expect. */
export const NextLink: LinkComponent = ({ href, children, ...rest }) => (
  <Link href={href} {...rest}>
    {children}
  </Link>
);
