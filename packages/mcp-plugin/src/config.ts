import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey } from "@solana/web3.js";
import { z } from "zod";

const DEFAULT_GATEWAY_URL = "http://127.0.0.1:3000";
const DEFAULT_SOLANA_RPC_URL = "https://api.devnet.solana.com";
const DEFAULT_MAX_PER_CALL_LAMPORTS = 10_000_000; // 0.01 SOL

export const HarnessSchema = z.enum(["antigravity", "opencode", "cursor", "claude", "sandbox", "other"]);
export type HarnessType = z.infer<typeof HarnessSchema>;

const EnvConfigSchema = z.object({
  gatewayUrl: z.string().url(),
  solanaRpcUrl: z.string().url(),
  programId: z.string().optional(),
  vaultOwner: z.string().optional(),
  delegateKeypairPath: z.string().optional(),
  delegateKeypairJson: z.string().optional(),
  maxPerCallLamports: z.number().int().positive(),
  harness: HarnessSchema,
});

export type VenPayPluginConfig = z.infer<typeof EnvConfigSchema>;

function optionalTrimmed(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || (trimmed.startsWith("<") && trimmed.endsWith(">"))) {
    return undefined;
  }
  return trimmed;
}

function validateOptionalPubkey(raw: string | undefined, label: string): string | undefined {
  if (!raw) return undefined;
  try {
    return new PublicKey(raw).toBase58();
  } catch {
    throw new Error(`Invalid ${label} public key: "${raw}"`);
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`VENPAY_MAX_PER_CALL_LAMPORTS must be a positive integer, got "${raw}"`);
  }
  return parsed;
}

/**
 * Loads plugin runtime configuration from environment variables with strict validation.
 */
export function loadPluginConfig(env: NodeJS.ProcessEnv = process.env): VenPayPluginConfig {
  const rawHarness = optionalTrimmed(env.VENPAY_HARNESS) ?? "other";
  const harnessResult = HarnessSchema.safeParse(rawHarness);

  const gatewayUrl = (optionalTrimmed(env.VENPAY_GATEWAY_URL) ?? DEFAULT_GATEWAY_URL).replace(/\/+$/, "");
  const solanaRpcUrl = optionalTrimmed(env.VENPAY_SOLANA_RPC_URL) ?? DEFAULT_SOLANA_RPC_URL;
  const programId = validateOptionalPubkey(optionalTrimmed(env.VENPAY_PROGRAM_ID), "VENPAY_PROGRAM_ID");
  const vaultOwner = validateOptionalPubkey(optionalTrimmed(env.VENPAY_VAULT_OWNER), "VENPAY_VAULT_OWNER");

  return EnvConfigSchema.parse({
    gatewayUrl,
    solanaRpcUrl,
    programId,
    vaultOwner,
    delegateKeypairPath: optionalTrimmed(env.VENPAY_DELEGATE_KEYPAIR_PATH),
    delegateKeypairJson: optionalTrimmed(env.VENPAY_DELEGATE_KEYPAIR_JSON),
    maxPerCallLamports: parsePositiveInt(
      optionalTrimmed(env.VENPAY_MAX_PER_CALL_LAMPORTS),
      DEFAULT_MAX_PER_CALL_LAMPORTS
    ),
    harness: harnessResult.success ? harnessResult.data : "other",
  });
}

function parseKeypairMaterial(raw: string, sourceLabel: string): Keypair {
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed) || parsed.length !== 64 || !parsed.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      throw new Error(`${sourceLabel} must be a JSON array of 64 bytes`);
    }
    return Keypair.fromSecretKey(Uint8Array.from(parsed));
  }

  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.length === 64) {
    return Keypair.fromSecretKey(new Uint8Array(decoded));
  }

  throw new Error(`${sourceLabel} must be a 64-byte JSON array or base64-encoded secret key`);
}

/**
 * Loads the scoped AgentVault delegate keypair without exposing secret bytes in errors or logs.
 * Returns null if no delegate material is configured yet so read-only discovery tools still operate.
 */
export function loadDelegateKeypair(config: VenPayPluginConfig): Keypair | null {
  if (config.delegateKeypairJson) {
    return parseKeypairMaterial(config.delegateKeypairJson, "VENPAY_DELEGATE_KEYPAIR_JSON");
  }

  if (config.delegateKeypairPath) {
    const resolved = path.resolve(config.delegateKeypairPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Delegate keypair file not found at configured VENPAY_DELEGATE_KEYPAIR_PATH`);
    }
    const content = fs.readFileSync(resolved, "utf8");
    return parseKeypairMaterial(content, "VENPAY_DELEGATE_KEYPAIR_PATH");
  }

  return null;
}
