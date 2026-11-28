import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  type Connection,
} from "@solana/web3.js";
import {
  deriveConfigPda as sharedDeriveConfigPda,
  deriveToolPda as sharedDeriveToolPda,
  deriveVaultPda as sharedDeriveVaultPda,
  type X402Challenge,
} from "@venpay/shared";
import {
  ANCHOR_ACCOUNT_DISCRIMINATORS,
  ANCHOR_IX_DISCRIMINATORS,
  AdapterError,
  DEFAULT_VENPAY_PROGRAM_ID,
  DevnetBurnerAdapter,
  MEMO_PROGRAM_ID,
  PollarWalletAdapter,
  PollarWalletFundingError,
  SandboxFundingError,
  base64ToBytes,
  buildCreateVaultInstruction,
  buildDepositVaultInstruction,
  buildSettleCallInstruction,
  buildUpdateVaultInstruction,
  buildWithdrawVaultInstruction,
  bytesToBase64,
  concatBytes,
  decodeAgentVault,
  decodeProtocolConfig,
  decodeToolRegistry,
  deriveConfigPda,
  deriveToolPda,
  deriveVaultPda,
  encodeBorshString,
  encodeUtf8,
  readU32LE,
  readU64LE,
  writeU32LE,
  writeU64LE,
  type PollarClientLike,
  type StorageLike,
} from "./index";

function sha256Discriminator(prefix: "global" | "account", name: string): Uint8Array {
  return Uint8Array.from(
    createHash("sha256").update(`${prefix}:${name}`).digest().subarray(0, 8)
  );
}

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

// ============================================================================
// 1. Anchor Discriminators & IDL Verification
// ============================================================================

test("Anchor instruction & account discriminators match sha256('global:<ix>') and sha256('account:<Name>')", () => {
  const ixNames = [
    "create_vault",
    "update_vault",
    "deposit_vault",
    "withdraw_vault",
    "settle_call",
  ] as const;

  for (const ix of ixNames) {
    assert.deepEqual(
      ANCHOR_IX_DISCRIMINATORS[ix],
      sha256Discriminator("global", ix),
      `Instruction discriminator mismatch for ${ix}`
    );
  }

  const accNames = ["ProtocolConfig", "ToolRegistry", "AgentVault"] as const;
  for (const acc of accNames) {
    assert.deepEqual(
      ANCHOR_ACCOUNT_DISCRIMINATORS[acc],
      sha256Discriminator("account", acc),
      `Account discriminator mismatch for ${acc}`
    );
  }
});

test("PDA derivations match @venpay/shared byte-for-byte", () => {
  const programId = new PublicKey(DEFAULT_VENPAY_PROGRAM_ID);
  const owner = Keypair.generate().publicKey;

  const [cfgA, cfgBumpA] = deriveConfigPda(programId);
  const [cfgB, cfgBumpB] = sharedDeriveConfigPda(programId);
  assert.equal(cfgA.toBase58(), cfgB.toBase58());
  assert.equal(cfgBumpA, cfgBumpB);

  const [toolA, toolBumpA] = deriveToolPda(programId, "firecrawl_scrape");
  const [toolB, toolBumpB] = sharedDeriveToolPda(programId, "firecrawl_scrape");
  assert.equal(toolA.toBase58(), toolB.toBase58());
  assert.equal(toolBumpA, toolBumpB);

  const [vaultA, vaultBumpA] = deriveVaultPda(programId, owner);
  const [vaultB, vaultBumpB] = sharedDeriveVaultPda(programId, owner);
  assert.equal(vaultA.toBase58(), vaultB.toBase58());
  assert.equal(vaultBumpA, vaultBumpB);
});

// ============================================================================
// 2. Instruction Account Flags (IDL Parity) & Borsh Serialization
// ============================================================================

