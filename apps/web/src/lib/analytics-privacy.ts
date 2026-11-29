import type { CallReceipt, CocoTopUpRecord } from "@venpay/shared";

/** Masks EVM (0x...) or Solana wallet addresses for public API exposure. */
export function maskWalletAddress(address: string): string {
  const trimmed = address.trim();
  if (trimmed.length <= 12) return trimmed;
  if (trimmed.startsWith("0x")) {
    return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
  }
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

/** Strips per-call prompt/URL input summaries on unfiltered global analytics responses. */
export function sanitizeReceiptForAnalytics(
  receipt: CallReceipt,
  options: { walletScoped: boolean }
): CallReceipt {
  if (options.walletScoped) return receipt;
  return {
    ...receipt,
    inputSummary: null,
  };
}

/** Masks the external Coco Polygon/account identifier before returning top-ups over public APIs. */
export function sanitizeTopUpForPublicApi(topUp: CocoTopUpRecord): CocoTopUpRecord {
  return {
    ...topUp,
    cocoWalletAddress: maskWalletAddress(topUp.cocoWalletAddress),
  };
}
