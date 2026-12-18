import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import type { LinkComponent } from "../lib/types";
import { Badge } from "./display";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  /** e.g. pending approvals count. */
  badge?: number;
};

const DefaultLink: LinkComponent = ({ href, children, ...rest }) => (
  <a href={href} {...rest}>
    {children}
  </a>
);

/* ---------- BottomNav: staff app on phones ---------- */

export type BottomNavProps = {
  items: NavItem[];
  /** Accessible name, e.g. "Main". */
  label: string;
  linkComponent?: LinkComponent;
  className?: string;
};

export function BottomNav({ items, label, linkComponent: Link = DefaultLink, className }: BottomNavProps) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "grid border-t border-border bg-surface px-1.5 pt-2 pb-[max(1.125rem,env(safe-area-inset-bottom))]",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "flex flex-col items-center gap-1 py-1.5 text-center text-xs no-underline",
            item.active ? "font-bold text-text" : "font-semibold text-text-muted",
          )}
        >
          <span
            className={cn(
              "relative flex h-[30px] w-[52px] items-center justify-center rounded-full [&>svg]:size-5",
              item.active && "bg-primary-soft",
            )}
          >
            {item.icon}
            {item.badge ? (
              <Badge className="absolute -top-1 right-1" aria-hidden>
                {item.badge}
              </Badge>
            ) : null}
          </span>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/* ---------- Sidebar: admin on desktop ---------- */

export type SidebarProps = {
  items: NavItem[];
  label: string;
  brand?: ReactNode;
  footer?: ReactNode;
  /** Icons only: labels move to tooltips, badges become dots. */
  collapsed?: boolean;
  linkComponent?: LinkComponent;
  className?: string;
};

export function Sidebar({ items, label, brand, footer, collapsed = false, linkComponent: Link = DefaultLink, className }: SidebarProps) {
  return (
    // Short windows (e.g. a laptop at 150% zoom) get tighter spacing so the menu never needs to scroll.
    <aside
      className={cn(
        "flex flex-col gap-4 bg-inverse py-5 text-text-inverse [@media(max-height:620px)]:gap-3 [@media(max-height:620px)]:py-3",
        collapsed ? "px-2" : "px-3",
        className,
      )}
    >
      {brand && <div className={collapsed ? "flex justify-center" : "px-1.5"}>{brand}</div>}
      <nav aria-label={label} className="flex flex-col gap-0.5">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            aria-label={collapsed ? (item.badge ? `${item.label} (${item.badge})` : item.label) : undefined}
            title={collapsed ? item.label : undefined}
            className={cn(
              "relative flex items-center gap-2.5 rounded-md py-2 text-sm no-underline transition-colors [&>svg]:size-[18px] [&>svg]:shrink-0 [@media(max-height:620px)]:py-1.5",
              collapsed ? "justify-center px-0" : "px-3",
              item.active
                ? "bg-primary/20 font-bold text-primary-soft"
                : "font-medium text-text-inverse/85 hover:bg-white/5 hover:text-text-inverse",
            )}
          >
            {item.icon}
            {collapsed ? (
              item.badge ? <span aria-hidden className="absolute top-1 right-2 size-2 rounded-full bg-primary" /> : null
            ) : (
              <>
                <span className="flex-1">{item.label}</span>
                {item.badge ? <Badge>{item.badge}</Badge> : null}
              </>
            )}
          </Link>
        ))}
      </nav>
      {footer && <div className={cn("mt-auto border-t border-white/10 pt-3", collapsed ? "px-0" : "px-1.5")}>{footer}</div>}
    </aside>
  );
}

/* ---------- LanguageSwitch ---------- */

export type Locale = "en" | "hi";

export type LanguageSwitchProps = {
  current: Locale;
  /** URL of the same page in the other language. */
  otherHref: string;
  /** Accessible label, written in both languages, e.g. "हिंदी में बदलें — Switch to Hindi". */
  label: string;
  linkComponent?: LinkComponent;
  tone?: "light" | "dark";
  className?: string;
};

/** Shows the *other* language, in that language's own font. */
export function LanguageSwitch({
  current,
  otherHref,
  label,
  linkComponent: Link = DefaultLink,
  tone = "light",
  className,
}: LanguageSwitchProps) {
  const toHindi = current === "en";
  return (
    <Link
      href={otherHref}
      aria-label={label}
      className={cn(
        "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2.5 text-base font-semibold no-underline",
        toHindi ? "font-hi" : "font-en",
        tone === "light"
          ? "border border-border-strong bg-surface text-text hover:bg-surface-muted"
          : "bg-white/10 text-text-inverse hover:bg-white/20",
        className,
      )}
    >
      <span lang={toHindi ? "hi" : "en"}>{toHindi ? "हिं" : "EN"}</span>
    </Link>
  );
}
