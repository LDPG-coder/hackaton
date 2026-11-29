import { Keypair, PublicKey } from "@solana/web3.js";
import { DEVNET_BURNER_STORAGE_KEY } from "@/lib/adapters/devnet-burner";

const BASE58_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type AnalyticsScope = "all" | "my_wallet" | "custom";
export type WalletSource = "Pollar" | "Wallet" | "Burner";

export interface DetectedWallet {
  address: string;
  source: WalletSource;
}

/** Validates whether a trimmed string is a canonical Solana base58 public key. */
export function isValidSolanaAddress(value: string): boolean {
  const trimmed = value.trim();
  if (!BASE58_PUBKEY_RE.test(trimmed)) return false;
  try {
    new PublicKey(trimmed);
    return true;
  } catch {
    return false;
  }
}

/** Normalizes a Next.js search param value into a trimmed single string. */
export function normalizeWalletQueryParam(raw?: string | string[] | null): string {
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0].trim();
  return "";
}

/** Builds the /api/analytics endpoint URL with an optional encoded wallet query filter. */
export function buildAnalyticsApiUrl(wallet?: string): string {
  const trimmed = wallet?.trim() ?? "";
  return trimmed ? `/api/analytics?wallet=${encodeURIComponent(trimmed)}` : "/api/analytics";
}

/** Filters invalid Solana addresses and deduplicates detected local wallets preserving priority order. */
export function dedupeDetectedWallets(
  wallets: readonly DetectedWallet[]
): DetectedWallet[] {
  const seen = new Set<string>();
  const result: DetectedWallet[] = [];

  for (const entry of wallets) {
    const address = entry.address.trim();
    if (!isValidSolanaAddress(address) || seen.has(address)) continue;
    seen.add(address);
    result.push({ address, source: entry.source });
  }

  return result;
}

/** Resolves which scope pill is active based on the active filter and detected local wallet(s). */
export function resolveAnalyticsScope(
  activeWallet: string,
  detectedWallets: string | readonly string[] | null
): AnalyticsScope {
  const trimmed = activeWallet.trim();
  if (!trimmed) return "all";
  if (typeof detectedWallets === "string") {
    return detectedWallets.trim() === trimmed ? "my_wallet" : "custom";
  }
  if (detectedWallets && detectedWallets.some((addr) => addr.trim() === trimmed)) {
    return "my_wallet";
  }
  return "custom";
}

/** Passively reads an existing browser Devnet burner public key without creating or persisting one. */
export function readStoredBurnerAddress(
  storage?: Pick<Storage, "getItem"> | null
): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DEVNET_BURNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 64 ||
      !parsed.every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 255)
    ) {
      return null;
    }
    return Keypair.fromSecretKey(Uint8Array.from(parsed)).publicKey.toBase58();
  } catch {
    return null;
  }
}
