import { COMBINED_RETAIL_MONTHLY_USD, VERIFIED_TOOLS_CATALOG } from "../marketplace/catalog";

export type AnalyticsHarness =
  | "antigravity"
  | "opencode"
  | "cursor"
  | "claude"
  | "sandbox"
  | "other";

export interface CallReceiptRecord {
  id: string;
  createdAt: string;
  walletAddress: string;
  harness: AnalyticsHarness;
  toolSlug: string;
  amountLamports: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  txSignature: string;
  status: "success" | "provider_error" | string;
  latencyMs: number;
  cached: boolean;
  inputSummary: string | null;
  explorerUrl: string;
}

export interface CocoTopUpRecord {
  id: string;
  createdAt: string;
  cocoWalletAddress: string;
  solanaVaultOwner: string;
  paymentMethod: "polygon_usdc" | "pago_movil_bs" | string;
  amountUsd: number;
  cocoTxHash: string;
  devnetCreditLamports: number;
  devnetCreditTx: string | null;
  solanaExplorerUrl: string | null;
  status: "pending" | "credited" | "failed" | string;
}

export interface ToolDistributionItem {
  toolSlug: string;
  calls: number;
  totalLamports: number;
  totalUsd: number;
  retailMonthlyUsd: number;
}

export interface HarnessDistributionItem {
  harness: AnalyticsHarness;
  calls: number;
  totalLamports: number;
}

export interface NormalizedAnalyticsData {
  totalCalls: number;
  totalSpentLamports: number;
  totalSpentSol: number;
  totalSpentUsd: number;
  retailEquivalentMonthlyUsd: number;
  estimatedSavingsUsd: number;
  totalCocoTopUpsUsd: number;
  byTool: ToolDistributionItem[];
  byHarness: HarnessDistributionItem[];
  receipts: CallReceiptRecord[];
  topUps: CocoTopUpRecord[];
}

const LAMPORTS_PER_SOL = 1_000_000_000;

const RETAIL_PRICE_BY_SLUG: Record<string, number> = Object.fromEntries(
  VERIFIED_TOOLS_CATALOG.map((t) => [t.slug, t.retailMonthlyUsd])
);

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function normalizeHarness(raw: unknown): AnalyticsHarness {
  if (
    raw === "antigravity" ||
    raw === "opencode" ||
    raw === "cursor" ||
    raw === "claude" ||
    raw === "sandbox" ||
    raw === "other"
  ) {
    return raw;
  }
  return "other";
}

function normalizeReceipt(raw: Record<string, unknown>, index: number): CallReceiptRecord {
  const toolSlug = str(raw.toolSlug ?? raw.tool_slug, "unknown");
  const txSignature = str(raw.txSignature ?? raw.tx_signature);
  const explicitExplorer = str(raw.explorerUrl ?? raw.explorer_url);
  const inputSummaryRaw = raw.inputSummary ?? raw.input_summary;

  return {
    id: str(raw.id, `receipt-${index}`),
    createdAt: str(raw.createdAt ?? raw.created_at, new Date().toISOString()),
    walletAddress: str(raw.walletAddress ?? raw.wallet_address, "unknown"),
    harness: normalizeHarness(raw.harness),
    toolSlug,
    amountLamports: num(raw.amountLamports ?? raw.amount_lamports),
    estimatedUsd: num(raw.estimatedUsd ?? raw.estimated_usd),
    retailMonthlyUsd: num(
      raw.retailMonthlyUsd ?? raw.retail_monthly_usd,
      RETAIL_PRICE_BY_SLUG[toolSlug] ?? 49
    ),
    txSignature,
    status: str(raw.status, "success"),
    latencyMs: num(raw.latencyMs ?? raw.latency_ms),
    cached: Boolean(raw.cached),
    inputSummary: typeof inputSummaryRaw === "string" && inputSummaryRaw.trim() ? inputSummaryRaw : null,
    explorerUrl:
      explicitExplorer ||
      (txSignature ? `https://explorer.solana.com/tx/${txSignature}?cluster=devnet` : ""),
  };
}

function normalizeTopUp(raw: Record<string, unknown>, index: number): CocoTopUpRecord {
  const devnetRaw = raw.devnetCreditTx ?? raw.devnet_credit_tx;
  const devnetCreditTx = typeof devnetRaw === "string" && devnetRaw.length > 0 ? devnetRaw : null;
  const explicitExplorer = raw.solanaExplorerUrl ?? raw.solana_explorer_url;

  return {
    id: str(raw.id, `topup-${index}`),
    createdAt: str(raw.createdAt ?? raw.created_at, new Date().toISOString()),
    cocoWalletAddress: str(raw.cocoWalletAddress ?? raw.coco_wallet_address),
    solanaVaultOwner: str(raw.solanaVaultOwner ?? raw.solana_vault_owner),
    paymentMethod: str(raw.paymentMethod ?? raw.payment_method, "polygon_usdc"),
    amountUsd: num(raw.amountUsd ?? raw.amount_usd),
    cocoTxHash: str(raw.cocoTxHash ?? raw.coco_tx_hash),
    devnetCreditLamports: num(raw.devnetCreditLamports ?? raw.devnet_credit_lamports),
    devnetCreditTx,
    solanaExplorerUrl:
      typeof explicitExplorer === "string" && explicitExplorer.length > 0
        ? explicitExplorer
        : devnetCreditTx
          ? `https://explorer.solana.com/tx/${devnetCreditTx}?cluster=devnet`
          : null,
    status: str(raw.status, "credited"),
  };
}