test("Instruction builders enforce exact IDL account flags (update_vault owner isWritable=false, settle_call 6 accounts)", () => {
  const idlPath = resolve(process.cwd(), "../../packages/shared/idl/venpay.json");
  const idl = JSON.parse(readFileSync(idlPath, "utf8")) as {
    instructions: Array<{
      name: string;
      accounts: Array<{ name: string; isMut: boolean; isSigner: boolean }>;
    }>;
  };
  const findIdlIx = (name: string) => idl.instructions.find((i) => i.name === name)!;

  const programId = new PublicKey(DEFAULT_VENPAY_PROGRAM_ID);
  const owner = Keypair.generate().publicKey;
  const delegate = Keypair.generate().publicKey;
  const provider = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const [configPda] = deriveConfigPda(programId);
  const [toolPda] = deriveToolPda(programId, "solana_audit");
  const [vaultPda] = deriveVaultPda(programId, owner);

  // create_vault
  const createIx = buildCreateVaultInstruction({
    programId,
    owner,
    delegate,
    maxPerCallLamports: 10_000_000,
  });
  const idlCreate = findIdlIx("createVault");
  assert.equal(createIx.keys.length, idlCreate.accounts.length);
  idlCreate.accounts.forEach((acc, i) => {
    assert.equal(createIx.keys[i]!.isSigner, acc.isSigner);
    assert.equal(createIx.keys[i]!.isWritable, acc.isMut);
  });
  assert.equal(createIx.data.length, 8 + 32 + 8);
  assert.deepEqual(Uint8Array.from(createIx.data.subarray(8, 40)), delegate.toBytes());
  assert.equal(readU64LE(createIx.data, 40), 10_000_000);

  // update_vault: CRITICAL owner.isWritable MUST be false
  const updateIx = buildUpdateVaultInstruction({
    programId,
    owner,
    delegate,
    maxPerCallLamports: 5_000_000,
    active: false,
  });
  const idlUpdate = findIdlIx("updateVault");
  assert.equal(updateIx.keys.length, 2);
  assert.equal(updateIx.keys[0]!.isSigner, true);
  assert.equal(updateIx.keys[0]!.isWritable, false);
  assert.equal(updateIx.keys[0]!.isWritable, idlUpdate.accounts[0]!.isMut);
  assert.equal(updateIx.keys[1]!.isWritable, true);
  assert.equal(updateIx.data.length, 8 + 32 + 8 + 1);
  assert.equal(readU64LE(updateIx.data, 40), 5_000_000);
  assert.equal(updateIx.data[48], 0);

  // deposit_vault
  const depositIx = buildDepositVaultInstruction({
    programId,
    depositor: owner,
    vaultOwner: owner,
    amountLamports: 25_000_000,
  });
  assert.equal(depositIx.keys.length, 3);
  assert.equal(depositIx.keys[2]!.pubkey.toBase58(), SystemProgram.programId.toBase58());
  assert.equal(readU64LE(depositIx.data, 8), 25_000_000);

  // withdraw_vault
  const withdrawIx = buildWithdrawVaultInstruction({
    programId,
    owner,
    amountLamports: 1_500_000,
  });
  assert.equal(withdrawIx.keys.length, 2);
  assert.equal(withdrawIx.keys[0]!.isSigner, true);
  assert.equal(withdrawIx.keys[0]!.isWritable, true);
  assert.equal(readU64LE(withdrawIx.data, 8), 1_500_000);

  // settle_call: exact 6 accounts & Borsh String nonce
  const nonce = "vp_1234567890abcdef";
  const settleIx = buildSettleCallInstruction({
    programId,
    authority: delegate,
    configPda,
    toolPda,
    vaultPda,
    provider,
    treasury,
    nonce,
  });
  const idlSettle = findIdlIx("settleCall");
  assert.equal(settleIx.keys.length, 6);
  idlSettle.accounts.forEach((acc, i) => {
    assert.equal(settleIx.keys[i]!.isSigner, acc.isSigner);
    assert.equal(settleIx.keys[i]!.isWritable, acc.isMut);
  });
  const nonceLen = readU32LE(settleIx.data, 8);
  assert.equal(nonceLen, nonce.length);
  assert.equal(
    new TextDecoder().decode(settleIx.data.subarray(12, 12 + nonceLen)),
    nonce
  );
});

// ============================================================================
// 3. Binary Account Decoders & Error Handling
// ============================================================================

