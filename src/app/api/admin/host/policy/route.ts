import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { getHostAdminFetchBaseUrl } from "@/lib/hostAdminUrl";

export const dynamic = "force-dynamic";

const SAFE_CHANNEL = /^[a-z0-9_-]{1,64}$/i;

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    return originUrl.origin === requestUrl.origin;
  } catch {
    return false;
  }
}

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
    const response = await fetch(`${baseUrl}/admin/host-policy`, {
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
      { error: "Unable to load host policy." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

export async function PUT(request: Request) {
  const session = await getAuthSession();
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!isTrustedOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin requests are rejected." }, { status: 403 });
  }

  const baseUrl = getHostAdminFetchBaseUrl();
  const token = process.env.HOST_ADMIN_TOKEN?.trim();
  if (!baseUrl || !token) {
    return NextResponse.json({ error: "Host admin API is not configured." }, { status: 503 });
  }

  let body: { channel?: unknown; host_profile?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const channel = typeof body.channel === "string" ? body.channel.trim() : "";
  const hostProfile = typeof body.host_profile === "string" ? body.host_profile.trim() : "";
  if (!SAFE_CHANNEL.test(channel) || !hostProfile) {
    return NextResponse.json({ error: "Valid channel and host_profile are required." }, { status: 400 });
  }

  try {
    const response = await fetch(`${baseUrl}/admin/host-policy/channels/${encodeURIComponent(channel)}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({ host_profile: hostProfile }),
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
      { error: "Unable to update host profile." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
