import { useSyncExternalStore } from "react";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const TOKEN_KEY = "access_token";
const SESSION_EVENT = "shopsphere-session";

// ---------- Session ----------
export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setAccessToken(token: string | null): void {
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

function subscribeToSession(onChange: () => void): () => void {
  window.addEventListener(SESSION_EVENT, onChange);
  window.addEventListener("storage", onChange); // sign-in or sign-out in another tab
  return () => {
    window.removeEventListener(SESSION_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The access token, null when signed out, or undefined until the browser has loaded it. */
export function useAccessToken(): string | null | undefined {
  return useSyncExternalStore<string | null | undefined>(
    subscribeToSession,
    getAccessToken,
    () => undefined
  );
}

// ---------- Requests ----------
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** FastAPI sends `detail` as text for our own errors and as a list for validation errors. */
function describeError(payload: unknown, status: number): string {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((entry) => {
      const field = Array.isArray(entry?.loc) ? entry.loc.at(-1) : null;
      const name = typeof field === "string" ? field.replaceAll("_", " ") : "";
      return `${name ? `${name}: ` : ""}${entry?.msg ?? "invalid value"}`;
    });
    if (messages.length > 0) return messages.join(". ");
  }
  return `Something went wrong (error ${status}). Please try again.`;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  /** Sent as JSON, or form-encoded when it is a URLSearchParams. */
  body?: object;
}

/** Call the backend, signed in if there is a session. Throws ApiError with a readable message. */
export async function api<T>(
  path: string,
  { method = "GET", body }: RequestOptions = {}
): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof URLSearchParams;
  if (body && !isForm) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/v1${path}`, {
      method,
      headers,
      body: isForm ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "Could not reach the ShopSphere server. Check your connection and try again.",
      0
    );
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token && token === getAccessToken()) {
      setAccessToken(null); // expired or invalid: back to signed out
      throw new ApiError("Your session has expired. Please log in again.", 401);
    }
    throw new ApiError(describeError(payload, response.status), response.status);
  }
  return payload as T;
}
