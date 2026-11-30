export function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  const allowedOrigins = new Set<string>();
  try {
    allowedOrigins.add(new URL(request.url).origin);
  } catch {
    // Ignore malformed request URLs; forwarded or configured origins may still match.
  }

  const configuredUrl = process.env.NEXTAUTH_URL?.trim();
  if (configuredUrl) {
    try {
      allowedOrigins.add(new URL(configuredUrl).origin);
    } catch {
      // Ignore malformed NEXTAUTH_URL.
    }
  }

  const forwardedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  if (forwardedHost && (forwardedProto === "http" || forwardedProto === "https")) {
    try {
      allowedOrigins.add(new URL(`${forwardedProto}://${forwardedHost}`).origin);
    } catch {
      // Ignore malformed forwarded headers.
    }
  }

  return allowedOrigins.has(originUrl.origin);
}
