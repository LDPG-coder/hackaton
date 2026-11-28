import { PublicKey } from "@solana/web3.js";

export const VENPAY_CONFIG_SEED = "config";
export const VENPAY_TOOL_SEED = "tool";
export const VENPAY_VAULT_SEED = "vault";

export const DEFAULT_SOLANA_DEVNET_RPC = "https://api.devnet.solana.com";

export type SolanaCluster = "devnet" | "mainnet-beta" | "testnet";

function toPublicKey(value: PublicKey | string): PublicKey {
  return value instanceof PublicKey ? value : new PublicKey(value);
}

/**
 * Derives the global ProtocolConfig PDA (`seeds = [b"config"]`).
 */
export function deriveConfigPda(
  programId: PublicKey | string
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(VENPAY_CONFIG_SEED, "utf8")],
    toPublicKey(programId)
  );
}

/**
 * Derives a verified ToolRegistry PDA (`seeds = [b"tool", slug.as_bytes()]`).
 */
export function deriveToolPda(
  programId: PublicKey | string,
  slug: string
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(VENPAY_TOOL_SEED, "utf8"), Buffer.from(slug, "utf8")],
    toPublicKey(programId)
  );
}

/**
 * Derives a user's AgentVault PDA (`seeds = [b"vault", owner.key().as_ref()]`).
 */
export function deriveVaultPda(
  programId: PublicKey | string,
  owner: PublicKey | string
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(VENPAY_VAULT_SEED, "utf8"), toPublicKey(owner).toBuffer()],
    toPublicKey(programId)
  );
}

export function buildSolanaExplorerTxUrl(
  signature: string,
  cluster: SolanaCluster = "devnet"
): string {
  const suffix = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/tx/${signature}${suffix}`;
}

export function buildSolanaExplorerAddressUrl(
  address: string,
  cluster: SolanaCluster = "devnet"
): string {
  const suffix = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/address/${address}${suffix}`;
}

export interface ParsedVenPaySettleLog {
  toolSlug: string;
  vault: string;
  amountLamports: number;
  feeLamports: number;
  nonce: string;
}

const SETTLE_LOG_REGEX =
  /VENPAY_SETTLE\|tool=([a-z0-9_-]+)\|vault=([1-9A-HJ-NP-Za-km-z]{32,44})\|amount=(\d+)\|fee=(\d+)\|nonce=([A-Za-z0-9_-]+)/;

/**
 * Parses the deterministic `msg!("VENPAY_SETTLE|...")` log line emitted by
 * `programs/venpay/src/lib.rs` (`settle_call`) for fast x402 tx verification.
 */
export function parseVenPaySettleLog(
  logMessages: readonly string[] | null | undefined
): ParsedVenPaySettleLog | null {
  if (!logMessages || logMessages.length === 0) return null;

  for (const line of logMessages) {
    const match = SETTLE_LOG_REGEX.exec(line);
    if (!match) continue;
    const [, toolSlug, vault, amountStr, feeStr, nonce] = match;
    if (!toolSlug || !vault || !amountStr || !feeStr || !nonce) continue;
    const amountLamports = Number(amountStr);
    const feeLamports = Number(feeStr);
    if (!Number.isSafeInteger(amountLamports) || !Number.isSafeInteger(feeLamports)) {
      continue;
    }
    return {
      toolSlug,
      vault,
      amountLamports,
      feeLamports,
      nonce,
    };
  }

  return null;
}

/**
 * Checks whether a Solana transaction invoked a specific program ID in its log trace.
 */
export function logsInvokeProgram(
  logMessages: readonly string[] | null | undefined,
  programId: string
): boolean {
  if (!logMessages || logMessages.length === 0) return false;
  const invokePrefix = `Program ${programId} invoke`;
  const successLine = `Program ${programId} success`;
  return (
    logMessages.some((l) => l.includes(invokePrefix)) &&
    logMessages.some((l) => l.includes(successLine))
  );
}
