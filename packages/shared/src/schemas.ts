import { z } from "zod";

export const X402_PROTOCOL_VERSION = "x402-solana-venpay-v1" as const;
export const SOLANA_NETWORK_DEVNET = "solana-devnet" as const;

export const CuratedToolSlugSchema = z.enum([
  "firecrawl_scrape",
  "elevenlabs_tts",
  "solana_audit",
]);
export type CuratedToolSlug = z.infer<typeof CuratedToolSlugSchema>;

export const HarnessSchema = z.enum([
  "antigravity",
  "opencode",
  "cursor",
  "claude",
  "sandbox",
  "other",
]);
export type HarnessName = z.infer<typeof HarnessSchema>;

export const PaymentModeSchema = z.enum(["vault_settle", "direct_pay", "sandbox_demo"]);
export type PaymentMode = z.infer<typeof PaymentModeSchema>;

export const CocoPaymentMethodSchema = z.enum(["polygon_usdc", "pago_movil_bs"]);
export type CocoPaymentMethod = z.infer<typeof CocoPaymentMethodSchema>;

export const ToolSpecSchema = z.object({
  slug: CuratedToolSlugSchema,
  mcpToolName: z.string().min(1),
  name: z.string().min(1),
  provider: z.string().min(1),
  category: z.string().min(1),
  description: z.string().min(1),
  priceLamports: z.number().int().positive(),
  priceSol: z.number().positive(),
  estimatedUsd: z.number().nonnegative(),
  retailMonthlyUsd: z.number().nonnegative(),
  verified: z.literal(true),
  active: z.boolean(),
  samplePrompt: z.string().min(1),
  capabilities: z.array(z.string().min(1)),
  totalCallsOnChain: z.number().int().nonnegative().optional(),
});
export type ToolSpec = z.infer<typeof ToolSpecSchema>;

export const ComingSoonToolSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  provider: z.string().min(1),
  category: z.string().min(1),
  retailMonthlyUsd: z.number().nonnegative(),
  status: z.literal("coming_soon"),
  reason: z.string().min(1),
});
export type ComingSoonTool = z.infer<typeof ComingSoonToolSchema>;

export const X402ChallengeSchema = z.object({
  protocol: z.literal(X402_PROTOCOL_VERSION),
  network: z.literal(SOLANA_NETWORK_DEVNET),
  programId: z.string().min(32).max(64),
  toolSlug: CuratedToolSlugSchema,
  amountLamports: z.number().int().positive(),
  estimatedUsd: z.number().nonnegative(),
  retailMonthlyUsd: z.number().nonnegative(),
  nonce: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Nonce must be ASCII alphanumeric, '_' or '-'"),
  expiresAt: z.string().datetime(),
  providerAddress: z.string().min(32).max(64).optional(),
  treasuryAddress: z.string().min(32).max(64).optional(),
});
export type X402Challenge = z.infer<typeof X402ChallengeSchema>;

export const X402PaymentHeaderSchema = z.object({
  signature: z.string().min(32).max(128),
  nonce: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  vaultOwner: z.string().min(32).max(64),
  mode: PaymentModeSchema.default("vault_settle"),
  harness: HarnessSchema.optional(),
});
export type X402PaymentHeader = z.infer<typeof X402PaymentHeaderSchema>;

export const CallReceiptSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string(),
  walletAddress: z.string().min(1),
  harness: HarnessSchema,
  paymentMode: z.string().default("vault_settle"),
  toolSlug: CuratedToolSlugSchema,
  amountLamports: z.number().int().nonnegative(),
  estimatedUsd: z.number().nonnegative(),
  retailMonthlyUsd: z.number().nonnegative(),
  txSignature: z.string().min(1),
  nonce: z.string().min(1),
  status: z.enum(["success", "provider_error"]),
  latencyMs: z.number().int().nonnegative(),
  cached: z.boolean(),
  inputSummary: z.string().nullable().optional(),
  explorerUrl: z.string().url(),
});
export type CallReceipt = z.infer<typeof CallReceiptSchema>;

export const CocoTopUpRequestSchema = z.object({
  cocoWalletAddress: z.string().min(4).max(128),
  solanaVaultOwner: z.string().min(32).max(64),
  paymentMethod: CocoPaymentMethodSchema,
  amountUsd: z.number().positive().max(10_000),
  cocoTxHash: z.string().min(6).max(160),
  amountBs: z.number().positive().optional(),
  exchangeRate: z.number().positive().optional(),
  reference: z.string().max(128).optional(),
});
export type CocoTopUpRequest = z.infer<typeof CocoTopUpRequestSchema>;

export const CocoTopUpRecordSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string(),
  cocoWalletAddress: z.string().min(1),
  solanaVaultOwner: z.string().min(1),
  paymentMethod: CocoPaymentMethodSchema,
  amountUsd: z.number().nonnegative(),
  cocoTxHash: z.string().min(1),
  devnetCreditLamports: z.number().int().nonnegative().default(0),
  devnetCreditTx: z.string().nullable(),
  status: z.enum(["pending", "credited", "failed"]),
  solanaExplorerUrl: z.string().url().nullable().optional(),
});
export type CocoTopUpRecord = z.infer<typeof CocoTopUpRecordSchema>;

export const NonceRecordSchema = z.object({
  nonce: z.string().min(1).max(64),
  toolSlug: CuratedToolSlugSchema,
  amountLamports: z.number().int().positive(),
  payerHint: z.string().nullable().optional(),
  expiresAt: z.string(),
  usedAt: z.string().nullable(),
  txSignature: z.string().nullable(),
  createdAt: z.string().optional(),
});
export type NonceRecord = z.infer<typeof NonceRecordSchema>;
