import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Keypair, PublicKey, type Connection } from "@solana/web3.js";
import { loadDelegateKeypair, loadPluginConfig } from "../config.js";
import {
  buildSettleCallInstruction,
  decodeAgentVault,
  decodeProtocolConfig,
  decodeToolRegistry,
  deriveConfigPda,
  deriveToolPda,
  deriveVaultPda,
  encodeSettleCallData,
  SolanaVaultClient,
  type VaultSettler,
} from "../solana-vault.js";
import { VenPayX402Client } from "../x402-client.js";

function encodeString(value: string): Buffer {
  const bytes = Buffer.from(value, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32LE(bytes.length, 0);
  return Buffer.concat([len, bytes]);
}

function encodeU64(value: number): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(value), 0);
  return buf;
}

function makeAccountBuffers(params: {
  admin: PublicKey;
  treasury: PublicKey;
  feeBps?: number;
  provider: PublicKey;
  slug: string;
  priceLamports: number;
  toolVerified?: boolean;
  toolActive?: boolean;
  owner: PublicKey;
  delegate: PublicKey;
  balanceLamports: number;
  maxPerCall: number;
  vaultActive?: boolean;
}) {
  const feeBuf = Buffer.alloc(2);
  feeBuf.writeUInt16LE(params.feeBps ?? 500, 0);
  const configBuf = Buffer.concat([
    Buffer.alloc(8),
    params.admin.toBuffer(),
    params.treasury.toBuffer(),
    feeBuf,
    encodeU64(10),
    encodeU64(25_000_000),
    Buffer.from([254]),
  ]);

  const toolBuf = Buffer.concat([
    Buffer.alloc(8),
    encodeString(params.slug),
    params.provider.toBuffer(),
    encodeU64(params.priceLamports),
    Buffer.alloc(32, 0xaa),
    Buffer.from([params.toolVerified === false ? 0 : 1, params.toolActive === false ? 0 : 1]),
    encodeU64(5),
    Buffer.from([253]),
  ]);

  const vaultBuf = Buffer.concat([
    Buffer.alloc(8),
    params.owner.toBuffer(),
    params.delegate.toBuffer(),
    encodeU64(params.balanceLamports),
    encodeU64(params.maxPerCall),
    encodeU64(0),
    encodeU64(0),
    Buffer.from([params.vaultActive === false ? 0 : 1, 252]),
  ]);

  return { configBuf, toolBuf, vaultBuf };
}

// ============================================================================
// Layer 1: Configuration & Scoped Delegate Keypair Loading
// ============================================================================

test("Layer 1: loadPluginConfig validates harnesses, strips placeholders, and rejects invalid pubkeys/caps", () => {
  const programId = Keypair.generate().publicKey.toBase58();
  const vaultOwner = Keypair.generate().publicKey.toBase58();

  const defaults = loadPluginConfig({
    VENPAY_PROGRAM_ID: "<VENPAY_PROGRAM_ID>",
    VENPAY_VAULT_OWNER: "<SOLANA_VAULT_OWNER_PUBKEY>",
  });
  assert.equal(defaults.gatewayUrl, "http://127.0.0.1:3000");
  assert.equal(defaults.programId, undefined);
  assert.equal(defaults.vaultOwner, undefined);
  assert.equal(defaults.harness, "other");

  for (const harness of ["antigravity", "opencode", "cursor", "claude", "sandbox", "other"] as const) {
    const cfg = loadPluginConfig({
      VENPAY_GATEWAY_URL: "https://venpay.vercel.app/",
      VENPAY_PROGRAM_ID: programId,
      VENPAY_VAULT_OWNER: vaultOwner,
      VENPAY_MAX_PER_CALL_LAMPORTS: "5000000",
      VENPAY_HARNESS: harness,
    });
    assert.equal(cfg.gatewayUrl, "https://venpay.vercel.app");
    assert.equal(cfg.harness, harness);
    assert.equal(cfg.maxPerCallLamports, 5_000_000);
  }

  assert.throws(
    () => loadPluginConfig({ VENPAY_PROGRAM_ID: "bad-pubkey" }),
    /Invalid VENPAY_PROGRAM_ID/
  );
  assert.throws(
    () => loadPluginConfig({ VENPAY_MAX_PER_CALL_LAMPORTS: "-5" }),
    /positive integer/
  );
});