test("decodeProtocolConfig, decodeToolRegistry, and decodeAgentVault decode valid buffers and reject malformed inputs", () => {
  const admin = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const cfgBytes = concatBytes(
    ANCHOR_ACCOUNT_DISCRIMINATORS.ProtocolConfig,
    admin.toBytes(),
    treasury.toBytes(),
    Uint8Array.of(0xf4, 0x01), // 500 bps LE
    writeU64LE(42),
    writeU64LE(99_000_000),
    Uint8Array.of(254)
  );
  const cfg = decodeProtocolConfig(cfgBytes, "cfgPda");
  assert.equal(cfg.admin.toBase58(), admin.toBase58());
  assert.equal(cfg.treasury.toBase58(), treasury.toBase58());
  assert.equal(cfg.feeBps, 500);
  assert.equal(cfg.totalCalls, 42);
  assert.equal(cfg.totalVolumeLamports, 99_000_000);
  assert.equal(cfg.bump, 254);

  const provider = Keypair.generate().publicKey;
  const schemaHash = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
  const toolBytes = concatBytes(
    ANCHOR_ACCOUNT_DISCRIMINATORS.ToolRegistry,
    encodeBorshString("elevenlabs_tts"),
    provider.toBytes(),
    writeU64LE(5_000_000),
    schemaHash,
    Uint8Array.of(1), // verified
    Uint8Array.of(1), // active
    writeU64LE(12),
    Uint8Array.of(251)
  );
  const tool = decodeToolRegistry(toolBytes, "toolPda");
  assert.equal(tool.slug, "elevenlabs_tts");
  assert.equal(tool.provider.toBase58(), provider.toBase58());
  assert.equal(tool.priceLamports, 5_000_000);
  assert.equal(tool.verified, true);
  assert.equal(tool.active, true);
  assert.equal(tool.totalCalls, 12);
  assert.equal(tool.bump, 251);

  const owner = Keypair.generate().publicKey;
  const delegate = Keypair.generate().publicKey;
  const vaultBytes = concatBytes(
    ANCHOR_ACCOUNT_DISCRIMINATORS.AgentVault,
    owner.toBytes(),
    delegate.toBytes(),
    writeU64LE(40_000_000),
    writeU64LE(10_000_000),
    writeU64LE(7_000_000),
    writeU64LE(3),
    Uint8Array.of(1),
    Uint8Array.of(252)
  );
  assert.equal(vaultBytes.length, 106);
  const vault = decodeAgentVault(vaultBytes, "vaultPda");
  assert.equal(vault.owner.toBase58(), owner.toBase58());
  assert.equal(vault.delegate.toBase58(), delegate.toBase58());
  assert.equal(vault.balanceLamports, 40_000_000);
  assert.equal(vault.maxPerCall, 10_000_000);
  assert.equal(vault.totalSpent, 7_000_000);
  assert.equal(vault.callCount, 3);
  assert.equal(vault.active, true);
  assert.equal(vault.bump, 252);

  // Truncated / wrong discriminator checks
  assert.throws(
    () => decodeAgentVault(vaultBytes.subarray(0, 50)),
    (err: unknown) => err instanceof AdapterError && err.code === "INVALID_ACCOUNT_DATA"
  );
  const badDisc = Uint8Array.from(vaultBytes);
  badDisc[0] = badDisc[0]! ^ 0xff;
  assert.throws(
    () => decodeAgentVault(badDisc),
    (err: unknown) => err instanceof AdapterError && err.code === "INVALID_ACCOUNT_DATA"
  );
  assert.throws(
    () => decodeToolRegistry(concatBytes(ANCHOR_ACCOUNT_DISCRIMINATORS.ToolRegistry, writeU32LE(0), new Uint8Array(90))),
    (err: unknown) => err instanceof AdapterError && err.code === "INVALID_ACCOUNT_DATA"
  );
  assert.throws(
    () => decodeProtocolConfig(cfgBytes.subarray(0, 20)),
    (err: unknown) => err instanceof AdapterError && err.code === "INVALID_ACCOUNT_DATA"
  );
  assert.ok(encodeUtf8("ok").length === 2);
});

// ============================================================================
// 4. DevnetBurnerAdapter (Memo nonce tx, reset, 429 SandboxFundingError)
// ============================================================================

