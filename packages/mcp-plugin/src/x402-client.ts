import { z } from "zod";
import { loadDelegateKeypair, type VenPayPluginConfig } from "./config.js";
import { logInfo, logWarn } from "./logger.js";
import type { VaultSettler, VaultStatusResult } from "./solana-vault.js";

export type CuratedToolSlug = "firecrawl_scrape" | "elevenlabs_tts" | "solana_audit";

export interface CuratedToolEntry {
  slug: CuratedToolSlug;
  mcpToolName: string;
  name: string;
  provider: string;
  description: string;
  priceLamports: number;
  priceSol: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  verified: true;
  active: boolean;
  totalCallsOnChain?: number;
}

export interface ComingSoonToolEntry {
  slug: string;
  name: string;
  retailMonthlyUsd: number;
  status: "coming_soon";
  reason: string;
}

export const CURATED_TOOLS: readonly CuratedToolEntry[] = [
  {
    slug: "firecrawl_scrape",
    mcpToolName: "venpay_firecrawl_scrape",
    name: "Firecrawl Web Scrape",
    provider: "Firecrawl",
    description: "Extract clean markdown, HTML, links, and metadata from any public URL without a Firecrawl subscription.",
    priceLamports: 2_000_000,
    priceSol: 0.002,
    estimatedUsd: 0.004,
    retailMonthlyUsd: 19,
    verified: true,
    active: true,
  },
  {
    slug: "elevenlabs_tts",
    mcpToolName: "venpay_elevenlabs_tts",
    name: "ElevenLabs Voice TTS",
    provider: "ElevenLabs",
    description: "Generate spoken audio (MP3 base64) up to 300 characters per call without an ElevenLabs subscription.",
    priceLamports: 5_000_000,
    priceSol: 0.005,
    estimatedUsd: 0.01,
    retailMonthlyUsd: 22,
    verified: true,
    active: true,
  },
  {
    slug: "solana_audit",
    mcpToolName: "venpay_solana_audit",
    name: "Solana On-Chain Audit",
    provider: "Solana RPC",
    description: "Inspect SOL balance, SPL token accounts, program ownership, and recent signatures on Devnet or Mainnet.",
    priceLamports: 1_000_000,
    priceSol: 0.001,
    estimatedUsd: 0.002,
    retailMonthlyUsd: 49,
    verified: true,
    active: true,
  },
] as const;

export const COMING_SOON_TOOLS: readonly ComingSoonToolEntry[] = [
  {
    slug: "figma_inspect",
    name: "Figma Design Inspect",
    retailMonthlyUsd: 15,
    status: "coming_soon",
    reason: "Community MCP publishing awaits automated SSRF sandboxing and stake slashing in Phase 2.",
  },
  {
    slug: "linear_sync",
    name: "Linear Issue Sync",
    retailMonthlyUsd: 16,
    status: "coming_soon",
    reason: "Community MCP publishing awaits automated security audits in Phase 2.",
  },
  {
    slug: "notion_knowledge",
    name: "Notion Knowledge Base",
    retailMonthlyUsd: 18,
    status: "coming_soon",
    reason: "Community MCP publishing awaits automated security audits in Phase 2.",
  },
  {
    slug: "github_pro",
    name: "GitHub Pro Actions",
    retailMonthlyUsd: 21,
    status: "coming_soon",
    reason: "Community MCP publishing awaits automated security audits in Phase 2.",
  },
] as const;

export const X402ChallengeSchema = z.object({
  protocol: z.literal("x402-solana-venpay-v1"),
  network: z.string().min(1),
  programId: z.string().min(32),
  toolSlug: z.string().min(1),
  amountLamports: z.number().int().positive(),
  estimatedUsd: z.number().nonnegative(),
  retailMonthlyUsd: z.number().nonnegative(),
  nonce: z.string().min(1).max(64),
  expiresAt: z.string().min(1),
});

export type X402Challenge = z.infer<typeof X402ChallengeSchema>;

export interface PaymentReceiptSummary {
  signature: string;
  nonce: string;
  amountLamports: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  explorerUrl: string;
}