test("Layer 1: loadDelegateKeypair supports JSON array, base64 secret, file path, and rejects malformed keys", () => {
  const kp = Keypair.generate();
  const baseCfg = loadPluginConfig({});
  assert.equal(loadDelegateKeypair(baseCfg), null);

  const fromJson = loadDelegateKeypair({
    ...baseCfg,
    delegateKeypairJson: JSON.stringify(Array.from(kp.secretKey)),
  });
  assert.equal(fromJson?.publicKey.toBase58(), kp.publicKey.toBase58());

  const fromBase64 = loadDelegateKeypair({
    ...baseCfg,
    delegateKeypairJson: Buffer.from(kp.secretKey).toString("base64"),
  });
  assert.equal(fromBase64?.publicKey.toBase58(), kp.publicKey.toBase58());

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "venpay-kp-"));
  const kpPath = path.join(tmpDir, "delegate.json");
  try {
    fs.writeFileSync(kpPath, JSON.stringify(Array.from(kp.secretKey)), "utf8");
    const fromFile = loadDelegateKeypair({ ...baseCfg, delegateKeypairPath: kpPath });
    assert.equal(fromFile?.publicKey.toBase58(), kp.publicKey.toBase58());

    assert.throws(
      () => loadDelegateKeypair({ ...baseCfg, delegateKeypairPath: path.join(tmpDir, "missing.json") }),
      /not found/
    );
    assert.throws(
      () => loadDelegateKeypair({ ...baseCfg, delegateKeypairJson: "[1,2,3]" }),
      /64 bytes/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================================
// Layer 2: Solana PDAs, Anchor Borsh Codecs & On-Chain Guardrails
// ============================================================================

test("Layer 2: Solana PDAs, Anchor Borsh decoders, and settle_call instruction layout match lib.rs", () => {
  const programId = Keypair.generate().publicKey;
  const admin = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const provider = Keypair.generate().publicKey;
  const owner = Keypair.generate().publicKey;
  const delegate = Keypair.generate().publicKey;

  const [configPda] = deriveConfigPda(programId);
  const [toolPda] = deriveToolPda(programId, "firecrawl_scrape");
  const [vaultPda] = deriveVaultPda(programId, owner);
  assert.equal(PublicKey.isOnCurve(configPda.toBuffer()), false);
  assert.ok(toolPda.toBase58().length >= 32);
  assert.ok(vaultPda.toBase58().length >= 32);

  assert.throws(() => deriveToolPda(programId, "InvalidUpperCase"), /Invalid tool slug/);
  assert.throws(() => encodeSettleCallData("bad nonce!"), /Invalid x402 nonce/);
  assert.throws(() => decodeProtocolConfig(Buffer.alloc(10)), /too short/);
  assert.throws(() => decodeToolRegistry(Buffer.alloc(10)), /too short/);
  assert.throws(() => decodeAgentVault(Buffer.alloc(10)), /too short/);

  const { configBuf, toolBuf, vaultBuf } = makeAccountBuffers({
    admin,
    treasury,
    feeBps: 500,
    provider,
    slug: "firecrawl_scrape",
    priceLamports: 2_000_000,
    owner,
    delegate,
    balanceLamports: 50_000_000,
    maxPerCall: 5_000_000,
  });

  const decodedConfig = decodeProtocolConfig(configBuf, configPda.toBase58());
  assert.equal(decodedConfig.admin.toBase58(), admin.toBase58());
  assert.equal(decodedConfig.treasury.toBase58(), treasury.toBase58());
  assert.equal(decodedConfig.feeBps, 500);

  const decodedTool = decodeToolRegistry(toolBuf, toolPda.toBase58());
  assert.equal(decodedTool.slug, "firecrawl_scrape");
  assert.equal(decodedTool.priceLamports, 2_000_000);
  assert.equal(decodedTool.verified, true);
  assert.equal(decodedTool.active, true);

  const decodedVault = decodeAgentVault(vaultBuf, vaultPda.toBase58());
  assert.equal(decodedVault.owner.toBase58(), owner.toBase58());
  assert.equal(decodedVault.delegate.toBase58(), delegate.toBase58());
  assert.equal(decodedVault.balanceLamports, 50_000_000);
  assert.equal(decodedVault.maxPerCall, 5_000_000);
  assert.equal(decodedVault.active, true);

  const ix = buildSettleCallInstruction({
    programId,
    authority: delegate,
    configPda,
    toolPda,
    vaultPda,
    provider,
    treasury,
    nonce: "vp_nonce_123",
  });
  assert.equal(ix.keys.length, 6);
  assert.equal(ix.keys[0]?.isSigner, true);
  assert.equal(ix.keys[0]?.isWritable, false);
  assert.equal(ix.keys[5]?.isWritable, true);
  assert.deepEqual(ix.data, encodeSettleCallData("vp_nonce_123"));
});

test("Layer 2: SolanaVaultClient.settleCall enforces paused vault, verification, delegate auth, max_per_call, and balance", async () => {
  const programId = Keypair.generate().publicKey;
  const admin = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const provider = Keypair.generate().publicKey;
  const owner = Keypair.generate().publicKey;
  const delegateKp = Keypair.generate();
  const rogueKp = Keypair.generate();

  const makeClientWithAccounts = (overrides: Partial<Parameters<typeof makeAccountBuffers>[0]>) => {
    const bufs = makeAccountBuffers({
      admin,
      treasury,
      provider,
      slug: "firecrawl_scrape",
      priceLamports: 2_000_000,
      owner,
      delegate: delegateKp.publicKey,
      balanceLamports: 10_000_000,
      maxPerCall: 5_000_000,
      ...overrides,
    });
    const fakeConnection = {
      async getMultipleAccountsInfo() {
        return [{ data: bufs.configBuf }, { data: bufs.toolBuf }, { data: bufs.vaultBuf }];
      },
    } as unknown as Connection;
    return new SolanaVaultClient(fakeConnection);
  };

  await assert.rejects(
    () =>
      makeClientWithAccounts({ vaultActive: false }).settleCall({
        programId: programId.toBase58(),
        toolSlug: "firecrawl_scrape",
        nonce: "vp_paused",
        vaultOwner: owner.toBase58(),
        delegateKeypair: delegateKp,
        expectedAmountLamports: 2_000_000,
      }),
    /paused on-chain/
  );

  await assert.rejects(
    () =>
      makeClientWithAccounts({ toolVerified: false }).settleCall({
        programId: programId.toBase58(),
        toolSlug: "firecrawl_scrape",
        nonce: "vp_unverified",
        vaultOwner: owner.toBase58(),
        delegateKeypair: delegateKp,
        expectedAmountLamports: 2_000_000,
      }),
    /not active and verified/
  );

  await assert.rejects(
    () =>
      makeClientWithAccounts({}).settleCall({
        programId: programId.toBase58(),
        toolSlug: "firecrawl_scrape",
        nonce: "vp_rogue",
        vaultOwner: owner.toBase58(),
        delegateKeypair: rogueKp,
        expectedAmountLamports: 2_000_000,
      }),
    /does not match AgentVault delegate/
  );

  await assert.rejects(
    () =>
      makeClientWithAccounts({}).settleCall({
        programId: programId.toBase58(),
        toolSlug: "firecrawl_scrape",
        nonce: "vp_mismatch",
        vaultOwner: owner.toBase58(),
        delegateKeypair: delegateKp,
        expectedAmountLamports: 9_999_999,
      }),
    /mismatches on-chain ToolRegistry price/
  );

  await assert.rejects(
    () =>
      makeClientWithAccounts({ maxPerCall: 1_000_000 }).settleCall({
        programId: programId.toBase58(),
        toolSlug: "firecrawl_scrape",
        nonce: "vp_cap",
        vaultOwner: owner.toBase58(),
        delegateKeypair: delegateKp,
        expectedAmountLamports: 2_000_000,
      }),
    /exceeds AgentVault max_per_call/
  );

  await assert.rejects(
    () =>
      makeClientWithAccounts({ balanceLamports: 500_000 }).settleCall({
        programId: programId.toBase58(),
        toolSlug: "firecrawl_scrape",
        nonce: "vp_lowbal",
        vaultOwner: owner.toBase58(),
        delegateKeypair: delegateKp,
        expectedAmountLamports: 2_000_000,
      }),
    /balance .* is insufficient/
  );
});

// ============================================================================
// Layer 3: VenPayX402Client Discovery & HTTP 402 Protocol Negotiation
// ============================================================================

test("Layer 3: VenPayX402Client discovers tools and handles 402 -> settle -> X-PAYMENT (with harness) -> 200 OK & negative cases", async () => {
  const programId = Keypair.generate().publicKey.toBase58();
  const vaultOwner = Keypair.generate().publicKey.toBase58();
  const delegateKp = Keypair.generate();
  const nonce = "vp_test_nonce_001";
  const mockSig = "5xMockSolanaSignature1111111111111111111111111111111";

  let seenXPaymentHeader: string | undefined;
  let challengeAmount = 2_000_000;
  let challengeProgramId = programId;
  let challengeToolSlug = "firecrawl_scrape";
  let challengeExpiresAt = new Date(Date.now() + 60_000).toISOString();
  let forceRetryStatus = 200;

  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/api/x402/tools") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          tools: [{ slug: "firecrawl_scrape", priceLamports: 2_000_000, estimatedUsd: 0.004, active: true }],
        })
      );
      return;
    }

    if (req.method === "POST" && req.url === "/api/x402/tools/firecrawl_scrape") {
      const payment = req.headers["x-payment"];
      if (!payment) {
        res.writeHead(402, {
          "Content-Type": "application/json",
          "X-PAYMENT-REQUIRED": "solana-devnet",
        });
        res.end(
          JSON.stringify({
            protocol: "x402-solana-venpay-v1",
            network: "solana-devnet",
            programId: challengeProgramId,
            toolSlug: challengeToolSlug,
            amountLamports: challengeAmount,
            estimatedUsd: 0.004,
            retailMonthlyUsd: 19,
            nonce,
            expiresAt: challengeExpiresAt,
          })
        );
        return;
      }

      seenXPaymentHeader = Array.isArray(payment) ? payment[0] : payment;
      if (forceRetryStatus !== 200) {
        res.writeHead(forceRetryStatus, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Replay detected" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ markdown: "# Solana", url: "https://solana.com" }));
      return;
    }

    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Internal Error" }));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  assert(address && typeof address !== "string");
  const gatewayUrl = `http://127.0.0.1:${address.port}`;

  try {
    let settleCalls = 0;
    const mockSettler: VaultSettler = {
      async getVaultStatus() {
        return {
          configured: true,
          network: "solana-devnet",
          vaultFoundOnChain: true,
          localMaxPerCallLamports: 3_000_000,
        };
      },
      async getToolOnChain(_prog, slug) {
        if (slug === "solana_audit") {
          return {
            address: "ToolPdaMock",
            slug,
            provider: Keypair.generate().publicKey,
            priceLamports: 1_000_000,
            schemaHashHex: "00".repeat(32),
            verified: true,
            active: true,
            totalCalls: 7,
            bump: 254,
          };
        }
        return null;
      },
      async settleCall(params) {
        settleCalls += 1;
        return {
          signature: mockSig,
          explorerUrl: `https://explorer.solana.com/tx/${mockSig}?cluster=devnet`,
          vaultPda: "vaultPdaMock",
          toolPda: "toolPdaMock",
          amountLamports: params.expectedAmountLamports,
        };
      },
    };

    const config = loadPluginConfig({
      VENPAY_GATEWAY_URL: gatewayUrl,
      VENPAY_PROGRAM_ID: programId,
      VENPAY_VAULT_OWNER: vaultOwner,
      VENPAY_DELEGATE_KEYPAIR_JSON: JSON.stringify(Array.from(delegateKp.secretKey)),
      VENPAY_MAX_PER_CALL_LAMPORTS: "3000000",
      VENPAY_HARNESS: "cursor",
    });

    const client = new VenPayX402Client({ config, settler: mockSettler });

    // Discovery enriches with gateway & on-chain counts
    const discovery = await client.discoverTools();
    assert.equal(discovery.source, "gateway+chain");
    const auditTool = discovery.tools.find((t) => t.slug === "solana_audit");
    assert.equal(auditTool?.totalCallsOnChain, 7);

    // Full 402 -> settle -> retry -> 200
    const result = await client.callPaidTool<{ markdown: string }>("firecrawl_scrape", {
      url: "https://solana.com",
    });
    assert.equal(settleCalls, 1);
    assert.equal(result.data.markdown, "# Solana");
    assert.equal(result.payment?.signature, mockSig);
    assert.ok(seenXPaymentHeader);
    const parsedPayment = JSON.parse(seenXPaymentHeader);
    assert.equal(parsedPayment.mode, "vault_settle");
    assert.equal(parsedPayment.harness, "cursor");

    // Negative: replay 409 from gateway
    forceRetryStatus = 409;
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /Gateway rejected paid retry \(409\)/
    );
    forceRetryStatus = 200;

    // Negative: local cap exceeded
    challengeAmount = 9_000_000;
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /Local guardrail blocked payment/
    );

    // Negative: toolSlug mismatch
    challengeAmount = 2_000_000;
    challengeToolSlug = "elevenlabs_tts";
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /tool mismatch/
    );
    challengeToolSlug = "firecrawl_scrape";

    // Negative: program mismatch
    challengeProgramId = Keypair.generate().publicKey.toBase58();
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /Program ID mismatch/
    );

    // Negative: expired nonce
    challengeProgramId = programId;
    challengeExpiresAt = new Date(Date.now() - 10_000).toISOString();
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /already expired/
    );

    // Negative: non-402 HTTP 500 error
    await assert.rejects(
      () => client.callPaidTool("solana_audit", { address: "11111111111111111111111111111111" }),
      /Gateway error \(500\)/
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// ============================================================================
// Layer 4: Real Spawned stdio MCP JSON-RPC End-to-End Handshake & Tool Calls
// ============================================================================

test("Layer 4: stdio MCP server executes initialize, tools/list, and tools/call without stdout pollution", async () => {
  const gatewayServer = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/api/x402/tools") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          tools: [{ slug: "firecrawl_scrape", priceLamports: 2_000_000, active: true }],
        })
      );
      return;
    }
    if (req.method === "POST" && req.url === "/api/x402/tools/firecrawl_scrape") {
      res.writeHead(402, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          protocol: "x402-solana-venpay-v1",
          network: "solana-devnet",
          programId: Keypair.generate().publicKey.toBase58(),
          toolSlug: "firecrawl_scrape",
          amountLamports: 2_000_000,
          estimatedUsd: 0.004,
          retailMonthlyUsd: 19,
          nonce: "vp_stdio_nonce",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => gatewayServer.listen(0, "127.0.0.1", () => resolve()));
  const addr = gatewayServer.address();
  assert(addr && typeof addr !== "string");

  const cliPath = path.resolve(import.meta.dirname, "../cli.js");
  const child = spawn(process.execPath, [cliPath], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      VENPAY_GATEWAY_URL: `http://127.0.0.1:${addr.port}`,
      VENPAY_HARNESS: "antigravity",
      VENPAY_PROGRAM_ID: "",
      VENPAY_VAULT_OWNER: "",
      VENPAY_DELEGATE_KEYPAIR_PATH: "",
      VENPAY_DELEGATE_KEYPAIR_JSON: "",
    },
  });

  const stdoutLines: string[] = [];
  let stdoutBuffer = "";
  let stderrBuffer = "";

  const responses = new Map<number, Record<string, unknown>>();
  const waiters = new Map<number, (msg: Record<string, unknown>) => void>();

  child.stdout.on("data", (chunk: Buffer) => {
    stdoutBuffer += chunk.toString("utf8");
    const lines = stdoutBuffer.split("\n");
    stdoutBuffer = lines.pop() ?? "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      stdoutLines.push(line);
      const msg = JSON.parse(line) as Record<string, unknown>;
      if (typeof msg.id === "number") {
        responses.set(msg.id, msg);
        const resolve = waiters.get(msg.id);
        if (resolve) {
          waiters.delete(msg.id);
          resolve(msg);
        }
      }
    }
  });

  child.stderr.on("data", (chunk: Buffer) => {
    stderrBuffer += chunk.toString("utf8");
  });

  const send = (payload: Record<string, unknown>) => {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...payload }) + "\n");
  };

  const waitForId = (id: number): Promise<Record<string, unknown>> => {
    const existing = responses.get(id);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(id);
        reject(new Error(`Timed out waiting for JSON-RPC id=${id}. stderr=${stderrBuffer}`));
      }, 5_000);
      waiters.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
    });
  };

  try {
    send({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "venpay-e2e-harness", version: "0.1.0" },
      },
    });
    const initReply = await waitForId(1);
    assert.ok(initReply.result);

    send({ method: "notifications/initialized" });

    send({ id: 2, method: "tools/list", params: {} });
    const listReply = (await waitForId(2)) as { result?: { tools?: Array<{ name: string }> } };
    assert.deepEqual(
      (listReply.result?.tools ?? []).map((t) => t.name).sort(),
      [
        "venpay_discover_tools",
        "venpay_elevenlabs_tts",
        "venpay_firecrawl_scrape",
        "venpay_solana_audit",
        "venpay_vault_status",
      ]
    );

    send({
      id: 3,
      method: "tools/call",
      params: { name: "venpay_discover_tools", arguments: {} },
    });
    const discoverReply = (await waitForId(3)) as {
      result?: { content?: Array<{ text?: string }> };
    };
    const discoverJson = JSON.parse(discoverReply.result?.content?.[0]?.text ?? "{}") as {
      source?: string;
      tools?: unknown[];
    };
    assert.equal(discoverJson.source, "gateway+chain");
    assert.equal(discoverJson.tools?.length, 3);

    send({
      id: 4,
      method: "tools/call",
      params: { name: "venpay_vault_status", arguments: {} },
    });
    const vaultReply = (await waitForId(4)) as {
      result?: { content?: Array<{ text?: string }> };
    };
    const vaultJson = JSON.parse(vaultReply.result?.content?.[0]?.text ?? "{}") as {
      configured?: boolean;
    };
    assert.equal(vaultJson.configured, false);

    // Calling paid tool without configured vault returns graceful MCP isError payload (never crashes stdio)
    send({
      id: 5,
      method: "tools/call",
      params: {
        name: "venpay_firecrawl_scrape",
        arguments: { url: "https://solana.com" },
      },
    });
    const scrapeErrReply = (await waitForId(5)) as {
      result?: { isError?: boolean; content?: Array<{ text?: string }> };
    };
    assert.equal(scrapeErrReply.result?.isError, true);
    assert.match(scrapeErrReply.result?.content?.[0]?.text ?? "", /VENPAY_VAULT_OWNER/);

    for (const line of stdoutLines) {
      const parsed = JSON.parse(line) as { jsonrpc?: string };
      assert.equal(parsed.jsonrpc, "2.0");
    }
    assert.ok(stderrBuffer.includes("[venpay-mcp]"));
  } finally {
    child.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      child.once("exit", () => resolve());
      setTimeout(resolve, 1_000);
    });
    await new Promise<void>((resolve) => gatewayServer.close(() => resolve()));
  }
});
