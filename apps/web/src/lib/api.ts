/**
 * API client.
 *
 * Every request is sent with the session cookie and, for state changing
 * requests, the CSRF token that the server set in a readable cookie. The
 * server is the only place that decides what the caller may do.
 */

export const API_BASE = (import.meta.env.VITE_API_BASE ?? "/api/v1") as string;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: { issues?: Array<{ path: string; message: string }> };

  constructor(status: number, code: string, message: string, details?: ApiError["details"]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Maps a field path from the server to a form error message. */
  fieldErrors(): Record<string, string> {
    const errors: Record<string, string> = {};
    for (const issue of this.details?.issues ?? []) {
      if (!errors[issue.path]) errors[issue.path] = issue.message;
    }
    return errors;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  if (!match) return null;
  return decodeURIComponent(match.slice(name.length + 1));
}

export function tenantSlug(): string | null {
  if (typeof window === "undefined") return null;
  // Only the public portal path carries a tenant slug. The workspace lives
  // under /workspace/agency/..., which must not be mistaken for a slug.
  const fromPath = window.location.pathname.match(/^\/agency\/([a-z0-9-]+)/i);
  if (fromPath) return fromPath[1].toLowerCase();
  return window.localStorage.getItem("tuitionbondhu.tenant");
}

export function setTenantSlug(slug: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("tuitionbondhu.tenant", slug);
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  raw?: boolean;
};

export function buildQuery(query?: RequestOptions["query"]): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    accept: "application/json",
    ...(options.headers ?? {}),
  };

  if (options.body !== undefined) headers["content-type"] = "application/json";

  if (method !== "GET" && method !== "HEAD") {
    const csrf = readCookie("tb_csrf");
    if (csrf) headers["x-csrf-token"] = csrf;
  }

  const slug = tenantSlug();
  if (slug) headers["x-tenant-slug"] = slug;

  const response = await fetch(`${API_BASE}${path}${buildQuery(options.query)}`, {
    method,
    headers,
    credentials: "include",
    signal: options.signal,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }

  if (!response.ok) {
    const errorPayload = (payload ?? {}) as {
      error?: { code?: string; message?: string; details?: { issues?: Array<{ path: string; message: string }> } };
    };
    throw new ApiError(
      response.status,
      errorPayload.error?.code ?? "ERROR",
      errorPayload.error?.message ?? "Request failed",
      errorPayload.error?.details,
    );
  }

  if (options.raw) return payload as T;

  const envelope = (payload ?? {}) as { data?: T; meta?: unknown };
  return (envelope.data !== undefined ? envelope.data : (payload as T)) as T;
}

export const api = {
  get: <T>(path: string, query?: RequestOptions["query"], signal?: AbortSignal) =>
    apiRequest<T>(path, { method: "GET", query, signal }),
  post: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "PATCH", body }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "PUT", body }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: "DELETE" }),
};

/**
 * GET that keeps the pagination envelope, so a list response can return both
 * the rows and the page metadata.
 */
export async function apiGetWithMeta<T>(
  path: string,
  query?: RequestOptions["query"],
  signal?: AbortSignal,
): Promise<{ data: T; meta?: { page: number; pageSize: number; total: number; totalPages: number; hasNext: boolean; hasPrev: boolean } }> {
  const response = await fetch(`${API_BASE}${path}${buildQuery(query)}`, {
    method: "GET",
    headers: { accept: "application/json", ...(tenantSlug() ? { "x-tenant-slug": tenantSlug() as string } : {}) },
    credentials: "include",
    signal,
  });

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }

  if (!response.ok) {
    const errorPayload = (payload ?? {}) as {
      error?: { code?: string; message?: string; details?: { issues?: Array<{ path: string; message: string }> } };
    };
    throw new ApiError(
      response.status,
      errorPayload.error?.code ?? "ERROR",
      errorPayload.error?.message ?? "Request failed",
      errorPayload.error?.details,
    );
  }

  const envelope = (payload ?? {}) as {
    data?: T;
    meta?: { page: number; pageSize: number; total: number; totalPages: number; hasNext: boolean; hasPrev: boolean };
  };
  return { data: (envelope.data ?? (payload as T)) as T, meta: envelope.meta };
}

/** Downloads a CSV endpoint as a file. */
export async function downloadCsv(path: string, filename: string): Promise<void> {
  const slug = tenantSlug();
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: slug ? { "x-tenant-slug": slug } : {},
  });
  if (!response.ok) {
    throw new ApiError(response.status, "EXPORT_FAILED", "The export could not be downloaded.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
