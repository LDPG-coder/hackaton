import type { PublicKey, Transaction } from "@solana/web3.js";
import type { PaymentRailId } from "@venpay/shared";

export type {
  PaymentMode,
  PaymentMode as X402PaymentMode,
  PaymentRailAdapter,
  PaymentRailId,
  PaymentSettlementResult,
  X402Challenge,
  X402PaymentHeader,
} from "@venpay/shared";

export interface SolanaTxSigner {
  readonly publicKey: PublicKey;
  signTransaction(transaction: Transaction): Promise<Transaction>;
}

export interface ProtocolConfigAccount {
  address: string;
  admin: PublicKey;
  treasury: PublicKey;
  feeBps: number;
  totalCalls: number;
  totalVolumeLamports: number;
  bump: number;
}

export interface ToolRegistryAccount {
  address: string;
  slug: string;
  provider: PublicKey;
  priceLamports: number;
  schemaHashHex: string;
  verified: boolean;
  active: boolean;
  totalCalls: number;
  bump: number;
}

export interface AgentVaultAccount {
  address: string;
  owner: PublicKey;
  delegate: PublicKey;
  balanceLamports: number;
  maxPerCall: number;
  totalSpent: number;
  callCount: number;
  active: boolean;
  bump: number;
}

export interface VaultStatusSnapshot {
  programId: string;
  vaultOwner: string;
  vaultPda: string;
  initialized: boolean;
  ownerSolBalanceLamports: number;
  vault: AgentVaultAccount | null;
}

export type AdapterErrorCode =
  | "WALLET_NOT_CONNECTED"
  | "WALLET_MISSING_SOLANA"
  | "INVALID_ADDRESS"
  | "INVALID_AMOUNT"
  | "INVALID_ACCOUNT_DATA"
  | "VAULT_NOT_FOUND"
  | "VAULT_INACTIVE"
  | "TOOL_NOT_FOUND"
  | "CONFIG_NOT_FOUND"
  | "UNAUTHORIZED_SIGNER"
  | "EXCEEDS_MAX_PER_CALL"
  | "INSUFFICIENT_BALANCE"
  | "AIRDROP_RATE_LIMITED"
  | "POLLAR_FUNDING_REQUIRED"
  | "RPC_ERROR"
  | "TX_FAILED";

export class AdapterError extends Error {
  readonly code: AdapterErrorCode;
  readonly rail?: PaymentRailId;

  constructor(
    code: AdapterErrorCode,
    message: string,
    options?: { rail?: PaymentRailId; cause?: unknown }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AdapterError";
    this.code = code;
    this.rail = options?.rail;
  }
}

export class SandboxFundingError extends AdapterError {
  readonly address: string;
  readonly faucetUrl: string;

  constructor(
    code: Extract<AdapterErrorCode, "AIRDROP_RATE_LIMITED" | "INSUFFICIENT_BALANCE" | "RPC_ERROR">,
    message: string,
    address: string,
    faucetUrl = "https://faucet.solana.com",
    cause?: unknown
  ) {
    super(code, message, { rail: "devnet_burner", cause });
    this.name = "SandboxFundingError";
    this.address = address;
    this.faucetUrl = faucetUrl;
  }
}

export class PollarWalletFundingError extends AdapterError {
  readonly address: string;
  readonly custody: "internal" | "smart" | "external";
  readonly requiredLamports: number;
  readonly currentLamports: number;

  constructor(
    message: string,
    details: {
      address: string;
      custody: "internal" | "smart" | "external";
      requiredLamports: number;
      currentLamports: number;
      cause?: unknown;
    }
  ) {
    super("POLLAR_FUNDING_REQUIRED", message, {
      rail: "pollar_solana",
      cause: details.cause,
    });
    this.name = "PollarWalletFundingError";
    this.address = details.address;
    this.custody = details.custody;
    this.requiredLamports = details.requiredLamports;
    this.currentLamports = details.currentLamports;
  }
}
