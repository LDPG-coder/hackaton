import { z } from "zod";
import {
  DEFAULT_PROVIDER_TIMEOUT_MS,
  ProviderError,
  fetchWithTimeout,
  resolveTimeoutMs,
  type FetchLike,
  type McpToolProvider,
  type ToolExecutionContext,
  type ToolExecutionResult,
} from "./types";

const BASE58_PUBKEY_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const LAMPORTS_PER_SOL = 1_000_000_000;

export const SolanaAuditInputSchema = z.object({
  address: z
    .string()
    .trim()
    .regex(BASE58_PUBKEY_REGEX, "Invalid Solana Base58 address"),
  network: z.enum(["devnet", "mainnet-beta"]).default("devnet"),
  recentTxLimit: z.number().int().min(1).max(10).default(5),
});

export type SolanaAuditInput = z.infer<typeof SolanaAuditInputSchema>;

export interface SplTokenHolding {
  tokenAccount: string;
  mint: string;
  uiAmountString: string;
  decimals: number;
}

export interface RecentSolanaSignature {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown;
  confirmationStatus: string | null;
}

export interface SolanaAuditOutput {
  address: string;
  network: "devnet" | "mainnet-beta";
  balanceLamports: number;
  balanceSol: number;
  existsOnChain: boolean;
  executable: boolean;
  ownerProgram: string | null;
  dataLength: number;
  tokenAccounts: SplTokenHolding[];
  recentTransactions: RecentSolanaSignature[];
  explorerUrl: string;
}

export interface SolanaAuditProviderOptions {
  devnetRpcUrl?: string;
  mainnetRpcUrl?: string;
  fetchImpl?: FetchLike;
}

interface JsonRpcResponse<T> {
  result?: T;
  error?: { code?: number; message?: string };
}

export class SolanaAuditProvider implements McpToolProvider<SolanaAuditInput, SolanaAuditOutput> {
  readonly slug = "solana_audit" as const;
  readonly name = "Solana On-Chain Audit";
  readonly inputSchema = SolanaAuditInputSchema;

  private readonly devnetRpcUrl?: string;
  private readonly mainnetRpcUrl?: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: SolanaAuditProviderOptions = {}) {
    this.devnetRpcUrl = options.devnetRpcUrl;
    this.mainnetRpcUrl = options.mainnetRpcUrl;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private resolveRpcUrl(network: "devnet" | "mainnet-beta"): string {
    if (network === "mainnet-beta") {
      return (
        this.mainnetRpcUrl ||
        process.env.SOLANA_MAINNET_RPC_URL ||
        "https://api.mainnet-beta.solana.com"
      );
    }
    return (
      this.devnetRpcUrl ||
      process.env.SOLANA_RPC_URL ||
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
      "https://api.devnet.solana.com"
    );
  }

  private async rpcCall<T>(
    rpcUrl: string,
    method: string,
    params: unknown[],
    timeoutMs: number
  ): Promise<T> {
    const response = await fetchWithTimeout(
      this.fetchImpl,
      rpcUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: method,
          method,
          params,
        }),
      },
      timeoutMs,
      `Solana RPC (${method})`
    );

    if (!response.ok) {
      throw new ProviderError(
        "UPSTREAM_ERROR",
        `Solana RPC ${method} returned HTTP ${response.status}`,
        502
      );
    }

    const body = (await response.json()) as JsonRpcResponse<T>;
    if (body.error) {
      throw new ProviderError(
        "UPSTREAM_ERROR",
        `Solana RPC ${method} error: ${body.error.message ?? "unknown"}`,
        502
      );
    }
    return body.result as T;
  }

  async execute(
    rawInput: unknown,
    context: ToolExecutionContext = {}
  ): Promise<ToolExecutionResult<SolanaAuditOutput>> {
    const startMs = Date.now();
    const parsed = this.inputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid Solana audit input";
      throw new ProviderError("VALIDATION_ERROR", msg, 400);
    }

    const input = parsed.data;
    const rpcUrl = this.resolveRpcUrl(input.network);
    const timeoutMs = resolveTimeoutMs(context.timeoutMs, DEFAULT_PROVIDER_TIMEOUT_MS);

    const [balanceRes, accountRes, tokensRes, sigsRes] = await Promise.all([
      this.rpcCall<{ value: number }>(
        rpcUrl,
        "getBalance",
        [input.address, { commitment: "confirmed" }],
        timeoutMs
      ),
      this.rpcCall<{
        value: {
          executable?: boolean;
          owner?: string;
          space?: number;
          data?: unknown;
        } | null;
      }>(
        rpcUrl,
        "getAccountInfo",
        [input.address, { encoding: "jsonParsed", commitment: "confirmed" }],
        timeoutMs
      ),
      this.rpcCall<{
        value: Array<{
          pubkey: string;
          account?: {
            data?: {
              parsed?: {
                info?: {
                  mint?: string;
                  tokenAmount?: { uiAmountString?: string; decimals?: number };
                };
              };
            };
          };
        }>;
      }>(
        rpcUrl,
        "getTokenAccountsByOwner",
        [
          input.address,
          { programId: SPL_TOKEN_PROGRAM_ID },
          { encoding: "jsonParsed", commitment: "confirmed" },
        ],
        timeoutMs
      ),
      this.rpcCall<
        Array<{
          signature: string;
          slot: number;
          blockTime?: number | null;
          err?: unknown;
          confirmationStatus?: string | null;
        }>
      >(
        rpcUrl,
        "getSignaturesForAddress",
        [input.address, { limit: input.recentTxLimit, commitment: "confirmed" }],
        timeoutMs
      ),
    ]);

    const balanceLamports = balanceRes?.value ?? 0;
    const accountInfo = accountRes?.value ?? null;
    const tokenAccounts: SplTokenHolding[] = (tokensRes?.value ?? []).map((item) => {
      const info = item.account?.data?.parsed?.info;
      return {
        tokenAccount: item.pubkey,
        mint: info?.mint ?? "unknown",
        uiAmountString: info?.tokenAmount?.uiAmountString ?? "0",
        decimals: info?.tokenAmount?.decimals ?? 0,
      };
    });

    const recentTransactions: RecentSolanaSignature[] = (sigsRes ?? []).map((sig) => ({
      signature: sig.signature,
      slot: sig.slot,
      blockTime: sig.blockTime ?? null,
      err: sig.err ?? null,
      confirmationStatus: sig.confirmationStatus ?? null,
    }));

    const clusterSuffix = input.network === "devnet" ? "?cluster=devnet" : "";

    return {
      slug: this.slug,
      output: {
        address: input.address,
        network: input.network,
        balanceLamports,
        balanceSol: balanceLamports / LAMPORTS_PER_SOL,
        existsOnChain: accountInfo !== null,
        executable: Boolean(accountInfo?.executable),
        ownerProgram: accountInfo?.owner ?? null,
        dataLength: typeof accountInfo?.space === "number" ? accountInfo.space : 0,
        tokenAccounts,
        recentTransactions,
        explorerUrl: `https://explorer.solana.com/address/${input.address}${clusterSuffix}`,
      },
      cached: false,
      latencyMs: Date.now() - startMs,
    };
  }
}