export interface PaidToolCallResult<T = unknown> {
  toolSlug: CuratedToolSlug;
  data: T;
  payment: PaymentReceiptSummary | null;
}

export interface WalletReceiptSummary {
  id: string;
  createdAt: string;
  toolSlug: string;
  harness: string;
  amountLamports: number;
  amountSol: number;
  estimatedUsd: number;
  status: string;
  inputSummary: string | null;
  cached: boolean;
  txSignature: string;
  explorerUrl: string;
}

export interface WalletDailyPoint {
  createdAt: string;
  amountLamports: number;
  estimatedUsd: number;
}

export interface WalletAnalyticsSnapshot {
  status: "live" | "offline" | "unconfigured";
  backend: string | null;
  error?: string;
  totalCalls: number;
  totalSpentUsd: number | null;
  estimatedSavingsUsd: number | null;
  last24hCalls: number;
  last24hSpentLamports: number;
  last24hSpentSol: number;
  recentReceipts: WalletReceiptSummary[];
  dailyBasis: WalletDailyPoint[];
}

export interface WalletToolCapacity {
  slug: CuratedToolSlug;
  mcpToolName: string;
  name: string;
  provider: string;
  priceLamports: number;
  priceSol: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  active: boolean;
  remainingCalls: number;
  withinPerCallCap: boolean;
  totalCallsOnChain?: number;
}

export interface WalletDashboardSnapshot {
  gatewayUrl: string;
  fetchedAt: string;
  vaultExplorerUrl: string | null;
  vault: VaultStatusResult;
  tools: WalletToolCapacity[];
  analytics: WalletAnalyticsSnapshot;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const LAMPORTS_PER_SOL_NUM = 1_000_000_000;
const REQUEST_TIMEOUT_MS = 20_000;
const DISCOVERY_TIMEOUT_MS = 5_000;
const ANALYTICS_TIMEOUT_MS = 4_000;
const DAY_MS = 86_400_000;

async function readJsonSafe(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { rawText: text };
  }
}

export class VenPayX402Client {
  private readonly config: VenPayPluginConfig;
  private readonly settler: VaultSettler;
  private readonly fetchImpl: FetchLike;

