const API = "/api/v1";
const HEADERS = { "Content-Type": "application/json", "X-JobWatch-Client": "web" };

export const UNAUTHORIZED = "jobwatch:unauthorized";

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  // Form uploads set their own multipart Content-Type.
  const headers = init.body instanceof FormData ? { "X-JobWatch-Client": "web" } : HEADERS;
  const response = await fetch(API + path, { credentials: "same-origin", headers, ...init });
  if (response.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED));
    throw new Error("unauthorized");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error?.message || response.statusText);
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

export async function login(username: string, password: string): Promise<boolean> {
  const response = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: HEADERS,
    credentials: "same-origin",
    body: JSON.stringify({ username, password }),
  });
  return response.ok;
}

/** For endpoints that answer with a file rather than JSON. */
export async function apiBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const response = await fetch(API + path, { credentials: "same-origin", headers: HEADERS, ...init });
  if (response.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED));
    throw new Error("unauthorized");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error?.message || response.statusText);
  }
  return response.blob();
}

export const resumePdfUrl = (id: number) => `${API}/resumes/${id}/pdf`;

export const DOWNLOAD_REGISTRY_URL = `${API}/settings/scrapers/registry.json`;
export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
