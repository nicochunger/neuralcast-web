const LOOPBACK_URL_PATTERN = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::|\/|$)/i;

/**
 * Resolve the base URL for server-to-server requests to the NeuralCast admin API.
 * Prefers HOST_ADMIN_INTERNAL_BASE_URL (e.g. local loopback on the VPS) when
 * HOST_ADMIN_BASE_URL points to a public remote host; preserves loopback
 * HOST_ADMIN_BASE_URL values used by local/offline test fixtures.
 */
export function getHostAdminFetchBaseUrl(): string | null {
  const external = process.env.HOST_ADMIN_BASE_URL?.trim();
  if (external && LOOPBACK_URL_PATTERN.test(external)) {
    return external.replace(/\/+$/, "");
  }
  const internal = process.env.HOST_ADMIN_INTERNAL_BASE_URL?.trim();
  if (internal) {
    return internal.replace(/\/+$/, "");
  }
  return external ? external.replace(/\/+$/, "") : null;
}

/**
 * Resolve the public base URL used to construct listener-facing URLs (podcast audio,
 * RSS feeds, artwork). Must always be reachable by external browsers.
 */
export function getHostAdminPublicBaseUrl(): string | null {
  const external = process.env.HOST_ADMIN_BASE_URL?.trim();
  return external ? external.replace(/\/+$/, "") : null;
}
