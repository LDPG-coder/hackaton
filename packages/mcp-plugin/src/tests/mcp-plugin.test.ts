import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { Keypair, PublicKey } from "@solana/web3.js";
import { loadPluginConfig } from "../config.js";
import {
  buildSettleCallInstruction,
  decodeAgentVault,
  decodeProtocolConfig,
  decodeToolRegistry,
  deriveConfigPda,
  deriveToolPda,
  deriveVaultPda,
  encodeSettleCallData,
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

test("Solana PDAs, Anchor Borsh decoders, and settle_call instruction layout match lib.rs", () => {
  const programId = Keypair.generate().publicKey;
  const admin = Keypair.generate().publicKey;
  const treasury = Keypair.generate().publicKey;
  const provider = Keypair.generate().publicKey;
  const owner = Keypair.generate().publicKey;
  const delegate = Keypair.generate().publicKey;

  const [configPda] = deriveConfigPda(programId);
  const [toolPda] = deriveToolPda(programId, "firecrawl_scrape");
  const [vaultPda] = deriveVaultPda(programId, owner);
  assert.ok(PublicKey.isOnCurve(configPda.toBuffer()) === false);
  assert.ok(toolPda.toBase58().length >= 32);
  assert.ok(vaultPda.toBase58().length >= 32);

  // ProtocolConfig binary layout
  const feeBuf = Buffer.alloc(2);
  feeBuf.writeUInt16LE(500, 0);
  const configBuf = Buffer.concat([
    Buffer.alloc(8),
    admin.toBuffer(),
    treasury.toBuffer(),
    feeBuf,
    encodeU64(42),
    encodeU64(100_000_000),
    Buffer.from([254]),
  ]);
  const decodedConfig = decodeProtocolConfig(configBuf, configPda.toBase58());
  assert.equal(decodedConfig.admin.toBase58(), admin.toBase58());
  assert.equal(decodedConfig.treasury.toBase58(), treasury.toBase58());
  assert.equal(decodedConfig.feeBps, 500);
  assert.equal(decodedConfig.totalCalls, 42);
  assert.equal(decodedConfig.totalVolumeLamports, 100_000_000);
  assert.equal(decodedConfig.bump, 254);

  // ToolRegistry binary layout
  const schemaHash = Buffer.alloc(32, 0xab);
  const toolBuf = Buffer.concat([
    Buffer.alloc(8),
    encodeString("firecrawl_scrape"),
    provider.toBuffer(),
    encodeU64(2_000_000),
    schemaHash,
    Buffer.from([1, 1]),
    encodeU64(9),
    Buffer.from([253]),
  ]);
  const decodedTool = decodeToolRegistry(toolBuf, toolPda.toBase58());
  assert.equal(decodedTool.slug, "firecrawl_scrape");
  assert.equal(decodedTool.provider.toBase58(), provider.toBase58());
  assert.equal(decodedTool.priceLamports, 2_000_000);
  assert.equal(decodedTool.verified, true);
  assert.equal(decodedTool.active, true);
  assert.equal(decodedTool.totalCalls, 9);
  assert.equal(decodedTool.bump, 253);

  // AgentVault binary layout
  const vaultBuf = Buffer.concat([
    Buffer.alloc(8),
    owner.toBuffer(),
    delegate.toBuffer(),
    encodeU64(50_000_000),
    encodeU64(5_000_000),
    encodeU64(6_000_000),
    encodeU64(3),
    Buffer.from([1, 252]),
  ]);
  const decodedVault = decodeAgentVault(vaultBuf, vaultPda.toBase58());
  assert.equal(decodedVault.owner.toBase58(), owner.toBase58());
  assert.equal(decodedVault.delegate.toBase58(), delegate.toBase58());
  assert.equal(decodedVault.balanceLamports, 50_000_000);
  assert.equal(decodedVault.maxPerCall, 5_000_000);
  assert.equal(decodedVault.totalSpent, 6_000_000);
  assert.equal(decodedVault.callCount, 3);
  assert.equal(decodedVault.active, true);

  // settle_call instruction layout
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
  assert.equal(ix.keys[0].isSigner, true);
  assert.equal(ix.keys[0].isWritable, false);
  assert.deepEqual(ix.data, encodeSettleCallData("vp_nonce_123"));
});

test("VenPayX402Client negotiates 402 -> delegate settle -> X-PAYMENT retry -> 200 OK and enforces max_per_call", async () => {
  const programId = Keypair.generate().publicKey.toBase58();
  const vaultOwner = Keypair.generate().publicKey.toBase58();
  const delegateKp = Keypair.generate();
  const nonce = "vp_test_nonce_001";
  const mockSig = "5xMockSolanaSignature1111111111111111111111111111111";

  let seenXPaymentHeader: string | undefined;
  let challengeAmount = 2_000_000;
  let challengeProgramId = programId;
  let challengeExpiresAt = new Date(Date.now() + 60_000).toISOString();

  const server = http.createServer((req, res) => {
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
            toolSlug: "firecrawl_scrape",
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
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          markdown: "# Solana",
          url: "https://solana.com",
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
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
      async getToolOnChain() {
        return null;
      },
      async settleCall(params) {
        settleCalls += 1;
        assert.equal(params.nonce, nonce);
        assert.equal(params.toolSlug, "firecrawl_scrape");
        assert.equal(params.expectedAmountLamports, 2_000_000);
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
      VENPAY_HARNESS: "antigravity",
    });

    const client = new VenPayX402Client({ config, settler: mockSettler });
    const result = await client.callPaidTool<{ markdown: string }>("firecrawl_scrape", {
      url: "https://solana.com",
    });

    assert.equal(settleCalls, 1);
    assert.equal(result.data.markdown, "# Solana");
    assert.equal(result.payment?.signature, mockSig);
    assert.ok(seenXPaymentHeader);
    const parsedPayment = JSON.parse(seenXPaymentHeader);
    assert.equal(parsedPayment.signature, mockSig);
    assert.equal(parsedPayment.nonce, nonce);
    assert.equal(parsedPayment.vaultOwner, vaultOwner);
    assert.equal(parsedPayment.mode, "vault_settle");

    // Negative check 1: cap exceeded
    challengeAmount = 9_000_000;
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /Local guardrail blocked payment/
    );
    assert.equal(settleCalls, 1);

    // Negative check 2: program mismatch
    challengeAmount = 2_000_000;
    challengeProgramId = Keypair.generate().publicKey.toBase58();
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /Program ID mismatch/
    );

    // Negative check 3: expired challenge
    challengeProgramId = programId;
    challengeExpiresAt = new Date(Date.now() - 10_000).toISOString();
    await assert.rejects(
      () => client.callPaidTool("firecrawl_scrape", { url: "https://solana.com" }),
      /already expired/
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("stdio MCP server performs clean JSON-RPC initialize + tools/list without stdout pollution", async () => {
  const cliPath = path.resolve(import.meta.dirname, "../cli.js");
  const child = spawn(process.execPath, [cliPath], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      VENPAY_GATEWAY_URL: "http://127.0.0.1:3000",
      VENPAY_HARNESS: "antigravity",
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
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "venpay-test-harness", version: "0.1.0" },
        },
      }) + "\n"
    );

    const initReply = await waitForId(1);
    assert.ok(initReply.result, "Expected initialize result");

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }) + "\n"
    );

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {},
      }) + "\n"
    );

    const listReply = (await waitForId(2)) as {
      result?: { tools?: Array<{ name: string }> };
    };
    const toolNames = (listReply.result?.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      "venpay_discover_tools",
      "venpay_elevenlabs_tts",
      "venpay_firecrawl_scrape",
      "venpay_solana_audit",
      "venpay_vault_status",
    ]);

    // Every line on stdout must parse cleanly as JSON-RPC 2.0
    assert.ok(stdoutLines.length >= 2);
    for (const line of stdoutLines) {
      const parsed = JSON.parse(line) as { jsonrpc?: string };
      assert.equal(parsed.jsonrpc, "2.0");
    }
    assert.ok(stderrBuffer.includes("[venpay-mcp]"), "Diagnostics must go to stderr");
  } finally {
    child.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      child.once("exit", () => resolve());
      setTimeout(resolve, 1_000);
    });
  }
});
