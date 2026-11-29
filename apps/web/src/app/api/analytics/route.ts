import { NextResponse } from "next/server";
import { COMBINED_RETAIL_MONTHLY_USD, LAMPORTS_PER_SOL } from "@venpay/shared";
import {
  sanitizeReceiptForAnalytics,
  sanitizeTopUpForPublicApi,
} from "@/lib/analytics-privacy";
import { getVenPayGatewayRuntime } from "@/lib/x402/gateway-runtime";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const walletFilter = searchParams.get("wallet")?.trim() || undefined;
  const runtime = getVenPayGatewayRuntime();

  try {
    const [receipts, topUps] = await Promise.all([
      runtime.repositories.receipts.listRecent(100, walletFilter),
      runtime.repositories.topUps.listRecent(50, walletFilter),
    ]);

    const byToolMap = new Map<
      string,
      {
        toolSlug: string;
        calls: number;
        totalLamports: number;
        totalUsd: number;
        retailMonthlyUsd: number;
      }
    >();
    const byHarnessMap = new Map<
      string,
      {
        harness: string;
        calls: number;
        totalLamports: number;
      }
    >();

    let totalSpentLamports = 0;
    let totalSpentUsd = 0;

    for (const r of receipts) {
      totalSpentLamports += r.amountLamports;
      totalSpentUsd += r.estimatedUsd;

      const t = byToolMap.get(r.toolSlug) ?? {
        toolSlug: r.toolSlug,
        calls: 0,
        totalLamports: 0,
        totalUsd: 0,
        retailMonthlyUsd: r.retailMonthlyUsd,
      };
      t.calls += 1;
      t.totalLamports += r.amountLamports;
      t.totalUsd += r.estimatedUsd;
      byToolMap.set(r.toolSlug, t);

      const h = byHarnessMap.get(r.harness) ?? {
        harness: r.harness,
        calls: 0,
        totalLamports: 0,
      };
      h.calls += 1;
      h.totalLamports += r.amountLamports;
      byHarnessMap.set(r.harness, h);
    }

    const byTool = Array.from(byToolMap.values()).sort((a, b) => b.calls - a.calls);
    const byHarness = Array.from(byHarnessMap.values()).sort((a, b) => b.calls - a.calls);

    const retailEquivalentMonthlyUsd =
      byTool.length > 0
        ? byTool.reduce((sum, item) => sum + item.retailMonthlyUsd, 0)
        : receipts.length > 0
          ? COMBINED_RETAIL_MONTHLY_USD
          : 0;
    const estimatedSavingsUsd = Math.max(0, retailEquivalentMonthlyUsd - totalSpentUsd);
    const totalCocoTopUpsUsd = topUps.reduce((sum, item) => sum + item.amountUsd, 0);
    const walletScoped = Boolean(walletFilter);
    const publicReceipts = receipts.map((r) =>
      sanitizeReceiptForAnalytics(r, { walletScoped })
    );
    const publicTopUps = topUps.map(sanitizeTopUpForPublicApi);

    return NextResponse.json(
      {
        backend: runtime.repositories.backend,
        scope: walletScoped ? "wallet" : "global",
        programId: runtime.programId,
        totalCalls: receipts.length,
        totalSpentLamports,
        totalSpentSol: totalSpentLamports / LAMPORTS_PER_SOL,
        totalSpentUsd,
        retailEquivalentMonthlyUsd,
        estimatedSavingsUsd,
        totalCocoTopUpsUsd,
        byTool,
        byHarness,
        receipts: publicReceipts,
        topUps: publicTopUps,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "ANALYTICS_ERROR",
        message: err instanceof Error ? err.message : "Failed to load Ven&Pay analytics.",
      },
      { status: 500 }
    );
  }
}
