"use client";

import { useSyncExternalStore } from "react";

const EVENT = "aakruti-flag";
// Used when the browser blocks storage (private mode), so the switch still works until reload.
const memory = new Map<string, boolean>();

function read(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "1" || saved === "0") return saved === "1";
  } catch {
    // Storage unavailable: fall back to memory.
  }
  return memory.get(key) ?? fallback;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** An on/off choice remembered on this device (e.g. sidebar collapsed). */
export function useStoredFlag(key: string, fallback = false): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(subscribe, () => read(key, fallback), () => fallback);
  const set = (on: boolean) => {
    memory.set(key, on);
    try {
      localStorage.setItem(key, on ? "1" : "0");
    } catch {
      // Not saved; memory keeps it for this visit.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [value, set];
}
