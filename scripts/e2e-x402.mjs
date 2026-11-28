#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const requireFromPlugin = createRequire(
  path.join(REPO_ROOT, "packages/mcp-plugin/package.json")
);
const {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} = requireFromPlugin("@solana/web3.js");

const solanaVaultMod = await import(
  pathToFileURL(path.join(REPO_ROOT, "packages/mcp-plugin/dist/solana-vault.js")).href
);
const {
  SolanaVaultClient,
  decodeAgentVault,
  deriveVaultPda,
  formatSolanaTxExplorerUrl,
} = solanaVaultMod;

const DEFAULT_BASE_URL = "http://127.0.0.1:3000";
const DEFAULT_PROGRAM_ID = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";
const DEFAULT_RPC_URL = "https://api.devnet.solana.com";

const MIN_OWNER_LAMPORTS = 25_000_000; // 0.025 SOL
const TARGET_OWNER_LAMPORTS = 30_000_000; // 0.03 SOL
const TARGET_VAULT_LAMPORTS = 12_000_000; // covers 2M + 5M + 1M + spare
const MIN_VAULT_LAMPORTS = 10_000_000;
const MIN_MAX_PER_CALL = 10_000_000;
const MIN_DELEGATE_LAMPORTS = 2_000_000;
const TARGET_DELEGATE_LAMPORTS = 2_500_000;

const IX_CREATE_VAULT = Uint8Array.from([29, 237, 247, 208, 193, 82, 54, 135]);
const IX_UPDATE_VAULT = Uint8Array.from([67, 229, 185, 188, 226, 11, 210, 60]);
const IX_DEPOSIT_VAULT = Uint8Array.from([126, 224, 21, 255, 228, 53, 117, 33]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseDotEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

function parseKeypairSecret(raw, label) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    const arr = JSON.parse(trimmed);
    if (
      !Array.isArray(arr) ||
      arr.length !== 64 ||
      !arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
    ) {
      throw new Error(`${label} must be a 64-byte JSON array`);
    }
    return Keypair.fromSecretKey(Uint8Array.from(arr));
  }
  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.length === 64) {
    return Keypair.fromSecretKey(new Uint8Array(decoded));
  }
  throw new Error(`${label} must be a 64-byte JSON array or base64 secret`);
}

function loadOrCreateKeypair(envValue, filePath, label) {
  if (envValue && envValue.trim()) {
    return parseKeypairSecret(envValue, label);
  }
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, "utf8");
    return parseKeypairSecret(raw, filePath);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const kp = Keypair.generate();
  fs.writeFileSync(filePath, JSON.stringify(Array.from(kp.secretKey)) + "\n", "utf8");
  return kp;
}

function writeU64LE(value) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(value), 0);
  return buf;
}

