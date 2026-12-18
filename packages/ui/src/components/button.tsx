import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";
import { Spinner } from "./spinner";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold no-underline transition-colors duration-150 disabled:pointer-events-none cursor-pointer select-none",
  {
    variants: {
      // Disabled = neutral grey (not a faded brand colour, which looks broken).
      variant: {
        primary:
          "bg-primary text-primary-text shadow-sm hover:bg-primary-hover disabled:bg-surface-sunken disabled:text-text-muted disabled:shadow-none",
        secondary:
          "border border-border-strong bg-surface text-text hover:bg-surface-muted disabled:border-border disabled:text-text-muted",
        inverse: "bg-inverse text-text-inverse hover:bg-inverse-hover disabled:bg-surface-sunken disabled:text-text-muted",
        ghost: "bg-transparent text-text hover:bg-surface-muted disabled:text-text-muted",
        danger: "bg-status-danger-solid text-white hover:opacity-90 disabled:bg-surface-sunken disabled:text-text-muted",
        success: "bg-status-success-solid text-white hover:opacity-90 disabled:bg-surface-sunken disabled:text-text-muted",
      },
      size: {
        sm: "h-10 px-3 text-sm",
        md: "h-11 px-4 text-base",
        lg: "h-14 px-6 text-md rounded-lg",
      },
      fullWidth: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (e.g. a link) with button styles. */
    asChild?: boolean;
    loading?: boolean;
    leadingIcon?: ReactNode;
    trailingIcon?: ReactNode;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    fullWidth,
    asChild = false,
    loading = false,
    leadingIcon,
    trailingIcon,
    disabled,
    children,
    type,
    ...props
  },
  ref,
) {
  const classes = cn(buttonVariants({ variant, size, fullWidth }), className);

  if (asChild) {
    return (
      <Slot.Root ref={ref} className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner size="sm" /> : leadingIcon}
      {children}
      {!loading && trailingIcon}
    </button>
  );
});
