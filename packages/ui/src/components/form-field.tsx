"use client";

import { cloneElement, isValidElement, useId, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { Label as LabelPrimitive } from "radix-ui";
import { cn } from "../lib/cn";

export type LabelProps = ComponentProps<typeof LabelPrimitive.Root>;

export function Label({ className, ...props }: LabelProps) {
  return <LabelPrimitive.Root className={cn("text-sm font-semibold text-text", className)} {...props} />;
}

export type FormFieldProps = {
  label: ReactNode;
  /** The input element; its `id`, `aria-describedby` and `invalid` are wired automatically. */
  children: ReactElement<Record<string, unknown>>;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shown after the label, e.g. "(optional)" — pass translated text. */
  labelSuffix?: ReactNode;
  className?: string;
};

export function FormField({ label, children, hint, error, labelSuffix, className }: FormFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const control = isValidElement(children)
    ? cloneElement(children, {
        id: (children.props.id as string | undefined) ?? id,
        "aria-describedby": describedBy,
        invalid: Boolean(error) || (children.props.invalid as boolean | undefined),
      })
    : children;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={(children.props.id as string | undefined) ?? id}>
        {label}
        {labelSuffix && <span className="ml-1 font-normal text-text-muted">{labelSuffix}</span>}
      </Label>
      {control}
      {hint && !error && (
        <p id={hintId} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-status-danger">
          {error}
        </p>
      )}
    </div>
  );
}
