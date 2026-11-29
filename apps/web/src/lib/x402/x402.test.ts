import assert from "node:assert/strict";
import test from "node:test";
import { Keypair, PublicKey } from "@solana/web3.js";
import { X402ChallengeSchema, deriveVaultPda } from "@venpay/shared";
import { createDefaultToolProviderRegistry } from "../providers/registry";
import { createInMemoryRepositories } from "../repositories";
import { X402GatewayPipeline } from "./pipeline";
import {
  SolanaDevnetTxVerifier,
  type SolanaTxVerifier,
  type SolanaTransactionReader,
  type VerifyPaymentParams,
} from "./solana-verifier";

const TEST_PROGRAM_ID = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";

function createTestHarness(options?: {
  verifierResult?: { valid: boolean; reason?: string };
  nonceTtlSeconds?: number;
}) {
  const repositories = createInMemoryRepositories();
  let upstreamInvocations = 0;

  const registry = createDefaultToolProviderRegistry({
    firecrawl: {
      apiKey: "fc_test_key",
      dnsLookup: async () => [{ address: "104.18.22.55", family: 4 }],
      fetchImpl: async () => {
        upstreamInvocations += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              markdown: "# Solana Devnet\nPaid via x402.",
              links: ["https://solana.com/x402"],
              metadata: { title: "Solana", description: "Fast chain" },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    },
  });

  const verifiedCalls: VerifyPaymentParams[] = [];
  const verifier: SolanaTxVerifier = {
    async verify(params) {
      verifiedCalls.push(params);
      if (options?.verifierResult) {
        return options.verifierResult;
      }
      return {
        valid: true,
        verifiedAmountLamports: params.expectedAmountLamports,
      };
    },
  };

  const pipeline = new X402GatewayPipeline(
    {
      programId: TEST_PROGRAM_ID,
      nonceTtlSeconds: options?.nonceTtlSeconds ?? 300,
    },
    registry,
    repositories,
    verifier
  );

  return {
    pipeline,
    repositories,
    verifiedCalls,
    getUpstreamInvocations: () => upstreamInvocations,
  };
}

test("x402 pipeline enforces 402 -> verified Devnet tx -> 200 OK -> replay 409 Conflict", async () => {
  const { pipeline, repositories, verifiedCalls, getUpstreamInvocations } = createTestHarness();
  const vaultOwner = Keypair.generate().publicKey.toBase58();
  const txSignature = "5xK9vM2nQ7pL8rT3wY6zA1bC4dE7fG2hJ9kM3nP6qR8sT1uV4wX";

  // 1. Unpaid call -> HTTP 402 Payment Required
  const firstRes = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
    harnessRaw: "antigravity",
  });
  assert.equal(firstRes.status, 402);
  assert.equal(firstRes.headers?.["X-PAYMENT-REQUIRED"], "solana-devnet");
  const challenge = X402ChallengeSchema.parse(firstRes.body);
  assert.equal(challenge.amountLamports, 2_000_000);
  assert.equal(challenge.programId, TEST_PROGRAM_ID);
  assert.equal(getUpstreamInvocations(), 0);

  // 2. Paid retry with X-PAYMENT -> HTTP 200 OK + receipt persisted
  const paymentHeader = JSON.stringify({
    signature: txSignature,
    nonce: challenge.nonce,
    vaultOwner,
    mode: "vault_settle",
  });

  const paidRes = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
    paymentHeaderRaw: paymentHeader,
    harnessRaw: "antigravity",
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.body.ok, true);
  assert.equal(verifiedCalls.length, 1);
  assert.equal(getUpstreamInvocations(), 1);

  const receipts = await repositories.receipts.listRecent(10);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0]?.txSignature, txSignature);
  assert.equal(receipts[0]?.harness, "antigravity");

  // 3. Replay attack with SAME nonce & signature -> 409 Conflict
  const replaySameNonce = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
    paymentHeaderRaw: paymentHeader,
    harnessRaw: "antigravity",
  });
  assert.equal(replaySameNonce.status, 409);
  assert.equal(replaySameNonce.body.error, "PAYMENT_REPLAY_DETECTED");
  assert.equal(getUpstreamInvocations(), 1);

  // 4. Replay attack with FRESH nonce but REUSED tx signature -> 409 Conflict
  const freshChallengeRes = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
    harnessRaw: "opencode",
  });
  assert.equal(freshChallengeRes.status, 402);
  const freshChallenge = X402ChallengeSchema.parse(freshChallengeRes.body);

  const replayReusedSig = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
    paymentHeaderRaw: JSON.stringify({
      signature: txSignature,
      nonce: freshChallenge.nonce,
      vaultOwner,
      mode: "vault_settle",
    }),
    harnessRaw: "opencode",
  });
  assert.equal(replayReusedSig.status, 409);
  assert.equal(replayReusedSig.body.error, "SIGNATURE_REPLAY_DETECTED");
  assert.equal(getUpstreamInvocations(), 1);
});

