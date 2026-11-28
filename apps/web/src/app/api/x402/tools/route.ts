import { NextResponse } from "next/server";
import {
  COMBINED_RETAIL_MONTHLY_USD,
  COMING_SOON_TOOLS,
  CURATED_TOOLS,
} from "@venpay/shared";
import { getVenPayGatewayRuntime } from "@/lib/x402/gateway-runtime";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET() {
  const runtime = getVenPayGatewayRuntime();

  let callsBySlug = new Map<string, number>();
  try {
    const receipts = await runtime.repositories.receipts.listRecent(200);
    for (const r of receipts) {
      callsBySlug.set(r.toolSlug, (callsBySlug.get(r.toolSlug) ?? 0) + 1);
    }
  } catch {
    callsBySlug = new Map();
  }

  return NextResponse.json(
    {
      protocol: "x402-solana-venpay-v1",
      network: "solana-devnet",
      programId: runtime.programId,
      combinedRetailMonthlyUsd: COMBINED_RETAIL_MONTHLY_USD,
      tools: CURATED_TOOLS.map((t) => ({
        ...t,
        totalCallsOnChain: callsBySlug.get(t.slug) ?? 0,
      })),
      comingSoon: COMING_SOON_TOOLS,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
