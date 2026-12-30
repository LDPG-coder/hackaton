/** Live Ven&Pay gateway used by production Mini App builds. */
export const LIVE_VENPAY_GATEWAY_URL = "https://hackaton-mu-gules.vercel.app";

/** Local Next.js gateway used by `pnpm dev:web`. */
export const LOCAL_VENPAY_GATEWAY_URL = "http://127.0.0.1:3000";

/**
 * Resolves the Ven&Pay API origin for Mini App receipt sync (`POST /api/coco/topup`).
 * `NEXT_PUBLIC_VENPAY_API_URL` wins when set. Otherwise production builds use the
 * live Vercel gateway and local development keeps talking to 127.0.0.1:3000.
 */
export function resolveVenPayApiBaseUrl(
  configuredUrl: string | undefined = process.env.NEXT_PUBLIC_VENPAY_API_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV
): string {
  const trimmed = configuredUrl?.trim();
  if (trimmed) {
    return trimmed.replace(/\/+$/, "");
  }
  return nodeEnv === "production"
    ? LIVE_VENPAY_GATEWAY_URL
    : LOCAL_VENPAY_GATEWAY_URL;
}
