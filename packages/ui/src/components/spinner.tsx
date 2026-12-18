import { cn } from "../lib/cn";

const sizes = { sm: "size-4 border-2", md: "size-6 border-2", lg: "size-10 border-[3px]" } as const;

export type SpinnerProps = {
  size?: keyof typeof sizes;
  className?: string;
  /** Screen-reader text; omit when a visible label is already next to it. */
  label?: string;
};

export function Spinner({ size = "md", className, label }: SpinnerProps) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "inline-block animate-spin rounded-full border-current border-r-transparent",
        sizes[size],
        className,
      )}
    />
  );
}
