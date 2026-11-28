import type { z } from "zod";
import type {
  CallReceipt,
  CocoTopUpRecord,
  CocoTopUpRequest,
  CuratedToolSlug,
  NonceRecord,
  X402Challenge,
} from "./schemas.js";

// ============================================================================
// 1. Adapter / Strategy Pattern — Payment & Wallet Rails
// ============================================================================

export type PaymentRailId =
  | "solana_vault"
  | "pollar_solana"
  | "devnet_burner"
  | "coco_miniapp";

export interface PaymentSettlementResult {
  signature: string;
  payerAddress: string;
  amountLamports: number;
  explorerUrl: string;
  rail: PaymentRailId;
}

export interface PaymentRailAdapter {
  readonly railId: PaymentRailId;
  connect(): Promise<{ address: string }>;
  getBalanceLamports(address: string): Promise<number>;
  settlePayment(challenge: X402Challenge): Promise<PaymentSettlementResult>;
  getExplorerUrl(signature: string): string;
}

// ============================================================================
// 2. Factory + Strategy Pattern — Curated MCP Tool Providers
// ============================================================================

export interface ToolCacheStore {
  get<T = unknown>(key: string): Promise<T | null>;
  set<T = unknown>(key: string, value: T, ttlSeconds: number): Promise<void>;
}

export interface ToolExecutionContext {
  requestId?: string;
  harness?: string;
  vaultOwner?: string;
  cache?: ToolCacheStore;
}

export interface ToolExecutionResult<TOutput = unknown> {
  slug: CuratedToolSlug;
  output: TOutput;
  cached: boolean;
  latencyMs: number;
  inputSummary: string;
}

export interface McpToolProvider<TInput = unknown, TOutput = unknown> {
  readonly slug: CuratedToolSlug;
  readonly priceLamports: number;
  readonly retailMonthlyUsd: number;
  readonly inputSchema: z.ZodType<TInput>;
  execute(
    input: unknown,
    context?: ToolExecutionContext
  ): Promise<ToolExecutionResult<TOutput>>;
}

// ============================================================================
// 3. Repository Pattern — Persistence Interfaces (Supabase + In-Memory Tests)
// ============================================================================

export interface NonceRepository {
  create(record: Omit<NonceRecord, "usedAt" | "txSignature" | "createdAt">): Promise<NonceRecord>;
  findByNonce(nonce: string): Promise<NonceRecord | null>;
  findByTxSignature(txSignature: string): Promise<NonceRecord | null>;
  /**
   * Atomically consumes a nonce & binds it to a unique Solana tx signature.
   * Returns false if the nonce was already used, expired, or signature was replayed.
   */
  consume(nonce: string, txSignature: string, nowIso?: string): Promise<boolean>;
}

export interface CreateReceiptInput {
  walletAddress: string;
  harness: CallReceipt["harness"];
  paymentMode: string;
  toolSlug: CuratedToolSlug;
  amountLamports: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  txSignature: string;
  nonce: string;
  status: CallReceipt["status"];
  latencyMs: number;
  cached: boolean;
  inputSummary?: string | null;
  explorerUrl: string;
}

export interface ReceiptRepository {
  insert(input: CreateReceiptInput): Promise<CallReceipt>;
  listRecent(limit?: number, walletAddress?: string): Promise<CallReceipt[]>;
  findBySignature(txSignature: string): Promise<CallReceipt | null>;
}

export interface CreateTopUpInput extends CocoTopUpRequest {
  devnetCreditLamports: number;
  devnetCreditTx: string | null;
  status: CocoTopUpRecord["status"];
}

export interface TopUpRepository {
  insert(input: CreateTopUpInput): Promise<CocoTopUpRecord>;
  findByCocoTxHash(cocoTxHash: string): Promise<CocoTopUpRecord | null>;
  listRecent(limit?: number, solanaVaultOwner?: string): Promise<CocoTopUpRecord[]>;
}
