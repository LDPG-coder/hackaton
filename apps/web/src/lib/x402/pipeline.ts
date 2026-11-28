import crypto from "node:crypto";
import {
  SOLANA_NETWORK_DEVNET,
  X402_PROTOCOL_VERSION,
  X402PaymentHeaderSchema,
  HarnessSchema,
  buildSolanaExplorerTxUrl,
  getCuratedTool,
  type CallReceipt,
  type CuratedToolSlug,
  type HarnessName,
  type X402Challenge,
  type X402PaymentHeader,
} from "@venpay/shared";
import { ProviderError } from "../providers/types";
import type { ToolProviderRegistry } from "../providers/registry";
import type { VenPayRepositories } from "../repositories";
import type { SolanaTxVerifier } from "./solana-verifier";

export interface X402GatewayConfig {
  programId: string;
  providerAddress?: string;
  treasuryAddress?: string;
  nonceTtlSeconds?: number;
}

export interface X402PipelineRequest {
  slug: string;
  body: unknown;
  paymentHeaderRaw?: string | null;
  harnessRaw?: string | null;
}

export interface X402PipelineResponse {
  status: number;
  headers?: Record<string, string>;
  body: Record<string, unknown>;
}

interface X402Context {
  request: X402PipelineRequest;
  toolSlug?: CuratedToolSlug;
  harness: HarnessName;
  parsedPayment?: X402PaymentHeader;
  verifiedAmountLamports?: number;
  providerResult?: {
    output: unknown;
    cached: boolean;
    latencyMs: number;
    inputSummary: string;
  };
  receipt?: CallReceipt;
  response?: X402PipelineResponse;
}

type PipelineHandler = (ctx: X402Context) => Promise<void>;

const DEFAULT_NONCE_TTL_SECONDS = 300; // 5 minutes

function normalizeHarness(raw?: string | null): HarnessName {
  const parsed = HarnessSchema.safeParse(raw?.trim().toLowerCase());
  return parsed.success ? parsed.data : "other";
}

function generateNonce(): string {
  return `vp_${crypto.randomBytes(12).toString("hex")}`;
}

function summarizeInput(slug: CuratedToolSlug, body: unknown): string {
  const obj = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (slug === "firecrawl_scrape" && typeof obj.url === "string") {
    return obj.url.slice(0, 140);
  }
  if (slug === "elevenlabs_tts" && typeof obj.text === "string") {
    return obj.text.slice(0, 100);
  }
  if (slug === "solana_audit" && typeof obj.address === "string") {
    return `${obj.address.slice(0, 44)} (${typeof obj.network === "string" ? obj.network : "devnet"})`;
  }
  return slug;
}

/**
 * Chain-of-Responsibility pipeline implementing the Ven&Pay x402 MCP Gateway:
 * ValidateInput -> LookupVerifiedTool -> RequireX402Challenge -> VerifySolanaTxAndNonce -> ExecuteProvider -> PersistReceipt
 */
export class X402GatewayPipeline {
  private readonly handlers: readonly PipelineHandler[];

  constructor(
    private readonly config: X402GatewayConfig,
    private readonly registry: ToolProviderRegistry,
    private readonly repositories: VenPayRepositories,
    private readonly verifier: SolanaTxVerifier
  ) {
    this.handlers = [
      this.lookupVerifiedTool.bind(this),
      this.validateInput.bind(this),
      this.requireX402Challenge.bind(this),
      this.verifySolanaTxAndNonce.bind(this),
      this.executeProvider.bind(this),
      this.persistReceipt.bind(this),
    ];
  }

  async handle(request: X402PipelineRequest): Promise<X402PipelineResponse> {
    const ctx: X402Context = {
      request,
      harness: normalizeHarness(request.harnessRaw),
    };

    for (const handler of this.handlers) {
      await handler(ctx);
      if (ctx.response) {
        return ctx.response;
      }
    }

    return {
      status: 500,
      body: {
        error: "INTERNAL_ERROR",
        message: "x402 gateway pipeline ended without producing a response.",
      },
    };
  }

