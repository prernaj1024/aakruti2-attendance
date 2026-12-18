"use client";

import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from "react";
import { Checkbox as CheckboxPrimitive, RadioGroup as RadioPrimitive, Switch as SwitchPrimitive } from "radix-ui";
import { Check } from "lucide-react";
import { cn } from "../lib/cn";

/* ---------- Switch ---------- */

export type SwitchProps = ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> & {
  /** Colour when on. `night` is used for the night-shift toggle. */
  tone?: "primary" | "night" | "success";
};

const switchOn = {
  primary: "data-[state=checked]:bg-primary",
  night: "data-[state=checked]:bg-status-night-solid",
  success: "data-[state=checked]:bg-status-success-solid",
} as const;

export const Switch = forwardRef<ElementRef<typeof SwitchPrimitive.Root>, SwitchProps>(function Switch(
  { className, tone = "primary", ...props },
  ref,
) {
  return (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn(
        "inline-flex h-8 w-[54px] shrink-0 cursor-pointer items-center rounded-full bg-border-strong p-[3px] transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        switchOn[tone],
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-[26px] rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[22px]" />
    </SwitchPrimitive.Root>
  );
});

/* ---------- Checkbox ---------- */

export const Checkbox = forwardRef<
  ElementRef<typeof CheckboxPrimitive.Root>,
  ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(function Checkbox({ className, ...props }, ref) {
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "relative inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border-2 border-border-strong bg-surface transition-colors before:absolute before:-inset-2.5 data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <Check className="size-4 text-primary-text" strokeWidth={3} aria-hidden />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});

/* ---------- RadioGroup ---------- */

export const RadioGroup = forwardRef<
  ElementRef<typeof RadioPrimitive.Root>,
  ComponentPropsWithoutRef<typeof RadioPrimitive.Root>
>(function RadioGroup({ className, ...props }, ref) {
  return <RadioPrimitive.Root ref={ref} className={cn("flex flex-col gap-3", className)} {...props} />;
});

export const RadioItem = forwardRef<
  ElementRef<typeof RadioPrimitive.Item>,
  ComponentPropsWithoutRef<typeof RadioPrimitive.Item>
>(function RadioItem({ className, ...props }, ref) {
  return (
    <RadioPrimitive.Item
      ref={ref}
      className={cn(
        "relative inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-border-strong bg-surface before:absolute before:-inset-2.5 data-[state=checked]:border-primary disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <RadioPrimitive.Indicator className="size-3 rounded-full bg-primary" />
    </RadioPrimitive.Item>
  );
});