test("DevnetBurnerAdapter settles x402 challenge with SystemProgram.transfer + Memo nonce", async () => {
  const storage = createMemoryStorage();
  const provider = Keypair.generate().publicKey;
  let capturedRawTx: Uint8Array | null = null;

  const mockConnection = {
    getBalance: async () => 100_000_000,
    getLatestBlockhash: async () => ({
      blockhash: Keypair.generate().publicKey.toBase58(),
      lastValidBlockHeight: 12345,
    }),
    sendRawTransaction: async (raw: Uint8Array) => {
      capturedRawTx = Uint8Array.from(raw);
      return "5BurnerMockSig1111111111111111111111111111111111111111";
    },
    confirmTransaction: async () => ({ value: { err: null } }),
  } as unknown as Connection;

  const burner = new DevnetBurnerAdapter({
    storage,
    connection: mockConnection,
  });

  const { address: addr1 } = await burner.connect();
  assert.equal(burner.exportSecretKeyArray().length, 64);

  const challenge: X402Challenge = {
    protocol: "x402-solana-venpay-v1",
    network: "solana-devnet",
    programId: DEFAULT_VENPAY_PROGRAM_ID,
    toolSlug: "firecrawl_scrape",
    amountLamports: 2_000_000,
    estimatedUsd: 0.004,
    retailMonthlyUsd: 19,
    nonce: "vp_test_nonce_99",
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
    providerAddress: provider.toBase58(),
  };

  const result = await burner.settlePayment(challenge);
  assert.equal(result.rail, "devnet_burner");
  assert.equal(result.payerAddress, addr1);
  assert.equal(result.amountLamports, 2_000_000);
  assert.ok(result.explorerUrl.includes("cluster=devnet"));
  assert.ok(capturedRawTx !== null);

  const parsedTx = Transaction.from(capturedRawTx!);
  assert.equal(parsedTx.instructions.length, 2);
  assert.equal(parsedTx.instructions[0]!.programId.toBase58(), SystemProgram.programId.toBase58());
  assert.equal(parsedTx.instructions[1]!.programId.toBase58(), MEMO_PROGRAM_ID.toBase58());
  assert.equal(
    new TextDecoder().decode(parsedTx.instructions[1]!.data),
    "venpay:x402:vp_test_nonce_99"
  );

  const { address: addr2 } = burner.resetBurner();
  assert.notEqual(addr1, addr2);
});

test("DevnetBurnerAdapter preserves rail='solana_vault' when useVaultIfInitialized settles via active funded AgentVault PDA", async () => {
  const storage = createMemoryStorage();
  const programId = new PublicKey(DEFAULT_VENPAY_PROGRAM_ID);
  const admin = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const provider = Keypair.generate().publicKey;

  const burnerPreview = new DevnetBurnerAdapter({
    storage,
    connection: {} as unknown as Connection,
  });
  const { address: burnerAddress } = await burnerPreview.connect();
  const burnerPubkey = new PublicKey(burnerAddress);

  const [configPda] = deriveConfigPda(programId);
  const [toolPda] = deriveToolPda(programId, "firecrawl_scrape");
  const [vaultPda] = deriveVaultPda(programId, burnerPubkey);

  const configBytes = concatBytes(
    ANCHOR_ACCOUNT_DISCRIMINATORS.ProtocolConfig,
    admin.toBytes(),
    treasury.toBytes(),
    Uint8Array.of(0xf4, 0x01),
    writeU64LE(10),
    writeU64LE(20_000_000),
    Uint8Array.of(254)
  );
  const toolBytes = concatBytes(
    ANCHOR_ACCOUNT_DISCRIMINATORS.ToolRegistry,
    encodeBorshString("firecrawl_scrape"),
    provider.toBytes(),
    writeU64LE(2_000_000),
    new Uint8Array(32),
    Uint8Array.of(1),
    Uint8Array.of(1),
    writeU64LE(5),
    Uint8Array.of(253)
  );
  const vaultBytes = concatBytes(
    ANCHOR_ACCOUNT_DISCRIMINATORS.AgentVault,
    burnerPubkey.toBytes(),
    burnerPubkey.toBytes(),
    writeU64LE(40_000_000),
    writeU64LE(10_000_000),
    writeU64LE(0),
    writeU64LE(0),
    Uint8Array.of(1),
    Uint8Array.of(252)
  );

  let capturedRawTx: Uint8Array | null = null;
  const mockConnection = {
    getBalance: async () => 5_000_000,
    getAccountInfo: async (pubkey: PublicKey) => {
      if (pubkey.equals(vaultPda)) {
        return { data: Buffer.from(vaultBytes) };
      }
      return null;
    },
    getMultipleAccountsInfo: async (pubkeys: PublicKey[]) =>
      pubkeys.map((pk) => {
        if (pk.equals(configPda)) return { data: Buffer.from(configBytes) };
        if (pk.equals(toolPda)) return { data: Buffer.from(toolBytes) };
        if (pk.equals(vaultPda)) return { data: Buffer.from(vaultBytes) };
        return null;
      }),
    getLatestBlockhash: async () => ({
      blockhash: Keypair.generate().publicKey.toBase58(),
      lastValidBlockHeight: 45678,
    }),
    sendRawTransaction: async (raw: Uint8Array) => {
      capturedRawTx = Uint8Array.from(raw);
      return "5VaultSettleSig111111111111111111111111111111111111111";
    },
    confirmTransaction: async () => ({ value: { err: null } }),
  } as unknown as Connection;

  const burner = new DevnetBurnerAdapter({
    storage,
    connection: mockConnection,
  });

  const challenge: X402Challenge = {
    protocol: "x402-solana-venpay-v1",
    network: "solana-devnet",
    programId: DEFAULT_VENPAY_PROGRAM_ID,
    toolSlug: "firecrawl_scrape",
    amountLamports: 2_000_000,
    estimatedUsd: 0.004,
    retailMonthlyUsd: 19,
    nonce: "vp_vault_mode_01",
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
    providerAddress: provider.toBase58(),
  };

  const result = await burner.settlePayment(challenge, { useVaultIfInitialized: true });
  assert.equal(result.rail, "solana_vault");
  assert.equal(result.payerAddress, burnerAddress);
  assert.equal(result.amountLamports, 2_000_000);
  assert.ok(capturedRawTx !== null);

  const parsedTx = Transaction.from(capturedRawTx!);
  assert.equal(parsedTx.instructions.length, 1);
  assert.equal(parsedTx.instructions[0]!.programId.toBase58(), DEFAULT_VENPAY_PROGRAM_ID);
  assert.deepEqual(
    Uint8Array.from(parsedTx.instructions[0]!.data.subarray(0, 8)),
    ANCHOR_IX_DISCRIMINATORS.settle_call
  );
});

