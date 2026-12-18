"use client";

/** Error from /api/v1 with the stable `code` the UI translates. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

let refreshing: Promise<boolean> | null = null;

/** One shared refresh at a time, even if several requests hit 401 together. */
function refreshOnce(): Promise<boolean> {
  refreshing ??= fetch("/api/v1/auth/refresh", { method: "POST", credentials: "same-origin" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Multipart upload (files) with the same refresh-and-retry as `api`. */
export async function apiUpload<T>(path: string, body: FormData): Promise<T> {
  const doFetch = () => fetch(`/api/v1${path}`, { method: "POST", body, credentials: "same-origin" });
  let res: Response;
  try {
    res = await doFetch();
    if (res.status === 401 && (await refreshOnce())) res = await doFetch();
  } catch {
    throw new ApiError(0, "network");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (data as { error?: { code?: string; details?: unknown } }).error;
    throw new ApiError(res.status, err?.code ?? "generic", err?.details);
  }
  return data as T;
}

/**
 * Calls the app's own API with the session cookies. On an expired access token
 * it refreshes once and retries. Throws ApiError with the server's error code.
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const doFetch = () =>
    fetch(`/api/v1${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      credentials: "same-origin",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

  let res: Response;
  try {
    res = await doFetch();
    const isAuthCall = path.startsWith("/auth/login") || path.startsWith("/auth/refresh");
    if (res.status === 401 && !isAuthCall && (await refreshOnce())) res = await doFetch();
  } catch {
    throw new ApiError(0, "network");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (data as { error?: { code?: string; details?: unknown } }).error;
    throw new ApiError(res.status, err?.code ?? "generic", err?.details);
  }
  return data as T;
}
