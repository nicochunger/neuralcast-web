import { getHostAdminFetchBaseUrl } from "@/lib/hostAdminUrl";
import { getDefaultHostChannel, getHostChannel, getStation } from "@/lib/stations";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ stationId: string }>;
}

const SAFE_MEDIA_ID = /^[A-Za-z0-9._-]{1,128}$/;

async function proxyAudio(request: Request, context: RouteContext, method: "GET" | "HEAD") {
  const { stationId } = await context.params;
  const station = getStation(stationId);
  if (!station) {
    return NextResponse.json({ error: "Unknown station." }, { status: 404 });
  }

  const search = new URL(request.url).searchParams;
  const channelId = search.get("channel");
  const mediaId = search.get("id")?.trim() ?? "";
  const channel = channelId ? getHostChannel(station, channelId) : getDefaultHostChannel(station);
  if (!channel) {
    return NextResponse.json({ error: "Unknown host channel." }, { status: 404 });
  }
  if (!SAFE_MEDIA_ID.test(mediaId)) {
    return NextResponse.json({ error: "Invalid host snippet ID." }, { status: 400 });
  }

  const baseUrl = getHostAdminFetchBaseUrl();
  const token = process.env.HOST_ADMIN_TOKEN?.trim();
  if (!baseUrl || !token) {
    return NextResponse.json({ error: "Host audio replay is not configured." }, { status: 503 });
  }

  const headers = new Headers({ Authorization: `Bearer ${token}` });
  const range = request.headers.get("range");
  if (range) {
    headers.set("Range", range);
  }

  try {
    const upstream = await fetch(
      `${baseUrl}/admin/host-channels/${encodeURIComponent(channel.id)}/companion/${encodeURIComponent(mediaId)}/audio`,
      {
        method,
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(20_000)
      }
    );

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: "Replayable host audio is unavailable." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const responseHeaders = new Headers({
      "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff"
    });
    for (const key of ["content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }

    return new Response(method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers: responseHeaders
    });
  } catch {
    return NextResponse.json({ error: "Unable to load host audio." }, { status: 502 });
  }
}

export async function GET(request: Request, context: RouteContext) {
  return proxyAudio(request, context, "GET");
}

export async function HEAD(request: Request, context: RouteContext) {
  return proxyAudio(request, context, "HEAD");
}