test("x402 pipeline blocks SSRF inputs before charging and rejects failed on-chain verification", async () => {
  const { pipeline, getUpstreamInvocations } = createTestHarness({
    verifierResult: { valid: false, reason: "Transaction failed on-chain" },
  });

  // SSRF URL rejected with 400 BEFORE 402 challenge
  const ssrfRes = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "http://127.0.0.1:8080/internal" },
  });
  assert.equal(ssrfRes.status, 400);
  assert.equal(ssrfRes.body.error, "SSRF_BLOCKED");

  // Valid URL issues 402, then invalid Solana tx is rejected with 403 without invoking upstream API
  const challengeRes = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
  });
  assert.equal(challengeRes.status, 402);
  const challenge = X402ChallengeSchema.parse(challengeRes.body);

  const failedPayRes = await pipeline.handle({
    slug: "firecrawl_scrape",
    body: { url: "https://solana.com" },
    paymentHeaderRaw: JSON.stringify({
      signature: "9zA8bC7dE6fG5hJ4kM3nP2qR1sT9uV8wX7yZ6aB5cD4eF3gH2jK",
      nonce: challenge.nonce,
      vaultOwner: Keypair.generate().publicKey.toBase58(),
      mode: "vault_settle",
    }),
  });
  assert.equal(failedPayRes.status, 403);
  assert.equal(failedPayRes.body.error, "PAYMENT_VERIFICATION_FAILED");
  assert.equal(getUpstreamInvocations(), 0);
});

function createStubTxReader(params: {
  staticAccountKeys: PublicKey[];
  preBalances: number[];
  postBalances: number[];
  logMessages: string[];
}): SolanaTransactionReader {
  return {
    async getTransaction() {
      return {
        meta: {
          err: null,
          preBalances: params.preBalances,
          postBalances: params.postBalances,
          logMessages: params.logMessages,
        },
        transaction: {
          message: {
            getAccountKeys: () => ({
              staticAccountKeys: params.staticAccountKeys,
            }),
          },
        },
      };
    },
  };
}

