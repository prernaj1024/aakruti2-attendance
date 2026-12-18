"use client";

import { useSyncExternalStore } from "react";

/** How times are shown and typed on this device: "12" (6:30 pm, the default) or "24" (18:30). */
export type Clock = "12" | "24";

const KEY = "aakruti.clock";
const EVENT = "aakruti-clock";
// Used when the browser blocks storage (private mode), so the switch still works until reload.
let memory: Clock | null = null;

function read(): Clock {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "12" || saved === "24") return saved;
  } catch {
    // Storage unavailable: fall back to memory.
  }
  return memory ?? "12";
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The device's 12 / 24-hour choice, shared by every screen that shows or asks for a time. */
export function useClock(): [Clock, (clock: Clock) => void] {
  const clock = useSyncExternalStore(subscribe, read, () => "12" as const);
  const set = (next: Clock) => {
    memory = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Not saved; memory keeps it for this visit.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [clock, set];
}
