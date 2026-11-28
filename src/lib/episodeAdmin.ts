import "server-only";
import { getHostAdminFetchBaseUrl } from "@/lib/hostAdminUrl";

export async function episodeAdminRequest(path: string, init: RequestInit = {}) {
  const base = getHostAdminFetchBaseUrl();
  const token = process.env.HOST_ADMIN_TOKEN?.trim();
  if (!base || !token) throw new Error("Episode service is not configured.");
  return fetch(`${base}/admin/episodes/${path}`, {
    ...init, headers: { ...Object.fromEntries(new Headers(init.headers)), Authorization: `Bearer ${token}` },
    cache: "no-store", signal: AbortSignal.timeout(20000)
  });
}