function buildCreateVaultIx(programId, owner, delegate, maxPerCallLamports) {
  const [vaultPda] = deriveVaultPda(programId, owner);
  const data = Buffer.concat([
    Buffer.from(IX_CREATE_VAULT),
    delegate.toBuffer(),
    writeU64LE(maxPerCallLamports),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

function buildUpdateVaultIx(programId, owner, delegate, maxPerCallLamports, active) {
  const [vaultPda] = deriveVaultPda(programId, owner);
  const data = Buffer.concat([
    Buffer.from(IX_UPDATE_VAULT),
    delegate.toBuffer(),
    writeU64LE(maxPerCallLamports),
    Buffer.from([active ? 1 : 0]),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: false },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
    ],
    data,
  });
}

function buildDepositVaultIx(programId, depositor, vaultOwner, amountLamports) {
  const [vaultPda] = deriveVaultPda(programId, vaultOwner);
  const data = Buffer.concat([
    Buffer.from(IX_DEPOSIT_VAULT),
    writeU64LE(amountLamports),
  ]);
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: depositor, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

async function isGatewayHealthy(baseUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2_500);
    const res = await fetch(`${baseUrl}/api/x402/tools`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    return res.ok;
  } catch {
    return false;
  }
}

async function startLocalGateway(baseUrl, envLocal) {
  const parsed = new URL(baseUrl);
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    throw new Error(
      `Refusing to auto-start local server for non-local host "${parsed.hostname}" (must be 127.0.0.1).`
    );
  }
  const port = parsed.port || "3000";
  const webDir = path.join(REPO_ROOT, "apps/web");
  const nextDir = path.join(webDir, ".next");
  if (!fs.existsSync(nextDir)) {
    throw new Error(
      `apps/web/.next not found. Run "pnpm --filter web build" first or start the server manually.`
    );
  }

  const nextBin = path.join(webDir, "node_modules/next/dist/bin/next");
  const childEnv = {
    ...envLocal,
    ...process.env,
    PORT: port,
    HOSTNAME: "127.0.0.1",
  };

  console.log(`[e2e] Starting apps/web on http://127.0.0.1:${port} ...`);
  const child = spawn(
    process.execPath,
    [nextBin, "start", "-H", "127.0.0.1", "-p", port],
    {
      cwd: webDir,
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let startupLogs = "";
  child.stdout.on("data", (chunk) => {
    if (startupLogs.length < 4000) startupLogs += chunk.toString("utf8");
  });
  child.stderr.on("data", (chunk) => {
    if (startupLogs.length < 4000) startupLogs += chunk.toString("utf8");
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Local apps/web exited early with code ${child.exitCode}.\n${startupLogs}`
      );
    }
    if (await isGatewayHealthy(baseUrl)) {
      console.log(`[e2e] Local apps/web is listening on ${baseUrl}`);
      return child;
    }
    await sleep(500);
  }

  await stopChildProcess(child);
  throw new Error(`Timed out waiting for apps/web on ${baseUrl}.\n${startupLogs}`);
}

async function stopChildProcess(child) {
  if (!child || child.exitCode !== null) return;
  try {
    child.kill("SIGTERM");
  } catch {
    // ignore
  }
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    sleep(2_000),
  ]);
  if (child.exitCode === null) {
    if (process.platform === "win32" && child.pid) {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
    }
  }
}

async function ensureOwnerFunded(connection, ownerKp, envLocal) {
  let balance = await connection.getBalance(ownerKp.publicKey, "confirmed");
  if (balance >= MIN_OWNER_LAMPORTS) {
    return balance;
  }

  const funderRaw =
    process.env.VENPAY_E2E_FUNDER_SECRET_KEY?.trim() ||
    process.env.VENPAY_DEMO_FAUCET_SECRET_KEY?.trim() ||
    envLocal.VENPAY_DEMO_FAUCET_SECRET_KEY?.trim();

  if (funderRaw) {
    try {
      const funderKp = parseKeypairSecret(funderRaw, "VENPAY_E2E_FUNDER_SECRET_KEY");
      const funderBal = await connection.getBalance(funderKp.publicKey, "confirmed");
      const needed = TARGET_OWNER_LAMPORTS - balance;
      if (funderBal >= needed + 50_000) {
        console.log(
          `[e2e] Funding owner ${ownerKp.publicKey.toBase58()} (${needed} lamports) from configured funder...`
        );
        const tx = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: funderKp.publicKey,
            toPubkey: ownerKp.publicKey,
            lamports: needed,
          })
        );
        const sig = await sendAndConfirmTransaction(connection, tx, [funderKp], {
          commitment: "confirmed",
        });
        console.log(`[e2e] Funder transfer confirmed: ${formatSolanaTxExplorerUrl(sig)}`);
        balance = await connection.getBalance(ownerKp.publicKey, "confirmed");
        if (balance >= MIN_OWNER_LAMPORTS) return balance;
      }
    } catch (err) {
      console.warn(
        `[e2e] Funder transfer failed (${err instanceof Error ? err.message : String(err)}); falling back to Devnet airdrop.`
      );
    }
  }

  const airdropAttempts = [1_000_000_000, 500_000_000, 500_000_000];
  let lastAirdropError = "";
  for (let i = 0; i < airdropAttempts.length; i += 1) {
    const amount = airdropAttempts[i];
    try {
      console.log(
        `[e2e] Requesting Devnet airdrop (${amount / LAMPORTS_PER_SOL} SOL) attempt ${i + 1}/${airdropAttempts.length} ...`
      );
      const sig = await connection.requestAirdrop(ownerKp.publicKey, amount);
      const latest = await connection.getLatestBlockhash("confirmed");
      await connection.confirmTransaction(
        { signature: sig, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
        "confirmed"
      );
      balance = await connection.getBalance(ownerKp.publicKey, "confirmed");
      if (balance >= MIN_OWNER_LAMPORTS) {
        console.log(`[e2e] Airdrop confirmed: ${formatSolanaTxExplorerUrl(sig)}`);
        return balance;
      }
    } catch (err) {
      lastAirdropError = err instanceof Error ? err.message : String(err);
      console.warn(`[e2e] Airdrop attempt ${i + 1} failed: ${lastAirdropError}`);
      if (lastAirdropError.includes("410")) {
        break;
      }
      if (i < airdropAttempts.length - 1) {
        await sleep(2_000 * (i + 1));
      }
    }
  }

  const err = new Error(
    [
      "FUNDING_REQUIRED",
      `Owner wallet ${ownerKp.publicKey.toBase58()} has ${balance} lamports (${(balance / LAMPORTS_PER_SOL).toFixed(6)} SOL), needs at least 0.025 SOL.`,
      `Send 0.03 SOL on Solana Devnet to: ${ownerKp.publicKey.toBase58()}`,
      `Last Devnet faucet error: ${lastAirdropError || "insufficient balance"}`,
    ].join("\n")
  );
  err.code = "FUNDING_REQUIRED";
  throw err;
}

async function ensureVaultAndDelegateReady(connection, programId, ownerKp, delegateKp, envLocal) {
  const [vaultPda] = deriveVaultPda(programId, ownerKp.publicKey);
  const [vaultInfoPre, delegateBalPre] = await Promise.all([
    connection.getAccountInfo(vaultPda, "confirmed"),
    connection.getBalance(delegateKp.publicKey, "confirmed"),
  ]);

  let existingVault = vaultInfoPre ? decodeAgentVault(Buffer.from(vaultInfoPre.data), vaultPda.toBase58()) : null;
  const vaultAlreadyReady =
    existingVault !== null &&
    existingVault.active &&
    existingVault.delegate.equals(delegateKp.publicKey) &&
    existingVault.maxPerCall >= MIN_MAX_PER_CALL &&
    existingVault.balanceLamports >= MIN_VAULT_LAMPORTS &&
    delegateBalPre >= MIN_DELEGATE_LAMPORTS;

  if (vaultAlreadyReady) {
    console.log(
      `[e2e] Existing AgentVault ${vaultPda.toBase58()} already ready (balance=${existingVault.balanceLamports} lamports, delegateBal=${delegateBalPre}).`
    );
    return vaultPda;
  }

  // Ensure owner has >= 25_000_000 lamports (or enough to cover missing vault/delegate top-ups)
  await ensureOwnerFunded(connection, ownerKp, envLocal);

  if (!existingVault) {
    console.log(`[e2e] Creating AgentVault PDA ${vaultPda.toBase58()} ...`);
    const createTx = new Transaction().add(
      buildCreateVaultIx(programId, ownerKp.publicKey, delegateKp.publicKey, MIN_MAX_PER_CALL)
    );
    const sig = await sendAndConfirmTransaction(connection, createTx, [ownerKp], {
      commitment: "confirmed",
    });
    console.log(`[e2e] create_vault confirmed: ${formatSolanaTxExplorerUrl(sig)}`);
    const info = await connection.getAccountInfo(vaultPda, "confirmed");
    assert(info, "AgentVault PDA missing immediately after create_vault");
    existingVault = decodeAgentVault(Buffer.from(info.data), vaultPda.toBase58());
  } else if (
    !existingVault.delegate.equals(delegateKp.publicKey) ||
    existingVault.maxPerCall < MIN_MAX_PER_CALL ||
    !existingVault.active
  ) {
    console.log(`[e2e] Updating AgentVault PDA ${vaultPda.toBase58()} ...`);
    const nextMax = Math.max(existingVault.maxPerCall, MIN_MAX_PER_CALL);
    const updateTx = new Transaction().add(
      buildUpdateVaultIx(programId, ownerKp.publicKey, delegateKp.publicKey, nextMax, true)
    );
    const sig = await sendAndConfirmTransaction(connection, updateTx, [ownerKp], {
      commitment: "confirmed",
    });
    console.log(`[e2e] update_vault confirmed: ${formatSolanaTxExplorerUrl(sig)}`);
  }

  if (existingVault.balanceLamports < MIN_VAULT_LAMPORTS) {
    const depositAmount = TARGET_VAULT_LAMPORTS - existingVault.balanceLamports;
    console.log(`[e2e] Depositing ${depositAmount} lamports into AgentVault ...`);
    const depositTx = new Transaction().add(
      buildDepositVaultIx(programId, ownerKp.publicKey, ownerKp.publicKey, depositAmount)
    );
    const sig = await sendAndConfirmTransaction(connection, depositTx, [ownerKp], {
      commitment: "confirmed",
    });
    console.log(`[e2e] deposit_vault confirmed: ${formatSolanaTxExplorerUrl(sig)}`);
  }

  const delegateBal = await connection.getBalance(delegateKp.publicKey, "confirmed");
  if (delegateBal < MIN_DELEGATE_LAMPORTS) {
    const topUp = TARGET_DELEGATE_LAMPORTS - delegateBal;
    console.log(
      `[e2e] Funding scoped delegate ${delegateKp.publicKey.toBase58()} with ${topUp} lamports for tx fees ...`
    );
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: ownerKp.publicKey,
        toPubkey: delegateKp.publicKey,
        lamports: topUp,
      })
    );
    const sig = await sendAndConfirmTransaction(connection, tx, [ownerKp], {
      commitment: "confirmed",
    });
    console.log(`[e2e] Delegate fee top-up confirmed: ${formatSolanaTxExplorerUrl(sig)}`);
  }

  return vaultPda;
}

async function postToolJson(baseUrl, slug, payload, extraHeaders = {}) {
  const res = await fetch(`${baseUrl}/api/x402/tools/${slug}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-VENPAY-HARNESS": "other",
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { rawText: text };
  }
  return { status: res.status, headers: res.headers, body: json };
}

async function runPaidToolFlow({
  baseUrl,
  programId,
  vaultOwnerPubkey,
  delegateKp,
  vaultClient,
  slug,
  payload,
  validateOutput,
}) {
  console.log(`\n[e2e] Testing ${slug}: requesting x402 402 challenge ...`);
  const challengeRes = await postToolJson(baseUrl, slug, payload);
  assert.equal(
    challengeRes.status,
    402,
    `Expected HTTP 402 for ${slug}, got ${challengeRes.status}: ${JSON.stringify(challengeRes.body)}`
  );
  assert.equal(
    challengeRes.headers.get("x-payment-required"),
    "solana-devnet",
    `Missing X-PAYMENT-REQUIRED: solana-devnet header on ${slug}`
  );
  const challenge = challengeRes.body;
  assert.equal(challenge.toolSlug, slug);
  assert.equal(challenge.programId, programId.toBase58());
  assert.ok(challenge.nonce, `Missing nonce on ${slug} 402 challenge`);
  assert.ok(challenge.amountLamports > 0, `Invalid amountLamports on ${slug}`);

  console.log(
    `[e2e] ${slug}: received 402 challenge nonce=${challenge.nonce} amount=${challenge.amountLamports} lamports. Settling on Devnet with scoped delegate ...`
  );

  const settlement = await vaultClient.settleCall({
    programId: challenge.programId,
    toolSlug: slug,
    nonce: challenge.nonce,
    vaultOwner: vaultOwnerPubkey,
    delegateKeypair: delegateKp,
    expectedAmountLamports: challenge.amountLamports,
  });
  console.log(`[e2e] ${slug}: settle_call confirmed -> ${settlement.explorerUrl}`);

  const xPayment = JSON.stringify({
    signature: settlement.signature,
    nonce: challenge.nonce,
    vaultOwner: vaultOwnerPubkey,
    mode: "vault_settle",
    harness: "other",
  });

  const paidRes = await postToolJson(baseUrl, slug, payload, {
    "X-PAYMENT": xPayment,
  });
  assert.equal(
    paidRes.status,
    200,
    `Expected HTTP 200 after settlement for ${slug}, got ${paidRes.status}: ${JSON.stringify(paidRes.body)}`
  );
  assert.equal(paidRes.body?.ok, true, `${slug} response ok !== true`);
  assert.equal(paidRes.body?.tool, slug);
  assert.equal(paidRes.body?.payment?.signature, settlement.signature);
  assert.equal(paidRes.body?.payment?.nonce, challenge.nonce);
  validateOutput(paidRes.body?.output);

  console.log(
    `[e2e] ${slug}: 200 OK verified (latencyMs=${paidRes.body?.latencyMs}, cached=${paidRes.body?.cached}).`
  );

  return {
    slug,
    nonce: challenge.nonce,
    txSignature: settlement.signature,
    explorerUrl: settlement.explorerUrl,
    amountLamports: challenge.amountLamports,
    payload,
  };
}

async function main() {
  const envLocal = parseDotEnvFile(path.join(REPO_ROOT, "apps/web/.env.local"));
  const baseUrl = (
    process.env.VENPAY_E2E_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const rpcUrl =
    process.env.VENPAY_SOLANA_RPC_URL?.trim() ||
    envLocal.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
    DEFAULT_RPC_URL;
  const programIdStr =
    process.env.VENPAY_PROGRAM_ID?.trim() ||
    envLocal.NEXT_PUBLIC_VENPAY_PROGRAM_ID?.trim() ||
    DEFAULT_PROGRAM_ID;
  const programId = new PublicKey(programIdStr);

  const ownerKp = loadOrCreateKeypair(
    process.env.VENPAY_E2E_OWNER_SECRET_KEY,
    path.join(REPO_ROOT, ".venpay/e2e-owner.json"),
    "VENPAY_E2E_OWNER_SECRET_KEY"
  );
  const delegateKp = loadOrCreateKeypair(
    process.env.VENPAY_E2E_DELEGATE_SECRET_KEY,
    path.join(REPO_ROOT, ".venpay/e2e-delegate.json"),
    "VENPAY_E2E_DELEGATE_SECRET_KEY"
  );
  const ownerPubkey = ownerKp.publicKey.toBase58();
  const delegatePubkey = delegateKp.publicKey.toBase58();

  console.log(`[e2e] Gateway target: ${baseUrl}`);
  console.log(`[e2e] Solana Devnet RPC: ${rpcUrl}`);
  console.log(`[e2e] Program ID: ${programId.toBase58()}`);
  console.log(`[e2e] Owner pubkey: ${ownerPubkey}`);
  console.log(`[e2e] Scoped delegate pubkey: ${delegatePubkey}`);

  let spawnedServer = null;
  try {
    const alreadyRunning = await isGatewayHealthy(baseUrl);
    if (!alreadyRunning) {
      spawnedServer = await startLocalGateway(baseUrl, envLocal);
    } else {
      console.log(`[e2e] Using already-running gateway at ${baseUrl}`);
    }

    const connection = new Connection(rpcUrl, "confirmed");
    const vaultPda = await ensureVaultAndDelegateReady(
      connection,
      programId,
      ownerKp,
      delegateKp,
      envLocal
    );
    console.log(`[e2e] AgentVault PDA ready: ${vaultPda.toBase58()}`);

    const vaultClient = new SolanaVaultClient(connection);
    const settledCalls = [];

    settledCalls.push(
      await runPaidToolFlow({
        baseUrl,
        programId,
        vaultOwnerPubkey: ownerPubkey,
        delegateKp,
        vaultClient,
        slug: "firecrawl_scrape",
        payload: { url: "https://solana.com", formats: ["markdown"] },
        validateOutput: (output) => {
          assert.equal(typeof output?.markdown, "string");
          assert.ok(
            output.markdown.trim().length > 0,
            "firecrawl_scrape output.markdown must be non-empty"
          );
        },
      })
    );

    settledCalls.push(
      await runPaidToolFlow({
        baseUrl,
        programId,
        vaultOwnerPubkey: ownerPubkey,
        delegateKp,
        vaultClient,
        slug: "elevenlabs_tts",
        payload: { text: "Ven&Pay live Devnet x402 verification." },
        validateOutput: (output) => {
          assert.equal(
            output?.mimeType,
            "audio/mpeg",
            `Expected audio/mpeg mimeType, got ${output?.mimeType}`
          );
          assert.ok(
            typeof output?.byteLength === "number" && output.byteLength > 0,
            "elevenlabs_tts output.byteLength must be > 0"
          );
        },
      })
    );

    settledCalls.push(
      await runPaidToolFlow({
        baseUrl,
        programId,
        vaultOwnerPubkey: ownerPubkey,
        delegateKp,
        vaultClient,
        slug: "solana_audit",
        payload: { address: programId.toBase58(), network: "devnet" },
        validateOutput: (output) => {
          assert.equal(
            output?.existsOnChain,
            true,
            "solana_audit output.existsOnChain must be true"
          );
        },
      })
    );

    // Replay protection checks (409 Conflict)
    const lastCall = settledCalls[settledCalls.length - 1];
    console.log(`\n[e2e] Testing 409 Conflict replay protection (1/2: reused nonce + txSignature)...`);
    const replaySameNonceRes = await postToolJson(
      baseUrl,
      lastCall.slug,
      lastCall.payload,
      {
        "X-PAYMENT": JSON.stringify({
          signature: lastCall.txSignature,
          nonce: lastCall.nonce,
          vaultOwner: ownerPubkey,
          mode: "vault_settle",
          harness: "other",
        }),
      }
    );
    assert.equal(
      replaySameNonceRes.status,
      409,
      `Expected 409 PAYMENT_REPLAY_DETECTED, got ${replaySameNonceRes.status}: ${JSON.stringify(replaySameNonceRes.body)}`
    );
    assert.equal(replaySameNonceRes.body?.error, "PAYMENT_REPLAY_DETECTED");
    console.log(`[e2e] Confirmed HTTP 409 PAYMENT_REPLAY_DETECTED.`);

    console.log(`[e2e] Testing 409 Conflict replay protection (2/2: fresh nonce + reused txSignature)...`);
    const freshChallengeRes = await postToolJson(baseUrl, lastCall.slug, lastCall.payload);
    assert.equal(freshChallengeRes.status, 402);
    const freshNonce = freshChallengeRes.body?.nonce;
    assert.ok(freshNonce && freshNonce !== lastCall.nonce, "Expected fresh nonce");

    const replaySigRes = await postToolJson(
      baseUrl,
      lastCall.slug,
      lastCall.payload,
      {
        "X-PAYMENT": JSON.stringify({
          signature: lastCall.txSignature,
          nonce: freshNonce,
          vaultOwner: ownerPubkey,
          mode: "vault_settle",
          harness: "other",
        }),
      }
    );
    assert.equal(
      replaySigRes.status,
      409,
      `Expected 409 SIGNATURE_REPLAY_DETECTED, got ${replaySigRes.status}: ${JSON.stringify(replaySigRes.body)}`
    );
    assert.equal(replaySigRes.body?.error, "SIGNATURE_REPLAY_DETECTED");
    console.log(`[e2e] Confirmed HTTP 409 SIGNATURE_REPLAY_DETECTED.`);

    // Supabase persistence verification
    console.log(`\n[e2e] Verifying Supabase receipt persistence via /api/analytics?wallet=${ownerPubkey} ...`);
    const analyticsRes = await fetch(
      `${baseUrl}/api/analytics?wallet=${encodeURIComponent(ownerPubkey)}`,
      { headers: { Accept: "application/json" } }
    );
    assert.equal(analyticsRes.status, 200, `Analytics returned ${analyticsRes.status}`);
    const analyticsBody = await analyticsRes.json();
    assert.equal(
      analyticsBody.backend,
      "supabase",
      `Expected backend === "supabase", got "${analyticsBody.backend}"`
    );
    const receiptSigs = new Set(
      (analyticsBody.receipts ?? []).map((r) => r.txSignature)
    );
    for (const call of settledCalls) {
      assert.ok(
        receiptSigs.has(call.txSignature),
        `Missing persisted Supabase receipt for ${call.slug} (${call.txSignature})`
      );
    }

    console.log(`\n[e2e] SUCCESS: Full Devnet x402 E2E passed!`);
    console.log(`[e2e] Analytics backend: ${analyticsBody.backend}`);
    console.log(`[e2e] Settled calls:`);
    for (const call of settledCalls) {
      console.log(`  - ${call.slug}: ${call.txSignature} (${call.explorerUrl})`);
    }
  } finally {
    await stopChildProcess(spawnedServer);
  }
}

main().catch((err) => {
  if (err && err.code === "FUNDING_REQUIRED") {
    console.error(`\n[e2e] ${err.message}`);
    process.exit(2);
  }
  console.error(`\n[e2e] FAILED: ${err instanceof Error ? err.stack || err.message : String(err)}`);
  process.exit(1);
});