/**
 * Normalizes /api/analytics JSON payloads whether returned in @venpay/shared camelCase
 * or Supabase snake_case DTO format.
 */
export function normalizeAnalyticsPayload(payload: unknown): NormalizedAnalyticsData {
  const root = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  const summary = (
    root.summary && typeof root.summary === "object" ? root.summary : root
  ) as Record<string, unknown>;

  const rawReceipts = Array.isArray(root.receipts)
    ? root.receipts
    : Array.isArray(root.callReceipts)
      ? root.callReceipts
      : Array.isArray(root.call_receipts)
        ? root.call_receipts
        : [];

  const rawTopUps = Array.isArray(root.topUps)
    ? root.topUps
    : Array.isArray(root.cocoTopUps)
      ? root.cocoTopUps
      : Array.isArray(root.coco_topups)
        ? root.coco_topups
        : [];

  const receipts = rawReceipts
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map(normalizeReceipt);

  const topUps = rawTopUps
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map(normalizeTopUp);

  const toolMap = new Map<string, ToolDistributionItem>();
  const harnessMap = new Map<AnalyticsHarness, HarnessDistributionItem>();

  for (const r of receipts) {
    const existingTool = toolMap.get(r.toolSlug) ?? {
      toolSlug: r.toolSlug,
      calls: 0,
      totalLamports: 0,
      totalUsd: 0,
      retailMonthlyUsd: r.retailMonthlyUsd,
    };
    existingTool.calls += 1;
    existingTool.totalLamports += r.amountLamports;
    existingTool.totalUsd += r.estimatedUsd;
    toolMap.set(r.toolSlug, existingTool);

    const existingHarness = harnessMap.get(r.harness) ?? {
      harness: r.harness,
      calls: 0,
      totalLamports: 0,
    };
    existingHarness.calls += 1;
    existingHarness.totalLamports += r.amountLamports;
    harnessMap.set(r.harness, existingHarness);
  }

  const rawByTool = Array.isArray(root.byTool ?? root.by_tool)
    ? ((root.byTool ?? root.by_tool) as Array<Record<string, unknown>>)
    : null;
  const byTool: ToolDistributionItem[] = rawByTool
    ? rawByTool.map((row) => {
        const slug = str(row.toolSlug ?? row.tool_slug, "unknown");
        return {
          toolSlug: slug,
          calls: num(row.calls ?? row.count),
          totalLamports: num(row.totalLamports ?? row.total_lamports),
          totalUsd: num(row.totalUsd ?? row.total_usd),
          retailMonthlyUsd: num(
            row.retailMonthlyUsd ?? row.retail_monthly_usd,
            RETAIL_PRICE_BY_SLUG[slug] ?? 49
          ),
        };
      })
    : Array.from(toolMap.values()).sort((a, b) => b.calls - a.calls);

  const rawByHarness = Array.isArray(root.byHarness ?? root.by_harness)
    ? ((root.byHarness ?? root.by_harness) as Array<Record<string, unknown>>)
    : null;
  const byHarness: HarnessDistributionItem[] = rawByHarness
    ? rawByHarness.map((row) => ({
        harness: normalizeHarness(row.harness),
        calls: num(row.calls ?? row.count),
        totalLamports: num(row.totalLamports ?? row.total_lamports),
      }))
    : Array.from(harnessMap.values()).sort((a, b) => b.calls - a.calls);

  const computedTotalCalls = receipts.length || byTool.reduce((s, t) => s + t.calls, 0);
  const totalCalls = num(summary.totalCalls ?? summary.total_calls, computedTotalCalls);

  const computedLamports =
    receipts.reduce((s, r) => s + r.amountLamports, 0) ||
    byTool.reduce((s, t) => s + t.totalLamports, 0);
  const totalSpentLamports = num(
    summary.totalSpentLamports ?? summary.total_spent_lamports,
    computedLamports
  );

  const computedUsd =
    receipts.reduce((s, r) => s + r.estimatedUsd, 0) ||
    byTool.reduce((s, t) => s + t.totalUsd, 0);
  const totalSpentUsd = num(summary.totalSpentUsd ?? summary.total_spent_usd, computedUsd);

  const uniqueRetailMonthlyUsd =
    byTool.length > 0
      ? byTool.reduce((sum, item) => sum + item.retailMonthlyUsd, 0)
      : totalCalls > 0
        ? COMBINED_RETAIL_MONTHLY_USD
        : 0;

  const retailEquivalentMonthlyUsd = num(
    summary.retailEquivalentMonthlyUsd ?? summary.retail_equivalent_monthly_usd,
    uniqueRetailMonthlyUsd
  );

  const estimatedSavingsUsd = num(
    summary.estimatedSavingsUsd ?? summary.estimated_savings_usd,
    Math.max(0, retailEquivalentMonthlyUsd - totalSpentUsd)
  );

  const totalCocoTopUpsUsd = num(
    summary.totalCocoTopUpsUsd ?? summary.total_coco_topups_usd,
    topUps.reduce((sum, item) => sum + item.amountUsd, 0)
  );

  return {
    totalCalls,
    totalSpentLamports,
    totalSpentSol: totalSpentLamports / LAMPORTS_PER_SOL,
    totalSpentUsd,
    retailEquivalentMonthlyUsd,
    estimatedSavingsUsd,
    totalCocoTopUpsUsd,
    byTool,
    byHarness,
    receipts,
    topUps,
  };
}

export function truncateMiddle(value: string, head = 6, tail = 6): string {
  if (!value) return "—";
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}