test("SolanaDevnetTxVerifier enforces feePayer===vaultOwner for sandbox_demo while allowing sessionSigner for direct_pay", async () => {
  const realBurner = Keypair.generate().publicKey;
  const spoofedOwner = Keypair.generate().publicKey;
  const pollarOwner = Keypair.generate().publicKey;
  const sessionSigner = Keypair.generate().publicKey;
  const recipient = Keypair.generate().publicKey;
  const nonce = "vp_nonce_payer_check";

  const burnerReader = createStubTxReader({
    staticAccountKeys: [realBurner, recipient],
    preBalances: [10_000_000, 0],
    postBalances: [7_995_000, 2_000_000],
    logMessages: [`Program log: venpay:x402:${nonce}`],
  });
  const burnerVerifier = new SolanaDevnetTxVerifier(undefined, burnerReader);

  const spoofedRes = await burnerVerifier.verify({
    signature: "5xK9vM2nQ7pL8rT3wY6zA1bC4dE7fG2hJ9kM3nP6qR8sT1uV4wX",
    programId: TEST_PROGRAM_ID,
    toolSlug: "firecrawl_scrape",
    nonce,
    expectedAmountLamports: 2_000_000,
    vaultOwner: spoofedOwner.toBase58(),
    mode: "sandbox_demo",
    providerAddress: recipient.toBase58(),
  });
  assert.equal(spoofedRes.valid, false);
  assert.match(spoofedRes.reason ?? "", /Sandbox payer mismatch/);

  const validBurnerRes = await burnerVerifier.verify({
    signature: "5xK9vM2nQ7pL8rT3wY6zA1bC4dE7fG2hJ9kM3nP6qR8sT1uV4wX",
    programId: TEST_PROGRAM_ID,
    toolSlug: "firecrawl_scrape",
    nonce,
    expectedAmountLamports: 2_000_000,
    vaultOwner: realBurner.toBase58(),
    mode: "sandbox_demo",
    providerAddress: recipient.toBase58(),
  });
  assert.equal(validBurnerRes.valid, true);
  assert.equal(validBurnerRes.verifiedAmountLamports, 2_000_000);

  const pollarReader = createStubTxReader({
    staticAccountKeys: [sessionSigner, recipient],
    preBalances: [10_000_000, 0],
    postBalances: [7_995_000, 2_000_000],
    logMessages: [`Program log: venpay:x402:${nonce}`],
  });
  const pollarVerifier = new SolanaDevnetTxVerifier(undefined, pollarReader);

  const directPayRes = await pollarVerifier.verify({
    signature: "5xK9vM2nQ7pL8rT3wY6zA1bC4dE7fG2hJ9kM3nP6qR8sT1uV4wX",
    programId: TEST_PROGRAM_ID,
    toolSlug: "firecrawl_scrape",
    nonce,
    expectedAmountLamports: 2_000_000,
    vaultOwner: pollarOwner.toBase58(),
    mode: "direct_pay",
    providerAddress: recipient.toBase58(),
  });
  assert.equal(directPayRes.valid, true);
  assert.equal(directPayRes.verifiedAmountLamports, 2_000_000);
});

test("SolanaDevnetTxVerifier secondary Anchor log fallback verifies vault PDA ownership", async () => {
  const realOwner = Keypair.generate().publicKey;
  const spoofedOwner = Keypair.generate().publicKey;
  const [realVaultPda] = deriveVaultPda(new PublicKey(TEST_PROGRAM_ID), realOwner);
  const nonce = "vp_anchor_fallback_1";

  const anchorReader = createStubTxReader({
    staticAccountKeys: [realOwner],
    preBalances: [10_000_000],
    postBalances: [8_000_000],
    logMessages: [
      `Program ${TEST_PROGRAM_ID} invoke [1]`,
      `Program log: VENPAY_SETTLE|tool=firecrawl_scrape|vault=${realVaultPda.toBase58()}|amount=2000000|fee=100000|nonce=${nonce}`,
      `Program ${TEST_PROGRAM_ID} success`,
    ],
  });
  const verifier = new SolanaDevnetTxVerifier(undefined, anchorReader);

  const mismatched = await verifier.verify({
    signature: "5xK9vM2nQ7pL8rT3wY6zA1bC4dE7fG2hJ9kM3nP6qR8sT1uV4wX",
    programId: TEST_PROGRAM_ID,
    toolSlug: "firecrawl_scrape",
    nonce,
    expectedAmountLamports: 2_000_000,
    vaultOwner: spoofedOwner.toBase58(),
    mode: "sandbox_demo",
  });
  assert.equal(mismatched.valid, false);
  assert.match(mismatched.reason ?? "", /Vault PDA mismatch/);
});