  constructor(options: {
    config: VenPayPluginConfig;
    settler: VaultSettler;
    fetchImpl?: FetchLike;
  }) {
    this.config = options.config;
    this.settler = options.settler;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async getVaultStatus(overrideOwner?: string): Promise<VaultStatusResult> {
    const delegateKeypair = loadDelegateKeypair(this.config);
    const vaultOwner = overrideOwner?.trim() || this.config.vaultOwner;
    return this.settler.getVaultStatus(
      this.config.programId,
      vaultOwner,
      delegateKeypair?.publicKey.toBase58(),
      this.config.maxPerCallLamports
    );
  }

  async getWalletDashboard(overrideOwner?: string): Promise<WalletDashboardSnapshot> {
    const targetOwner = overrideOwner?.trim() || this.config.vaultOwner;
    const [vault, discovery, analytics] = await Promise.all([
      this.getVaultStatus(overrideOwner),
      this.discoverTools(),
      targetOwner
        ? this.fetchWalletAnalytics(targetOwner)
        : Promise.resolve<WalletAnalyticsSnapshot>({
            status: "unconfigured",
            backend: null,
            totalCalls: 0,
            totalSpentUsd: null,
            estimatedSavingsUsd: null,
            last24hCalls: 0,
            last24hSpentLamports: 0,
            last24hSpentSol: 0,
            recentReceipts: [],
            dailyBasis: [],
          }),
    ]);

    const balanceLamports = vault.balanceLamports ?? 0;
    const effectiveMaxPerCall =
      typeof vault.maxPerCallLamports === "number"
        ? Math.min(vault.maxPerCallLamports, vault.localMaxPerCallLamports)
        : vault.localMaxPerCallLamports;

    const tools: WalletToolCapacity[] = discovery.tools.map((entry) => ({
      slug: entry.slug,
      mcpToolName: entry.mcpToolName,
      name: entry.name,
      provider: entry.provider,
      priceLamports: entry.priceLamports,
      priceSol: entry.priceSol,
      estimatedUsd: entry.estimatedUsd,
      retailMonthlyUsd: entry.retailMonthlyUsd,
      active: entry.active,
      remainingCalls:
        balanceLamports > 0 && entry.priceLamports > 0
          ? Math.floor(balanceLamports / entry.priceLamports)
          : 0,
      withinPerCallCap: entry.priceLamports <= effectiveMaxPerCall,
      ...(typeof entry.totalCallsOnChain === "number"
        ? { totalCallsOnChain: entry.totalCallsOnChain }
        : {}),
    }));

    return {
      gatewayUrl: this.config.gatewayUrl,
      fetchedAt: new Date().toISOString(),
      vaultExplorerUrl: vault.vaultPda
        ? `https://explorer.solana.com/address/${vault.vaultPda}?cluster=devnet`
        : null,
      vault,
      tools,
      analytics,
    };
  }

  private async fetchWalletAnalytics(vaultOwner: string): Promise<WalletAnalyticsSnapshot> {
    const offline = (error: string): WalletAnalyticsSnapshot => ({
      status: "offline",
      backend: null,
      error,
      totalCalls: 0,
      totalSpentUsd: null,
      estimatedSavingsUsd: null,
      last24hCalls: 0,
      last24hSpentLamports: 0,
      last24hSpentSol: 0,
      recentReceipts: [],
      dailyBasis: [],
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ANALYTICS_TIMEOUT_MS);
    try {
      const url = `${this.config.gatewayUrl}/api/analytics?wallet=${encodeURIComponent(vaultOwner)}`;
      const res = await this.fetchImpl(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (!res.ok) {
        return offline(`Gateway analytics returned HTTP ${res.status}`);
      }

      const raw = (await readJsonSafe(res)) as {
        backend?: unknown;
        totalCalls?: unknown;
        totalSpentUsd?: unknown;
        estimatedSavingsUsd?: unknown;
        receipts?: unknown;
      } | null;

      if (!raw || typeof raw !== "object" || !Array.isArray(raw.receipts)) {
        return offline("Invalid analytics payload from gateway");
      }

      const nowMs = Date.now();
      let last24hCalls = 0;
      let last24hSpentLamports = 0;
      const dailyBasis: WalletDailyPoint[] = [];
      const recentReceipts: WalletReceiptSummary[] = [];

      for (const item of raw.receipts.slice(0, 100)) {
        if (!item || typeof item !== "object") continue;
        const r = item as Record<string, unknown>;
        const createdAt = typeof r.createdAt === "string" ? r.createdAt : "";
        const createdMs = Date.parse(createdAt);
        const amountLamports =
          typeof r.amountLamports === "number" && Number.isFinite(r.amountLamports)
            ? r.amountLamports
            : 0;
        const estimatedUsd =
          typeof r.estimatedUsd === "number" && Number.isFinite(r.estimatedUsd)
            ? r.estimatedUsd
            : 0;

        if (createdAt && Number.isFinite(createdMs)) {
          dailyBasis.push({ createdAt, amountLamports, estimatedUsd });
          if (nowMs - createdMs <= DAY_MS && nowMs - createdMs >= -60_000) {
            last24hCalls += 1;
            last24hSpentLamports += amountLamports;
          }
        }

        if (recentReceipts.length < 8 && typeof r.txSignature === "string" && r.txSignature) {
          recentReceipts.push({
            id: typeof r.id === "string" ? r.id : r.txSignature,
            createdAt,
            toolSlug: typeof r.toolSlug === "string" ? r.toolSlug : "unknown",
            harness: typeof r.harness === "string" ? r.harness : "unknown",
            amountLamports,
            amountSol: amountLamports / LAMPORTS_PER_SOL_NUM,
            estimatedUsd,
            status: typeof r.status === "string" ? r.status : "success",
            inputSummary: typeof r.inputSummary === "string" ? r.inputSummary : null,
            cached: r.cached === true,
            txSignature: r.txSignature,
            explorerUrl:
              typeof r.explorerUrl === "string" && r.explorerUrl
                ? r.explorerUrl
                : `https://explorer.solana.com/tx/${r.txSignature}?cluster=devnet`,
          });
        }
      }

      const totalCalls =
        typeof raw.totalCalls === "number" && Number.isFinite(raw.totalCalls)
          ? raw.totalCalls
          : raw.receipts.length;
      const totalSpentUsd =
        typeof raw.totalSpentUsd === "number" && Number.isFinite(raw.totalSpentUsd)
          ? raw.totalSpentUsd
          : null;
      const estimatedSavingsUsd =
        typeof raw.estimatedSavingsUsd === "number" && Number.isFinite(raw.estimatedSavingsUsd)
          ? raw.estimatedSavingsUsd
          : null;

      return {
        status: "live",
        backend: typeof raw.backend === "string" ? raw.backend : null,
        totalCalls,
        totalSpentUsd,
        estimatedSavingsUsd,
        last24hCalls,
        last24hSpentLamports,
        last24hSpentSol: last24hSpentLamports / LAMPORTS_PER_SOL_NUM,
        recentReceipts,
        dailyBasis,
      };
    } catch (err) {
      return offline(err instanceof Error ? err.message : "Gateway analytics unreachable");
    } finally {
      clearTimeout(timer);
    }
  }

  async discoverTools(): Promise<{
    gatewayUrl: string;
    source: "gateway+chain" | "catalog+chain" | "catalog";
    tools: CuratedToolEntry[];
    comingSoon: readonly ComingSoonToolEntry[];
  }> {
    let tools: CuratedToolEntry[] = CURATED_TOOLS.map((t) => ({ ...t }));
    let fromGateway = false;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);
      const res = await this.fetchImpl(`${this.config.gatewayUrl}/api/x402/tools`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (res.ok) {
        const body = (await res.json()) as { tools?: Array<Partial<CuratedToolEntry>> };
        if (Array.isArray(body?.tools) && body.tools.length > 0) {
          fromGateway = true;
          const bySlug = new Map(body.tools.map((item) => [item.slug, item]));
          tools = tools.map((base) => {
            const remote = bySlug.get(base.slug);
            if (!remote) return base;
            return {
              ...base,
              priceLamports: typeof remote.priceLamports === "number" ? remote.priceLamports : base.priceLamports,
              priceSol:
                typeof remote.priceLamports === "number"
                  ? remote.priceLamports / 1_000_000_000
                  : base.priceSol,
              estimatedUsd: typeof remote.estimatedUsd === "number" ? remote.estimatedUsd : base.estimatedUsd,
              active: typeof remote.active === "boolean" ? remote.active : base.active,
            };
          });
        }
      }
    } catch (err) {
      logWarn("Gateway tool discovery unavailable; falling back to curated catalog", {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    let fromChain = false;
    if (this.config.programId) {
      const programId = this.config.programId;
      await Promise.all(
        tools.map(async (entry) => {
          try {
            const onChain = await this.settler.getToolOnChain(programId, entry.slug);
            if (onChain) {
              fromChain = true;
              entry.priceLamports = onChain.priceLamports;
              entry.priceSol = onChain.priceLamports / 1_000_000_000;
              entry.active = onChain.active && onChain.verified;
              entry.totalCallsOnChain = onChain.totalCalls;
            }
          } catch (err) {
            logWarn("Failed to read ToolRegistry PDA", {
              slug: entry.slug,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })
      );
    }

    const source = fromGateway
      ? "gateway+chain"
      : fromChain
        ? "catalog+chain"
        : "catalog";

    return {
      gatewayUrl: this.config.gatewayUrl,
      source,
      tools,
      comingSoon: COMING_SOON_TOOLS,
    };
  }

  async callPaidTool<T = unknown>(
    toolSlug: CuratedToolSlug,
    payload: Record<string, unknown>
  ): Promise<PaidToolCallResult<T>> {
    const endpoint = `${this.config.gatewayUrl}/api/x402/tools/${toolSlug}`;
    const bodyText = JSON.stringify(payload);

    const firstRes = await this.postWithTimeout(endpoint, bodyText, {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-VENPAY-HARNESS": this.config.harness,
    });

    if (firstRes.ok) {
      const data = (await readJsonSafe(firstRes)) as T;
      return { toolSlug, data, payment: null };
    }

    if (firstRes.status !== 402) {
      const errBody = await readJsonSafe(firstRes);
      throw new Error(
        `Gateway error (${firstRes.status}) calling ${toolSlug}: ${JSON.stringify(errBody)}`
      );
    }

    const challengeJson = await readJsonSafe(firstRes);
    const parsed = X402ChallengeSchema.safeParse(challengeJson);
    if (!parsed.success) {
      throw new Error(`Invalid HTTP 402 x402 challenge payload: ${parsed.error.message}`);
    }
    const challenge = parsed.data;

    if (challenge.toolSlug !== toolSlug) {
      throw new Error(
        `x402 challenge tool mismatch: requested "${toolSlug}", received "${challenge.toolSlug}"`
      );
    }

    const expiresMs = Date.parse(challenge.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      throw new Error(`x402 challenge nonce "${challenge.nonce}" is already expired (${challenge.expiresAt})`);
    }

    if (challenge.amountLamports > this.config.maxPerCallLamports) {
      throw new Error(
        `Local guardrail blocked payment: ${challenge.amountLamports} lamports exceeds VENPAY_MAX_PER_CALL_LAMPORTS (${this.config.maxPerCallLamports})`
      );
    }

    if (this.config.programId && challenge.programId !== this.config.programId) {
      throw new Error(
        `Program ID mismatch: gateway requested ${challenge.programId}, plugin configured for ${this.config.programId}`
      );
    }

    if (!this.config.vaultOwner) {
      throw new Error("VENPAY_VAULT_OWNER is not configured. Set it to your Solana Devnet AgentVault owner pubkey.");
    }

    const delegateKeypair = loadDelegateKeypair(this.config);
    if (!delegateKeypair) {
      throw new Error(
        "Scoped delegate keypair is not configured. Set VENPAY_DELEGATE_KEYPAIR_PATH or VENPAY_DELEGATE_KEYPAIR_JSON."
      );
    }

    logInfo("Settling x402 challenge on Solana Devnet", {
      toolSlug,
      nonce: challenge.nonce,
      amountLamports: challenge.amountLamports,
      programId: challenge.programId,
    });

    const settlement = await this.settler.settleCall({
      programId: challenge.programId,
      toolSlug,
      nonce: challenge.nonce,
      vaultOwner: this.config.vaultOwner,
      delegateKeypair,
      expectedAmountLamports: challenge.amountLamports,
    });

    const xPaymentHeader = JSON.stringify({
      signature: settlement.signature,
      nonce: challenge.nonce,
      vaultOwner: this.config.vaultOwner,
      mode: "vault_settle",
      harness: this.config.harness,
    });

    const retryRes = await this.postWithTimeout(endpoint, bodyText, {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-VENPAY-HARNESS": this.config.harness,
      "X-PAYMENT": xPaymentHeader,
    });

    const retryBody = await readJsonSafe(retryRes);
    if (!retryRes.ok) {
      throw new Error(
        `Gateway rejected paid retry (${retryRes.status}) for tx ${settlement.signature}: ${JSON.stringify(retryBody)}`
      );
    }

    return {
      toolSlug,
      data: retryBody as T,
      payment: {
        signature: settlement.signature,
        nonce: challenge.nonce,
        amountLamports: challenge.amountLamports,
        estimatedUsd: challenge.estimatedUsd,
        retailMonthlyUsd: challenge.retailMonthlyUsd,
        explorerUrl: settlement.explorerUrl,
      },
    };
  }

  private async postWithTimeout(
    url: string,
    body: string,
    headers: Record<string, string>
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await this.fetchImpl(url, {
        method: "POST",
        headers,
        body,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
