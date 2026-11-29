import { Connection, PublicKey } from "@solana/web3.js";
import {
  DEFAULT_SOLANA_DEVNET_RPC,
  deriveVaultPda,
  logsInvokeProgram,
  parseVenPaySettleLog,
  type CuratedToolSlug,
  type PaymentMode,
} from "@venpay/shared";

export interface VerifyPaymentParams {
  signature: string;
  programId: string;
  toolSlug: CuratedToolSlug;
  nonce: string;
  expectedAmountLamports: number;
  vaultOwner: string;
  mode: PaymentMode;
  providerAddress?: string;
  treasuryAddress?: string;
}

export interface VerifyPaymentResult {
  valid: boolean;
  reason?: string;
  verifiedAmountLamports?: number;
  verifiedVaultPda?: string;
}

export interface SolanaTxVerifier {
  verify(params: VerifyPaymentParams): Promise<VerifyPaymentResult>;
}

const POLL_ATTEMPTS = 3;
const POLL_DELAY_MS = 1_200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SolanaTxLookupResult {
  meta: {
    err: unknown;
    preBalances: number[];
    postBalances: number[];
    logMessages?: string[] | null;
  } | null;
  transaction: {
    message: {
      getAccountKeys(): { staticAccountKeys: PublicKey[] };
    };
  };
}

export interface SolanaTransactionReader {
  getTransaction(
    signature: string,
    rawConfig?: { commitment?: "confirmed" | "finalized"; maxSupportedTransactionVersion?: number }
  ): Promise<SolanaTxLookupResult | null>;
}

export class SolanaDevnetTxVerifier implements SolanaTxVerifier {
  private readonly connection: SolanaTransactionReader;

  constructor(
    rpcUrl: string = DEFAULT_SOLANA_DEVNET_RPC,
    connection?: SolanaTransactionReader
  ) {
    this.connection = connection ?? new Connection(rpcUrl, "confirmed");
  }

  async verify(params: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    let tx = null;
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      try {
        tx = await this.connection.getTransaction(params.signature, {
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0,
        });
      } catch (err) {
        if (attempt === POLL_ATTEMPTS - 1) {
          return {
            valid: false,
            reason: `Solana RPC verification failed: ${err instanceof Error ? err.message : String(err)}`,
          };
        }
      }
      if (tx) break;
      if (attempt < POLL_ATTEMPTS - 1) {
        await sleep(POLL_DELAY_MS);
      }
    }

    if (!tx) {
      return {
        valid: false,
        reason: "Transaction not found or not yet confirmed on Solana Devnet.",
      };
    }

    if (tx.meta?.err) {
      return {
        valid: false,
        reason: `Solana transaction failed on-chain: ${JSON.stringify(tx.meta.err)}`,
      };
    }

    const logMessages = tx.meta?.logMessages ?? [];

    // Primary path: Anchor program settle_call (`VENPAY_SETTLE|...`)
    if (params.mode === "vault_settle") {
      if (!logsInvokeProgram(logMessages, params.programId)) {
        return {
          valid: false,
          reason: `Transaction did not successfully invoke Ven&Pay program ${params.programId}.`,
        };
      }

      const parsed = parseVenPaySettleLog(logMessages);
      if (!parsed) {
        return {
          valid: false,
          reason: "Missing VENPAY_SETTLE log emitted by settle_call instruction.",
        };
      }

      if (parsed.toolSlug !== params.toolSlug) {
        return {
          valid: false,
          reason: `Tool slug mismatch: expected ${params.toolSlug}, got ${parsed.toolSlug}.`,
        };
      }

      if (parsed.nonce !== params.nonce) {
        return {
          valid: false,
          reason: `Nonce mismatch: expected ${params.nonce}, got ${parsed.nonce}.`,
        };
      }

      if (parsed.amountLamports < params.expectedAmountLamports) {
        return {
          valid: false,
          reason: `Underpayment: expected ${params.expectedAmountLamports} lamports, settled ${parsed.amountLamports}.`,
        };
      }

      try {
        const [expectedVaultPda] = deriveVaultPda(
          new PublicKey(params.programId),
          new PublicKey(params.vaultOwner)
        );
        if (parsed.vault !== expectedVaultPda.toBase58()) {
          return {
            valid: false,
            reason: `Vault PDA mismatch: expected ${expectedVaultPda.toBase58()}, got ${parsed.vault}.`,
          };
        }
      } catch {
        return {
          valid: false,
          reason: "Invalid Solana public key in programId or vaultOwner.",
        };
      }

      return {
        valid: true,
        verifiedAmountLamports: parsed.amountLamports,
        verifiedVaultPda: parsed.vault,
      };
    }