test("DevnetBurnerAdapter throws SandboxFundingError(AIRDROP_RATE_LIMITED) on 429", async () => {
  const storage = createMemoryStorage();
  const mockConnection = {
    getBalance: async () => 0,
    requestAirdrop: async () => {
      throw new Error("429 Too Many Requests: airdrop limit reached");
    },
  } as unknown as Connection;

  const burner = new DevnetBurnerAdapter({
    storage,
    connection: mockConnection,
    fetchImpl: async () =>
      new Response(JSON.stringify({ configured: false, funded: false }), { status: 200 }),
  });

  const { address } = await burner.connect();
  await assert.rejects(
    () => burner.requestAirdrop(),
    (err: unknown) =>
      err instanceof SandboxFundingError &&
      err.code === "AIRDROP_RATE_LIMITED" &&
      err.address === address &&
      err.faucetUrl === "https://faucet.solana.com"
  );
});

// ============================================================================
// 5. PollarWalletAdapter (SOL extraction, SIWS external, embedded session)
// ============================================================================

test("PollarWalletAdapter rejects missing session or missing SOLANA wallet", async () => {
  const emptyClient: PollarClientLike = {
    getWallets: () => [],
    signSolanaTransaction: async () => "",
    sendPayment: async () => ({ status: "error", message: "unused" }),
  };
  await assert.rejects(
    () => new PollarWalletAdapter({ client: emptyClient }).connect(),
    (err: unknown) => err instanceof AdapterError && err.code === "WALLET_NOT_CONNECTED"
  );

  const stellarOnlyClient: PollarClientLike = {
    getWallets: () => [
      {
        custody: "internal",
        address: "GD5DJQDDBKGAYNEAXU562HYGOOSYAEOO6AS53PZXBOZGCP5M2OPGMZV3",
        provider: "google",
        chain: "STELLAR",
      },
    ],
    signSolanaTransaction: async () => "",
    sendPayment: async () => ({ status: "error", message: "unused" }),
  };
  await assert.rejects(
    () => new PollarWalletAdapter({ client: stellarOnlyClient }).connect(),
    (err: unknown) => err instanceof AdapterError && err.code === "WALLET_MISSING_SOLANA"
  );
});

