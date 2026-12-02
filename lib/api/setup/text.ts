/**
 * POST/GET for endpoints that answer text (HTML previews, CSV/XLSX templates), which `send()` would try to
 * parse as JSON. Same auth, tenant and problem+json error handling as the core client.
 */
import { apiUrl, type Query } from "@/lib/api/core/config";
import { apiErrorFrom, type Problem } from "@/lib/api/core/errors";
import { emitUnauthenticated, getAccessToken, getTenantId } from "@/lib/auth/token";

export async function requestText(path: string, opts: { method?: "GET" | "POST"; body?: unknown; query?: Query; accept?: string; signal?: AbortSignal } = {}): Promise<string> {
  const headers: Record<string, string> = { Accept: opts.accept ?? "text/html" };
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const tenant = getTenantId();
  if (tenant) headers["X-Tenant-Id"] = tenant;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(apiUrl(path, opts.query), { method: opts.method ?? "GET", headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), signal: opts.signal });
  if (!res.ok) {
    let problem: Problem = { title: res.statusText || "Request failed", status: res.status };
    try {
      problem = { ...problem, ...((await res.json()) as Partial<Problem>), status: res.status };
    } catch {
      // not JSON
    }
    if (res.status === 401) emitUnauthenticated(problem);
    throw apiErrorFrom(problem);
  }
  return res.text();
}

/** Same, for a file download (Blob). */
export async function requestBlob(path: string, opts: { query?: Query; accept?: string } = {}): Promise<Blob> {
  const headers: Record<string, string> = { Accept: opts.accept ?? "*/*" };
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const tenant = getTenantId();
  if (tenant) headers["X-Tenant-Id"] = tenant;
  const res = await fetch(apiUrl(path, opts.query), { headers });
  if (!res.ok) throw apiErrorFrom({ title: res.statusText || "Request failed", status: res.status });
  return res.blob();
}