    // Secondary path: Direct SOL payment on Devnet (Pollar / 1-Click Live Sandbox)
    // Accepts either Anchor settle_call OR a direct SOL transfer to provider/treasury with nonce memo.
    const anchorParsed = parseVenPaySettleLog(logMessages);
    if (
      anchorParsed &&
      logsInvokeProgram(logMessages, params.programId) &&
      anchorParsed.toolSlug === params.toolSlug &&
      anchorParsed.nonce === params.nonce &&
      anchorParsed.amountLamports >= params.expectedAmountLamports
    ) {
      let expectedVaultPda: PublicKey;
      try {
        [expectedVaultPda] = deriveVaultPda(
          new PublicKey(params.programId),
          new PublicKey(params.vaultOwner)
        );
      } catch {
        return {
          valid: false,
          reason: "Invalid Solana public key in programId or vaultOwner.",
        };
      }

      if (anchorParsed.vault !== expectedVaultPda.toBase58()) {
        return {
          valid: false,
          reason: `Vault PDA mismatch: expected ${expectedVaultPda.toBase58()}, got ${anchorParsed.vault}.`,
        };
      }

      return {
        valid: true,
        verifiedAmountLamports: anchorParsed.amountLamports,
        verifiedVaultPda: anchorParsed.vault,
      };
    }

    const expectedRecipient = params.providerAddress || params.treasuryAddress;
    if (!expectedRecipient) {
      return {
        valid: false,
        reason: "Direct payment recipient address is not configured on gateway.",
      };
    }

    const memoContainsNonce = logMessages.some((line) => line.includes(params.nonce));
    if (!memoContainsNonce) {
      return {
        valid: false,
        reason: `Direct Devnet transaction missing memo nonce "${params.nonce}".`,
      };
    }

    const accountKeys = tx.transaction.message.getAccountKeys().staticAccountKeys;
    const feePayer = accountKeys[0]?.toBase58();
    // Devnet Burner signs as transaction fee payer; Pollar Embedded settles through
    // an ephemeral funded sessionSigner while reporting the Pollar address as vaultOwner.
    if (params.mode === "sandbox_demo" && feePayer !== params.vaultOwner) {
      return {
        valid: false,
        reason: `Sandbox payer mismatch: expected fee payer ${params.vaultOwner}, got ${feePayer ?? "unknown"}.`,
      };
    }
    const recipientIndex = accountKeys.findIndex(
      (k) => k.toBase58() === expectedRecipient
    );
    if (recipientIndex < 0 || !tx.meta) {
      return {
        valid: false,
        reason: `Expected recipient ${expectedRecipient} was not included in transaction accounts.`,
      };
    }

    const pre = tx.meta.preBalances[recipientIndex] ?? 0;
    const post = tx.meta.postBalances[recipientIndex] ?? 0;
    const credited = post - pre;

    if (credited < params.expectedAmountLamports) {
      return {
        valid: false,
        reason: `Direct payment credited ${credited} lamports; expected at least ${params.expectedAmountLamports}.`,
      };
    }

    return {
      valid: true,
      verifiedAmountLamports: credited,
    };
  }
}
