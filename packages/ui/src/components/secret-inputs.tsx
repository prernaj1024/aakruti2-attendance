"use client";

import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "../lib/cn";
import { Input, type InputProps } from "./input";

/* ---------- CodeInput: PINs and one-time codes ---------- */

export type CodeInputProps = Omit<InputProps, "type" | "inputMode"> & {
  /** Number of digits (4–8). Used for maxLength and the visual width. */
  length?: number;
  /** `pin` hides the digits; `otp` shows them and lets the phone auto-fill SMS/app codes. */
  mode?: "pin" | "otp";
};

/**
 * One large numeric field (not one box per digit): works with paste,
 * password managers, phone auto-fill and screen readers.
 */
export const CodeInput = forwardRef<HTMLInputElement, CodeInputProps>(function CodeInput(
  { length = 6, mode = "otp", className, onChange, placeholder, ...props },
  ref,
) {
  return (
    <Input
      ref={ref}
      type={mode === "pin" ? "password" : "text"}
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete={mode === "otp" ? "one-time-code" : "current-password"}
      maxLength={length}
      spellCheck={false}
      // Shows how many digits are expected, e.g. "••••••".
      placeholder={placeholder ?? "•".repeat(length)}
      className={cn(
        "h-14 pl-[0.5em] text-center font-en text-2xl font-bold tracking-[0.5em] tabular-nums placeholder:text-border-strong",
        className,
      )}
      // Wide enough for every digit at this size and letter-spacing, never wider than its container.
      style={{ width: `${length * 2.5 + 1.5}rem`, maxWidth: "100%" }}
      onChange={(e) => {
        e.target.value = e.target.value.replace(/\D/g, "").slice(0, length);
        onChange?.(e);
      }}
      {...props}
    />
  );
});

/* ---------- PasswordInput: with show / hide ---------- */

export type PasswordInputProps = Omit<InputProps, "type" | "trailingSlot"> & {
  showLabel: string;
  hideLabel: string;
};

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { showLabel, hideLabel, autoComplete = "current-password", ...props },
  ref,
) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      ref={ref}
      type={visible ? "text" : "password"}
      autoComplete={autoComplete}
      trailingSlot={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-md text-text-muted hover:bg-surface-muted hover:text-text"
        >
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      }
      {...props}
    />
  );
});
