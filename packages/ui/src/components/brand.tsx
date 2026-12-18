import { cn } from "../lib/cn";

export type LogoMarkProps = {
  size?: number;
  /** `dark` on light backgrounds, `gold` on the brown sidebar/kiosk. */
  tone?: "dark" | "gold";
  className?: string;
};

/** The AAKRUTI "A" mark. Decorative — pair it with the name in text. */
export function LogoMark({ size = 44, tone = "dark", className }: LogoMarkProps) {
  const circle = tone === "dark" ? "var(--color-text)" : "var(--color-primary)";
  const glyph = tone === "dark" ? "var(--color-background)" : "var(--color-text)";
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden className={cn("shrink-0", className)}>
      <circle cx="22" cy="22" r="22" fill={circle} />
      <path d="M22 10 L33 32 H28.5 L22 18.5 L15.5 32 H11 Z" fill={glyph} />
    </svg>
  );
}

export function Wordmark({ tone = "dark", subtitle }: { tone?: "dark" | "light"; subtitle?: string }) {
  return (
    <span className="flex flex-col leading-tight">
      <span className={cn("text-md font-extrabold tracking-[0.15em]", tone === "light" && "text-text-inverse")}>
        AAKRUTI
      </span>
      {subtitle && (
        <span className={cn("text-xs tracking-[0.08em]", tone === "light" ? "text-text-inverse/75" : "text-text-muted")}>
          {subtitle}
        </span>
      )}
    </span>
  );
}
