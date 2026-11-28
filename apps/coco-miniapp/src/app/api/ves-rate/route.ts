import { NextResponse } from "next/server";
import {
  parseDolarApiOficial,
  parseOpenErApiVes,
  type VesRateQuote,
} from "@/lib/ves-rate";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 5 * 60 * 1000;
const DOLAR_API_OFICIAL_URL = "https://ve.dolarapi.com/v1/dolares/oficial";
const OPEN_ER_API_USD_URL = "https://open.er-api.com/v6/latest/USD";

interface CachedRate {
  quote: VesRateQuote;
  expiresAt: number;
}

let cachedRate: CachedRate | null = null;

async function fetchJsonQuote(
  url: string,
  parser: (payload: unknown) => VesRateQuote | null
): Promise<VesRateQuote | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    return parser(json);
  } catch {
    return null;
  }
}

export async function GET() {
  const now = Date.now();
  if (cachedRate && now < cachedRate.expiresAt) {
    return NextResponse.json(
      {
        ok: true,
        rate: cachedRate.quote.rate,
        source: cachedRate.quote.source,
        updatedAt: cachedRate.quote.updatedAt,
      },
      {
        status: 200,
        headers: { "Cache-Control": "public, max-age=300" },
      }
    );
  }

  const quote =
    (await fetchJsonQuote(DOLAR_API_OFICIAL_URL, parseDolarApiOficial)) ??
    (await fetchJsonQuote(OPEN_ER_API_USD_URL, parseOpenErApiVes));

  if (!quote) {
    return NextResponse.json(
      {
        ok: false,
        rate: null,
        error: "RATE_UNAVAILABLE",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  cachedRate = {
    quote,
    expiresAt: now + CACHE_TTL_MS,
  };

  return NextResponse.json(
    {
      ok: true,
      rate: quote.rate,
      source: quote.source,
      updatedAt: quote.updatedAt,
    },
    {
      status: 200,
      headers: { "Cache-Control": "public, max-age=300" },
    }
  );
}
