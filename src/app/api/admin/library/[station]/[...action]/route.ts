import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { getHostAdminFetchBaseUrl } from "@/lib/hostAdminUrl";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ station: string; action: string[] }>;
}

const ALLOWED_STATIONS = new Set(["neuralcast", "neuralforge"]);

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function buildUpstreamPath(station: string, action: string[], method: string): string | null {
  if (!ALLOWED_STATIONS.has(station)) return null;
  if (method === "GET") {
    if (action.length === 1 && action[0] === "playlists") {
      return `/admin/library/${station}/playlists`;
    }
    if (action.length === 2 && action[0] === "playlists" && action[1] && !action[1].includes("..")) {
      return `/admin/library/${station}/playlists/${encodeURIComponent(action[1])}`;
    }
    return null;
  }
  if (method === "POST") {
    if (action.length === 1 && ["sync", "new-releases", "youtube-override"].includes(action[0])) {
      return `/admin/library/${station}/${action[0]}`;
    }
    return null;
  }
  return null;
}

async function handle(request: Request, context: RouteContext, method: "GET" | "POST") {
  const session = await getAuthSession();
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (method === "POST" && !isTrustedOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin requests are rejected." }, { status: 403 });
  }

  const { station, action } = await context.params;
  const upstreamPath = buildUpstreamPath(station, action, method);
  if (!upstreamPath) {
    return NextResponse.json({ error: "Unknown library route." }, { status: 404 });
  }

  const baseUrl = getHostAdminFetchBaseUrl();
  const token = process.env.HOST_ADMIN_TOKEN?.trim();
  if (!baseUrl || !token) {
    return NextResponse.json({ error: "Host admin API is not configured." }, { status: 503 });
  }

  try {
    const body = method === "POST" ? await request.text() : undefined;
    const response = await fetch(`${baseUrl}${upstreamPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000)
    });
    const payload = await response.json();
    return NextResponse.json(payload, {
      status: response.status,
      headers: { "Cache-Control": "private, no-store" }
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach the library admin service." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

export async function GET(request: Request, context: RouteContext) {
  return handle(request, context, "GET");
}

export async function POST(request: Request, context: RouteContext) {
  return handle(request, context, "POST");
}
