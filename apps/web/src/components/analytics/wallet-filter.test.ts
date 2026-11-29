import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { DEVNET_BURNER_STORAGE_KEY } from "@/lib/adapters/devnet-burner";
import {
  buildAnalyticsApiUrl,
  dedupeDetectedWallets,
  isValidSolanaAddress,
  normalizeWalletQueryParam,
  readStoredBurnerAddress,
  resolveAnalyticsScope,
} from "./wallet-filter";

test("isValidSolanaAddress accepts valid Solana public keys and trims whitespace", () => {
  assert.equal(isValidSolanaAddress("HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9"), true);
  assert.equal(isValidSolanaAddress("  C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn  "), true);
});

test("isValidSolanaAddress rejects invalid base58 characters, short strings, and empty input", () => {
  assert.equal(isValidSolanaAddress(""), false);
  assert.equal(isValidSolanaAddress("   "), false);
  assert.equal(isValidSolanaAddress("short"), false);
  // Contains disallowed base58 characters: 0, O, I, l
  assert.equal(isValidSolanaAddress("0OIl1111111111111111111111111111111111111111"), false);
});

test("normalizeWalletQueryParam trims strings, picks first array item, and handles empty values", () => {
  assert.equal(normalizeWalletQueryParam(undefined), "");
  assert.equal(normalizeWalletQueryParam(null), "");
  assert.equal(normalizeWalletQueryParam("  abc  "), "abc");
  assert.equal(normalizeWalletQueryParam(["  first ", "second"]), "first");
  assert.equal(normalizeWalletQueryParam([]), "");
});

test("buildAnalyticsApiUrl encodes non-empty wallets and omits parameter when blank", () => {
  assert.equal(buildAnalyticsApiUrl(), "/api/analytics");
  assert.equal(buildAnalyticsApiUrl("   "), "/api/analytics");
  assert.equal(
    buildAnalyticsApiUrl("  HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9 "),
    "/api/analytics?wallet=HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9"
  );
});

test("resolveAnalyticsScope distinguishes all, my_wallet (single or multi), and custom filters", () => {
  const mine = "C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn";
  const burner = Keypair.generate().publicKey.toBase58();
  const other = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";
  assert.equal(resolveAnalyticsScope("", mine), "all");
  assert.equal(resolveAnalyticsScope(mine, mine), "my_wallet");
  assert.equal(resolveAnalyticsScope(burner, [mine, burner]), "my_wallet");
  assert.equal(resolveAnalyticsScope(other, [mine, burner]), "custom");
  assert.equal(resolveAnalyticsScope(other, null), "custom");
});

test("dedupeDetectedWallets trims valid addresses, drops invalid entries, and preserves first source", () => {
  const pollar = "C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn";
  const burner = Keypair.generate().publicKey.toBase58();

  const deduped = dedupeDetectedWallets([
    { address: `  ${pollar} `, source: "Pollar" },
    { address: pollar, source: "Wallet" },
    { address: "invalid-address", source: "Wallet" },
    { address: burner, source: "Burner" },
  ]);

  assert.deepEqual(deduped, [
    { address: pollar, source: "Pollar" },
    { address: burner, source: "Burner" },
  ]);
});

test("readStoredBurnerAddress reads existing keypair read-only and ignores invalid/empty storage", () => {
  const writes: string[] = [];
  const kp = Keypair.generate();

  const emptyStorage = {
    getItem: () => null,
    setItem: (k: string) => {
      writes.push(k);
    },
  };
  assert.equal(readStoredBurnerAddress(emptyStorage), null);
  assert.equal(writes.length, 0);

  assert.equal(readStoredBurnerAddress({ getItem: () => "{broken-json" }), null);
  assert.equal(readStoredBurnerAddress({ getItem: () => "[1,2,3]" }), null);
  assert.equal(
    readStoredBurnerAddress({
      getItem: (key) =>
        key === DEVNET_BURNER_STORAGE_KEY ? JSON.stringify(Array.from(kp.secretKey)) : null,
    }),
    kp.publicKey.toBase58()
  );
});
