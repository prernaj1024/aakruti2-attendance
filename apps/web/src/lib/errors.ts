import { format, type Messages } from "@aakruti/i18n";
import { ApiError } from "./api-client";

/** Turns any thrown error into a translated sentence for the user. */
export function errorMessage(t: Messages, err: unknown): string {
  if (!(err instanceof ApiError)) return t.errors.generic;
  if (err.code === "invalid_input" && Array.isArray(err.details)) {
    const first = (err.details as { code?: string }[])[0]?.code;
    if (first && first in t.errors) return t.errors[first as keyof Messages["errors"]];
  }
  const key = err.code as keyof Messages["errors"];
  const template = key in t.errors ? t.errors[key] : t.errors.generic;
  const details = (err.details ?? {}) as Record<string, string | number>;
  return format(template, details);
}
