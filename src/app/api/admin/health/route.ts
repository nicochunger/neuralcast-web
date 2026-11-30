import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { getHostAdminFetchBaseUrl } from "@/lib/hostAdminUrl";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAuthSession();
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const baseUrl = getHostAdminFetchBaseUrl();
  const token = process.env.HOST_ADMIN_TOKEN?.trim();
  if (!baseUrl || !token) {
    return NextResponse.json({ error: "Host admin API is not configured." }, { status: 503 });
  }

  try {
    const response = await fetch(`${baseUrl}/admin/health`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    const payload = await response.json();
    return NextResponse.json(payload, {
      status: response.status,
      headers: { "Cache-Control": "private, no-store" }
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach the host admin API." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
