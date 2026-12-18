"use client";

import { useCallback, useRef, useState } from "react";

/** Everything the form would send, as one comparable string (files by name and size). */
const snapshot = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === "string" ? v : `${v.name}:${v.size}`]));

/**
 * Save buttons stay disabled until something in the form changes, and go back to disabled once it's saved.
 * Pass `bind` as the <form>'s ref, use `dirty` for the button, and call `markSaved()` after a save when the form stays open.
 * Also notices values set by code (hidden inputs, "use my location"), since it re-checks after clicks and DOM changes.
 */
export function useDirtyForm() {
  const [dirty, setDirty] = useState(false);
  const form = useRef<HTMLFormElement | null>(null);
  const base = useRef("");
  const detach = useRef<(() => void) | null>(null);

  const bind = useCallback((node: HTMLFormElement | null) => {
    detach.current?.();
    detach.current = null;
    form.current = node;
    if (!node) return;
    base.current = snapshot(node);
    setDirty(false);
    let timer = 0;
    // Re-check after React has rendered the change.
    const check = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => form.current && setDirty(snapshot(form.current) !== base.current), 0);
    };
    const events = ["input", "change", "click", "keyup", "reset"];
    for (const e of events) node.addEventListener(e, check);
    const observer = new MutationObserver(check);
    observer.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ["value", "checked"] });
    detach.current = () => {
      for (const e of events) node.removeEventListener(e, check);
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  const markSaved = useCallback(() => {
    if (form.current) base.current = snapshot(form.current);
    setDirty(false);
  }, []);

  return { bind, dirty, markSaved };
}
