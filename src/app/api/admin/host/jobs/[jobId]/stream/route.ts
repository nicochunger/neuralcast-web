import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { getHostAdminFetchBaseUrl } from "@/lib/hostAdminUrl";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ jobId: string }>;
}

const SAFE_JOB_ID = /^[A-Za-z0-9._-]{1,128}$/;

export async function GET(request: Request, context: RouteContext) {
  const session = await getAuthSession();
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { jobId } = await context.params;
  if (!SAFE_JOB_ID.test(jobId)) {
    return NextResponse.json({ error: "Invalid job ID." }, { status: 400 });
  }

  const baseUrl = getHostAdminFetchBaseUrl();
  const token = process.env.HOST_ADMIN_TOKEN?.trim();
  if (!baseUrl || !token) {
    return NextResponse.json({ error: "Host admin API is not configured." }, { status: 503 });
  }

  try {
    const upstream = await fetch(`${baseUrl}/admin/jobs/${encodeURIComponent(jobId)}/stream`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "text/event-stream"
      },
      cache: "no-store",
      signal: request.signal
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "Unable to stream job status." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "private, no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      }
    });
  } catch {
    return NextResponse.json({ error: "Job stream interrupted." }, { status: 502 });
  }
}
