import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  COMBINED_RETAIL_MONTHLY_USD,
  CURATED_TOOLS,
  COMING_SOON_TOOLS,
  X402ChallengeSchema,
  X402PaymentHeaderSchema,
  CocoTopUpRequestSchema,
  buildSolanaExplorerTxUrl,
  deriveConfigPda,
  deriveToolPda,
  deriveVaultPda,
  getCuratedTool,
  logsInvokeProgram,
  parseVenPaySettleLog,
} from "./index.js";

describe("@venpay/shared catalog & schemas", () => {
  it("exposes all 3 curated verified tools with positive pricing and $90/mo combined retail", () => {
    assert.equal(CURATED_TOOLS.length, 3);
    assert.equal(COMBINED_RETAIL_MONTHLY_USD, 90);
    assert.equal(getCuratedTool("firecrawl_scrape")?.priceLamports, 2_000_000);
    assert.equal(getCuratedTool("elevenlabs_tts")?.priceLamports, 5_000_000);
    assert.equal(getCuratedTool("solana_audit")?.priceLamports, 1_000_000);
    assert.ok(COMING_SOON_TOOLS.every((t) => t.status === "coming_soon"));
  });

  it("validates x402 challenge & payment header schemas strictly", () => {
    const challenge = X402ChallengeSchema.parse({
      protocol: "x402-solana-venpay-v1",
      network: "solana-devnet",
      programId: "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9",
      toolSlug: "firecrawl_scrape",
      amountLamports: 2_000_000,
      estimatedUsd: 0.004,
      retailMonthlyUsd: 19,
      nonce: "vp_test_nonce_123",
      expiresAt: "2026-11-28T15:00:00.000Z",
    });
    assert.equal(challenge.toolSlug, "firecrawl_scrape");

    const payment = X402PaymentHeaderSchema.parse({
      signature: "5xK9vM2nQ7pL8rT3wY6zA1bC4dE7fG2hJ9kM3nP6qR8sT1uV4wX",
      nonce: "vp_test_nonce_123",
      vaultOwner: "6C5EbnvUmZMYZ9BGjDcBbmMEnvmqfaHHqvwD1KbiCv17",
      mode: "vault_settle",
    });
    assert.equal(payment.mode, "vault_settle");

    assert.throws(() =>
      X402ChallengeSchema.parse({
        ...challenge,
        nonce: "bad nonce with spaces!",
      })
    );
  });

  it("validates Coco Wallet top-up payload", () => {
    const topup = CocoTopUpRequestSchema.parse({
      cocoWalletAddress: "0x1234567890abcdef1234567890abcdef12345678",
      solanaVaultOwner: "6C5EbnvUmZMYZ9BGjDcBbmMEnvmqfaHHqvwD1KbiCv17",
      paymentMethod: "pago_movil_bs",
      amountUsd: 5,
      cocoTxHash: "0xabcdef1234567890",
      amountBs: 250,
    });
    assert.equal(topup.paymentMethod, "pago_movil_bs");
  });
});

describe("@venpay/shared Solana PDA & log parsing", () => {
  const programId = new PublicKey("HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9");

  it("derives deterministic config, tool, and vault PDAs", () => {
    const owner = Keypair.generate().publicKey;
    const [config1, bump1] = deriveConfigPda(programId);
    const [config2, bump2] = deriveConfigPda(programId.toBase58());
    assert.equal(config1.toBase58(), config2.toBase58());
    assert.equal(bump1, bump2);

    const [toolPda] = deriveToolPda(programId, "firecrawl_scrape");
    const [vaultPda] = deriveVaultPda(programId, owner);
    assert.notEqual(toolPda.toBase58(), vaultPda.toBase58());
    assert.equal(
      buildSolanaExplorerTxUrl("sig123"),
      "https://explorer.solana.com/tx/sig123?cluster=devnet"
    );
  });

  it("parses VENPAY_SETTLE logs emitted by Anchor settle_call", () => {
    const vaultKey = Keypair.generate().publicKey.toBase58();
    const logs = [
      `Program ${programId.toBase58()} invoke [1]`,
      "Program log: Instruction: SettleCall",
      `Program log: VENPAY_SETTLE|tool=elevenlabs_tts|vault=${vaultKey}|amount=5000000|fee=250000|nonce=vp_abc_99`,
      `Program ${programId.toBase58()} success`,
    ];

    assert.equal(logsInvokeProgram(logs, programId.toBase58()), true);
    const parsed = parseVenPaySettleLog(logs);
    assert.deepEqual(parsed, {
      toolSlug: "elevenlabs_tts",
      vault: vaultKey,
      amountLamports: 5_000_000,
      feeLamports: 250_000,
      nonce: "vp_abc_99",
    });
  });
});