test("PollarWalletAdapter external SIWS signs base64 tx and broadcasts on Devnet", async () => {
  const externalKp = Keypair.generate();
  const recipient = Keypair.generate().publicKey;
  let signedRawBroadcast: Uint8Array | null = null;

  const client: PollarClientLike = {
    getWallets: () => [
      {
        custody: "internal",
        address: "GD5DJQDDBKGAYNEAXU562HYGOOSYAEOO6AS53PZXBOZGCP5M2OPGMZV3",
        provider: "google",
        chain: "STELLAR",
      },
      {
        custody: "external",
        address: externalKp.publicKey.toBase58(),
        provider: "phantom",
        chain: "SOLANA",
      },
    ],
    signSolanaTransaction: async (unsignedBase64: string) => {
      const tx = Transaction.from(base64ToBytes(unsignedBase64));
      tx.partialSign(externalKp);
      return bytesToBase64(tx.serialize());
    },
    sendPayment: async () => ({ status: "error", message: "should not call sendPayment for external" }),
  };

  const mockConnection = {
    getBalance: async () => 50_000_000,
    getLatestBlockhash: async () => ({
      blockhash: Keypair.generate().publicKey.toBase58(),
      lastValidBlockHeight: 9999,
    }),
    sendRawTransaction: async (raw: Uint8Array) => {
      signedRawBroadcast = Uint8Array.from(raw);
      return "5PollarExternalSig11111111111111111111111111111111111";
    },
    confirmTransaction: async () => ({ value: { err: null } }),
  } as unknown as Connection;

  const adapter = new PollarWalletAdapter({
    client,
    connection: mockConnection,
  });

  const result = await adapter.settlePayment({
    protocol: "x402-solana-venpay-v1",
    network: "solana-devnet",
    programId: DEFAULT_VENPAY_PROGRAM_ID,
    toolSlug: "solana_audit",
    amountLamports: 1_000_000,
    estimatedUsd: 0.002,
    retailMonthlyUsd: 49,
    nonce: "vp_pollar_siws_01",
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
    providerAddress: recipient.toBase58(),
  });

  assert.equal(result.rail, "pollar_solana");
  assert.equal(result.payerAddress, externalKp.publicKey.toBase58());
  assert.ok(signedRawBroadcast !== null);

  const tx = Transaction.from(signedRawBroadcast!);
  assert.equal(
    new TextDecoder().decode(tx.instructions[1]!.data),
    "venpay:x402:vp_pollar_siws_01"
  );
});

test("PollarWalletAdapter embedded wallet funds session signer and surfaces PollarWalletFundingError when unfunded", async () => {
  const pollarAddress = Keypair.generate().publicKey.toBase58();
  const recipient = Keypair.generate().publicKey.toBase58();
  const storage = createMemoryStorage();
  const capturedPayments: Array<{ chain?: string; destination: string; amount: string }> = [];
  let sessionFunded = false;

  const client: PollarClientLike = {
    getWallets: () => [
      {
        custody: "internal",
        address: pollarAddress,
        provider: "email",
        chain: "SOLANA",
      },
    ],
    signSolanaTransaction: async () => {
      throw new Error("not external");
    },
    sendPayment: async (params) => {
      capturedPayments.push({
        chain: params.chain,
        destination: params.destination,
        amount: params.amount,
      });
      sessionFunded = true;
      return { status: "success", hash: "5PollarEmbedFundHash111" };
    },
  };

  const mockConnection = {
    getBalance: async (pk: PublicKey) => {
      if (pk.toBase58() === pollarAddress) return 20_000_000;
      return sessionFunded ? 5_100_000 : 0;
    },
    getLatestBlockhash: async () => ({
      blockhash: Keypair.generate().publicKey.toBase58(),
      lastValidBlockHeight: 7777,
    }),
    sendRawTransaction: async () => "5PollarSessionSettleSig1111111111111111111111111111111",
    confirmTransaction: async () => ({ value: { err: null } }),
  } as unknown as Connection;

  const adapter = new PollarWalletAdapter({
    client,
    connection: mockConnection,
    storage,
    pollAttempts: 2,
    pollIntervalMs: 1,
  });

  const challenge: X402Challenge = {
    protocol: "x402-solana-venpay-v1",
    network: "solana-devnet",
    programId: DEFAULT_VENPAY_PROGRAM_ID,
    toolSlug: "elevenlabs_tts",
    amountLamports: 5_000_000,
    estimatedUsd: 0.01,
    retailMonthlyUsd: 22,
    nonce: "vp_pollar_embed_02",
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
    providerAddress: recipient,
  };

  const res = await adapter.settlePayment(challenge);
  assert.equal(res.rail, "pollar_solana");
  assert.equal(res.payerAddress, pollarAddress);
  assert.equal(capturedPayments.length, 1);
  assert.equal(capturedPayments[0]?.chain, "SOLANA");

  // Now verify unfunded Pollar embedded wallet throws PollarWalletFundingError
  const emptyConnection = {
    getBalance: async () => 0,
  } as unknown as Connection;
  const unfundedAdapter = new PollarWalletAdapter({
    client,
    connection: emptyConnection,
    storage: createMemoryStorage(),
  });
  await assert.rejects(
    () => unfundedAdapter.settlePayment(challenge),
    (err: unknown) =>
      err instanceof PollarWalletFundingError &&
      err.code === "POLLAR_FUNDING_REQUIRED" &&
      err.address === pollarAddress
  );
});