  /** Step 1: Verify the requested tool is in the curated verified catalog & registry. */
  private async lookupVerifiedTool(ctx: X402Context): Promise<void> {
    const spec = getCuratedTool(ctx.request.slug);
    if (!spec || !this.registry.has(ctx.request.slug)) {
      ctx.response = {
        status: 404,
        body: {
          error: "UNKNOWN_TOOL",
          message: `Tool "${ctx.request.slug}" is not in the verified Ven&Pay MCP catalog.`,
        },
      };
      return;
    }

    if (!spec.active || !spec.verified) {
      ctx.response = {
        status: 503,
        body: {
          error: "TOOL_UNAVAILABLE",
          message: `Tool "${spec.slug}" is temporarily disabled.`,
        },
      };
      return;
    }

    ctx.toolSlug = spec.slug;
  }

  /** Step 2: Validate tool payload BEFORE issuing a 402 charge so users never pay for malformed/SSRF inputs. */
  private async validateInput(ctx: X402Context): Promise<void> {
    // Run explicit SSRF preflight before generic schema validation so SSRF attempts get a crisp SSRF_BLOCKED error.
    if (ctx.toolSlug === "firecrawl_scrape") {
      const urlVal = (ctx.request.body as { url?: unknown })?.url;
      if (typeof urlVal === "string" && urlVal.trim().length > 0) {
        try {
          const { validatePublicHttpUrlSync } = await import("../providers/ssrf");
          validatePublicHttpUrlSync(urlVal);
        } catch (err) {
          const status = err instanceof ProviderError ? err.statusCode : 400;
          const code = err instanceof ProviderError ? err.code : "SSRF_BLOCKED";
          ctx.response = {
            status,
            body: {
              error: code,
              message: err instanceof Error ? err.message : "URL blocked by SSRF guard.",
            },
          };
          return;
        }
      }
    }

    const provider = this.registry.get(ctx.toolSlug!);
    const parsed = provider.inputSchema.safeParse(ctx.request.body);
    if (!parsed.success) {
      ctx.response = {
        status: 400,
        body: {
          error: "VALIDATION_ERROR",
          message: "Invalid input payload for MCP tool.",
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
      };
      return;
    }
  }

  /** Step 3: If X-PAYMENT header is absent, persist a single-use nonce and respond HTTP 402. */
  private async requireX402Challenge(ctx: X402Context): Promise<void> {
    const rawHeader = ctx.request.paymentHeaderRaw?.trim();
    if (rawHeader) return;

    const spec = getCuratedTool(ctx.toolSlug!)!;
    const ttlSeconds = this.config.nonceTtlSeconds ?? DEFAULT_NONCE_TTL_SECONDS;
    const nonce = generateNonce();
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

    await this.repositories.nonces.create({
      nonce,
      toolSlug: spec.slug,
      amountLamports: spec.priceLamports,
      payerHint: null,
      expiresAt,
    });

    const challenge: X402Challenge = {
      protocol: X402_PROTOCOL_VERSION,
      network: SOLANA_NETWORK_DEVNET,
      programId: this.config.programId,
      toolSlug: spec.slug,
      amountLamports: spec.priceLamports,
      estimatedUsd: spec.estimatedUsd,
      retailMonthlyUsd: spec.retailMonthlyUsd,
      nonce,
      expiresAt,
      ...(this.config.providerAddress ? { providerAddress: this.config.providerAddress } : {}),
      ...(this.config.treasuryAddress ? { treasuryAddress: this.config.treasuryAddress } : {}),
    };

    ctx.response = {
      status: 402,
      headers: {
        "X-PAYMENT-REQUIRED": SOLANA_NETWORK_DEVNET,
        "Cache-Control": "no-store",
      },
      body: challenge as unknown as Record<string, unknown>,
    };
  }

  /** Step 4: Verify X-PAYMENT header, anti-replay nonce/signature uniqueness, and Solana Devnet settlement tx. */
  private async verifySolanaTxAndNonce(ctx: X402Context): Promise<void> {
    const rawHeader = ctx.request.paymentHeaderRaw!.trim();
    let decodedJson: unknown;
    try {
      decodedJson = JSON.parse(rawHeader);
    } catch {
      ctx.response = {
        status: 400,
        body: {
          error: "INVALID_PAYMENT_HEADER",
          message: "X-PAYMENT header must be a valid JSON object.",
        },
      };
      return;
    }

    const parsedHeader = X402PaymentHeaderSchema.safeParse(decodedJson);
    if (!parsedHeader.success) {
      ctx.response = {
        status: 400,
        body: {
          error: "INVALID_PAYMENT_HEADER",
          message: "X-PAYMENT header failed schema validation.",
          issues: parsedHeader.error.issues,
        },
      };
      return;
    }

    const payment = parsedHeader.data;
    if (payment.harness) {
      ctx.harness = payment.harness;
    }
    ctx.parsedPayment = payment;

    // 4a. Check nonce existence, expiration, and replay status
    const nonceRecord = await this.repositories.nonces.findByNonce(payment.nonce);
    if (!nonceRecord) {
      ctx.response = {
        status: 400,
        body: {
          error: "UNKNOWN_NONCE",
          message: `x402 nonce "${payment.nonce}" was not issued by this gateway.`,
        },
      };
      return;
    }

    if (nonceRecord.usedAt !== null) {
      ctx.response = {
        status: 409,
        body: {
          error: "PAYMENT_REPLAY_DETECTED",
          message: `x402 nonce "${payment.nonce}" has already been redeemed.`,
        },
      };
      return;
    }

    if (Date.parse(nonceRecord.expiresAt) <= Date.now()) {
      ctx.response = {
        status: 410,
        body: {
          error: "NONCE_EXPIRED",
          message: `x402 nonce "${payment.nonce}" expired at ${nonceRecord.expiresAt}. Request a new 402 challenge.`,
        },
      };
      return;
    }

    if (nonceRecord.toolSlug !== ctx.toolSlug) {
      ctx.response = {
        status: 403,
        body: {
          error: "TOOL_MISMATCH",
          message: `Nonce was issued for "${nonceRecord.toolSlug}", not "${ctx.toolSlug}".`,
        },
      };
      return;
    }

    // 4b. Check tx_signature has never been redeemed previously (replay protection across nonces)
    const usedSignature = await this.repositories.nonces.findByTxSignature(payment.signature);
    const existingReceipt = await this.repositories.receipts.findBySignature(payment.signature);
    if (usedSignature || existingReceipt) {
      ctx.response = {
        status: 409,
        body: {
          error: "SIGNATURE_REPLAY_DETECTED",
          message: `Solana transaction "${payment.signature}" has already been redeemed for a previous MCP call.`,
        },
      };
      return;
    }

    // 4c. Verify confirmed Solana Devnet transaction on-chain
    const verification = await this.verifier.verify({
      signature: payment.signature,
      programId: this.config.programId,
      toolSlug: ctx.toolSlug!,
      nonce: payment.nonce,
      expectedAmountLamports: nonceRecord.amountLamports,
      vaultOwner: payment.vaultOwner,
      mode: payment.mode,
      providerAddress: this.config.providerAddress,
      treasuryAddress: this.config.treasuryAddress,
    });

    if (!verification.valid) {
      ctx.response = {
        status: 403,
        body: {
          error: "PAYMENT_VERIFICATION_FAILED",
          message: verification.reason ?? "Solana Devnet transaction verification failed.",
        },
      };
      return;
    }

    // 4d. Atomically mark nonce + tx_signature consumed before invoking paid upstream provider
    const consumed = await this.repositories.nonces.consume(payment.nonce, payment.signature);
    if (!consumed) {
      ctx.response = {
        status: 409,
        body: {
          error: "PAYMENT_REPLAY_DETECTED",
          message: "Concurrent replay detected: nonce or transaction signature was already consumed.",
        },
      };
      return;
    }

    ctx.verifiedAmountLamports = verification.verifiedAmountLamports ?? nonceRecord.amountLamports;
  }

  /** Step 5: Execute the real curated MCP provider (Firecrawl / ElevenLabs / Solana Audit). */
  private async executeProvider(ctx: X402Context): Promise<void> {
    const startMs = Date.now();
    try {
      const result = await this.registry.execute(ctx.toolSlug!, ctx.request.body, {
        harness: ctx.harness,
        vaultOwner: ctx.parsedPayment?.vaultOwner,
        cache: this.repositories.cache,
      });

      ctx.providerResult = {
        output: result.output,
        cached: result.cached,
        latencyMs: result.latencyMs,
        inputSummary: summarizeInput(ctx.toolSlug!, ctx.request.body),
      };
    } catch (err) {
      const latencyMs = Date.now() - startMs;
      const spec = getCuratedTool(ctx.toolSlug!)!;
      const payment = ctx.parsedPayment!;

      // Record failed upstream execution receipt so audit trail remains complete
      try {
        await this.repositories.receipts.insert({
          walletAddress: payment.vaultOwner,
          harness: ctx.harness,
          paymentMode: payment.mode,
          toolSlug: spec.slug,
          amountLamports: ctx.verifiedAmountLamports ?? spec.priceLamports,
          estimatedUsd: spec.estimatedUsd,
          retailMonthlyUsd: spec.retailMonthlyUsd,
          txSignature: payment.signature,
          nonce: payment.nonce,
          status: "provider_error",
          latencyMs,
          cached: false,
          inputSummary: null,
          explorerUrl: buildSolanaExplorerTxUrl(payment.signature, "devnet"),
        });
      } catch {
        // Best-effort failure logging
      }

      const status = err instanceof ProviderError ? err.statusCode : 502;
      const code = err instanceof ProviderError ? err.code : "UPSTREAM_ERROR";
      ctx.response = {
        status,
        body: {
          error: code,
          message: err instanceof Error ? err.message : "Upstream MCP tool execution failed.",
          txSignature: payment.signature,
          explorerUrl: buildSolanaExplorerTxUrl(payment.signature, "devnet"),
        },
      };
    }
  }

  /** Step 6: Persist verifiable receipt in Supabase and return HTTP 200 OK. */
  private async persistReceipt(ctx: X402Context): Promise<void> {
    const spec = getCuratedTool(ctx.toolSlug!)!;
    const payment = ctx.parsedPayment!;
    const providerResult = ctx.providerResult!;
    const explorerUrl = buildSolanaExplorerTxUrl(payment.signature, "devnet");

    const receipt = await this.repositories.receipts.insert({
      walletAddress: payment.vaultOwner,
      harness: ctx.harness,
      paymentMode: payment.mode,
      toolSlug: spec.slug,
      amountLamports: ctx.verifiedAmountLamports ?? spec.priceLamports,
      estimatedUsd: spec.estimatedUsd,
      retailMonthlyUsd: spec.retailMonthlyUsd,
      txSignature: payment.signature,
      nonce: payment.nonce,
      status: "success",
      latencyMs: providerResult.latencyMs,
      cached: providerResult.cached,
      inputSummary: providerResult.inputSummary,
      explorerUrl,
    });

    ctx.receipt = receipt;
    ctx.response = {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-VENPAY-TX": payment.signature,
      },
      body: {
        ok: true,
        tool: spec.slug,
        cached: providerResult.cached,
        latencyMs: providerResult.latencyMs,
        output: providerResult.output,
        payment: {
          signature: payment.signature,
          nonce: payment.nonce,
          mode: payment.mode,
          amountLamports: receipt.amountLamports,
          estimatedUsd: receipt.estimatedUsd,
          retailMonthlyUsd: receipt.retailMonthlyUsd,
          savedVsMonthlyUsd: Math.max(0, receipt.retailMonthlyUsd - receipt.estimatedUsd),
          explorerUrl,
        },
        receipt,
      },
    };
  }
}
