import assert from "node:assert/strict";
import test from "node:test";
import type { CallReceipt, CocoTopUpRecord } from "@venpay/shared";
import {
  maskWalletAddress,
  sanitizeReceiptForAnalytics,
  sanitizeTopUpForPublicApi,
} from "./analytics-privacy";

test("maskWalletAddress masks EVM and Solana addresses cleanly while preserving short strings", () => {
  assert.equal(maskWalletAddress("0xED42aAc6fB471C7591A02ceBd5C5deD77D4E4Ee1"), "0xED42...4Ee1");
  assert.equal(
    maskWalletAddress("  C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn  "),
    "C1nu...vRCn"
  );
  assert.equal(maskWalletAddress("  short_id  "), "short_id");
});

test("sanitizeReceiptForAnalytics redacts inputSummary globally and preserves it when wallet-scoped", () => {
  const sampleReceipt: CallReceipt = {
    id: "rec-1",
    createdAt: "2026-11-28T00:00:00.000Z",
    walletAddress: "C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn",
    harness: "sandbox",
    paymentMode: "direct_pay",
    toolSlug: "elevenlabs_tts",
    amountLamports: 5_000_000,
    estimatedUsd: 0.01,
    retailMonthlyUsd: 22,
    txSignature: "5xe2q7LHszjf2EGu8hS4kWWXK3rGt2nZcG2kUroQEegUowk1ibr2",
    nonce: "vp_test_1",
    status: "success",
    latencyMs: 320,
    cached: false,
    inputSummary: "Private prompt text or scraped internal URL",
    explorerUrl: "https://explorer.solana.com/tx/5xe2?cluster=devnet",
  };

  const globalSafe = sanitizeReceiptForAnalytics(sampleReceipt, { walletScoped: false });
  assert.equal(globalSafe.inputSummary, null);
  assert.equal(globalSafe.walletAddress, sampleReceipt.walletAddress);
  assert.equal(globalSafe.txSignature, sampleReceipt.txSignature);

  const walletScoped = sanitizeReceiptForAnalytics(sampleReceipt, { walletScoped: true });
  assert.equal(walletScoped.inputSummary, sampleReceipt.inputSummary);
});

test("sanitizeTopUpForPublicApi masks cocoWalletAddress and retains ledger audit fields", () => {
  const topUp: CocoTopUpRecord = {
    id: "top-1",
    createdAt: "2026-11-28T00:00:00.000Z",
    cocoWalletAddress: "0xED42aAc6fB471C7591A02ceBd5C5deD77D4E4Ee1",
    solanaVaultOwner: "C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn",
    paymentMethod: "polygon_usdc",
    amountUsd: 3,
    cocoTxHash: "0xabcdef123456",
    devnetCreditLamports: 30_000_000,
    devnetCreditTx: "5xe2q7LHszjf2EGu8hS4kWWXK3rGt2nZcG2kUroQEegUowk1ibr2",
    status: "credited",
    solanaExplorerUrl: "https://explorer.solana.com/tx/5xe2?cluster=devnet",
  };

  const sanitized = sanitizeTopUpForPublicApi(topUp);
  assert.equal(sanitized.cocoWalletAddress, "0xED42...4Ee1");
  assert.equal(sanitized.solanaVaultOwner, topUp.solanaVaultOwner);
  assert.equal(sanitized.cocoTxHash, topUp.cocoTxHash);
  assert.equal(sanitized.devnetCreditTx, topUp.devnetCreditTx);
  assert.equal(sanitized.amountUsd, 3);
  assert.equal(sanitized.status, "credited");
});
