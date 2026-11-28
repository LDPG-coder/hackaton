#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DEFAULT_BASE_URL = "http://127.0.0.1:3000";
const DEFAULT_PROGRAM_ID = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";
const DEFAULT_RPC_URL = "https://api.devnet.solana.com";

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

function collectFiles(dirPath, exts, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === "dist" ||
      entry.name === ".git" ||
      entry.name === ".venpay" ||
      entry.name === "target"
    ) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, exts, results);
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function checkZeroZeroZeroZeroBindings() {
  console.log("[harness] 1/3 Checking repo for zero 0.0.0.0 local server/test bindings...");
  const files = collectFiles(REPO_ROOT, [
    ".json",
    ".mjs",
    ".cjs",
    ".js",
    ".ts",
    ".tsx",
    ".md",
    ".example",
  ]);
  const allowedSsrfFiles = new Set([
    path.normalize("AGENTS.md"),
    path.normalize("apps/web/src/lib/providers/ssrf.ts"),
    path.normalize("apps/web/src/lib/providers/providers.test.ts"),
    path.normalize("scripts/verify-harnesses.mjs"),
  ]);

  const violations = [];
  for (const filePath of files) {
    const rel = path.relative(REPO_ROOT, filePath);
    if (allowedSsrfFiles.has(path.normalize(rel))) continue;
    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (line.includes("0.0.0.0")) {
        violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  assert.equal(
    violations.length,
    0,
    `Found forbidden 0.0.0.0 references:\n${violations.join("\n")}`
  );
  console.log("[harness]   OK — zero 0.0.0.0 server/config/test bindings.");
}

function checkHarnessManifests() {
  console.log("[harness] 2/3 Validating plugin manifests & paths...");
  const cliDistPath = path.join(REPO_ROOT, "packages/mcp-plugin/dist/cli.js");
  assert.ok(fs.existsSync(cliDistPath), "Missing packages/mcp-plugin/dist/cli.js");

  // Antigravity
  const agDir = path.join(REPO_ROOT, "plugins/antigravity");
  const agPlugin = JSON.parse(fs.readFileSync(path.join(agDir, "plugin.json"), "utf8"));
  assert.equal(agPlugin.name, "venpay");
  assert.ok(agPlugin.displayName);
  assert.ok(Array.isArray(agPlugin.suggestedPrompts) && agPlugin.suggestedPrompts.length > 0);
  const logoPath = path.join(agDir, agPlugin.logo);
  assert.ok(fs.existsSync(logoPath), `Missing logo at ${logoPath}`);
  assert.ok(fs.readFileSync(logoPath, "utf8").includes("<svg"), "logo.svg must contain <svg");

  const skillPath = path.join(agDir, "skills/venpay/SKILL.md");
  assert.ok(fs.existsSync(skillPath), `Missing ${skillPath}`);
  const skillText = fs.readFileSync(skillPath, "utf8");
  assert.ok(skillText.includes("name: venpay"), "SKILL.md missing frontmatter name: venpay");
  assert.ok(skillText.includes("venpay_vault_status"));
  assert.ok(skillText.includes("venpay_discover_tools"));

  const agMcp = JSON.parse(fs.readFileSync(path.join(agDir, "mcp_config.json"), "utf8"));
  const agServer = agMcp?.mcpServers?.["venpay-wallet"];
  assert.ok(agServer, "antigravity mcp_config.json missing mcpServers.venpay-wallet");
  assert.equal(agServer.command, "node");
  assert.deepEqual(agServer.args, ["packages/mcp-plugin/dist/cli.js"]);
  assert.equal(agServer.env?.VENPAY_GATEWAY_URL, "http://127.0.0.1:3000");
  assert.equal(agServer.env?.VENPAY_HARNESS, "antigravity");

  // OpenCode
  const ocConfig = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "plugins/opencode/opencode.json"), "utf8")
  );
  const ocServer = ocConfig?.mcp?.["venpay-wallet"];
  assert.ok(ocServer, "plugins/opencode/opencode.json missing mcp.venpay-wallet");
  assert.equal(ocServer.type, "local");
  assert.deepEqual(ocServer.command, ["node", "packages/mcp-plugin/dist/cli.js"]);
  assert.equal(ocServer.enabled, true);
  assert.equal(ocServer.environment?.VENPAY_HARNESS, "opencode");

  // Claude / Cursor
  const ccConfig = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "plugins/claude-cursor/.mcp.json"), "utf8")
  );
  const ccServer = ccConfig?.mcpServers?.["venpay-wallet"];
  assert.ok(ccServer, "plugins/claude-cursor/.mcp.json missing mcpServers.venpay-wallet");
  assert.equal(ccServer.command, "node");
  assert.deepEqual(ccServer.args, ["packages/mcp-plugin/dist/cli.js"]);
  assert.equal(ccServer.env?.VENPAY_GATEWAY_URL, "http://127.0.0.1:3000");
  assert.equal(ccServer.env?.VENPAY_HARNESS, "claude");

  console.log("[harness]   OK — Antigravity, OpenCode, and Claude/Cursor manifests valid.");
}

async function isGatewayHealthy(baseUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2_000);
    const res = await fetch(`${baseUrl}/api/x402/tools`, {
      method: "GET",
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    return res.ok;
  } catch {
    return false;
  }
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

async function maybeStartGateway(baseUrl, envLocal) {
  if (await isGatewayHealthy(baseUrl)) return null;
  const parsed = new URL(baseUrl);
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    return null;
  }
  const webDir = path.join(REPO_ROOT, "apps/web");
  if (!fs.existsSync(path.join(webDir, ".next"))) {
    return null;
  }
  const port = parsed.port || "3000";
  const nextBin = path.join(webDir, "node_modules/next/dist/bin/next");
  const child = spawn(
    process.execPath,
    [nextBin, "start", "-H", "127.0.0.1", "-p", port],
    {
      cwd: webDir,
      env: { ...envLocal, ...process.env, PORT: port, HOSTNAME: "127.0.0.1" },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      await stopChildProcess(child);
      return null;
    }
    if (await isGatewayHealthy(baseUrl)) return child;
    await sleep(500);
  }
  await stopChildProcess(child);
  return null;
}

async function checkStdioMcpServer(envLocal) {
  console.log("[harness] 3/3 Spawning packages/mcp-plugin/dist/cli.js over stdio JSON-RPC...");
  const baseUrl = (
    process.env.VENPAY_E2E_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const rpcUrl =
    process.env.VENPAY_SOLANA_RPC_URL?.trim() ||
    envLocal.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
    DEFAULT_RPC_URL;
  const programId =
    process.env.VENPAY_PROGRAM_ID?.trim() ||
    envLocal.NEXT_PUBLIC_VENPAY_PROGRAM_ID?.trim() ||
    DEFAULT_PROGRAM_ID;

  const ownerPath = path.join(REPO_ROOT, ".venpay/e2e-owner.json");
  const delegatePath = path.join(REPO_ROOT, ".venpay/e2e-delegate.json");

  let vaultOwnerPubkey = "";
  let delegateConfigured = false;
  if (fs.existsSync(ownerPath) && fs.existsSync(delegatePath)) {
    const { createRequire } = await import("node:module");
    const req = createRequire(path.join(REPO_ROOT, "packages/mcp-plugin/package.json"));
    const { Keypair } = req("@solana/web3.js");
    const ownerArr = JSON.parse(fs.readFileSync(ownerPath, "utf8"));
    vaultOwnerPubkey = Keypair.fromSecretKey(Uint8Array.from(ownerArr)).publicKey.toBase58();
    delegateConfigured = true;
  }

  let gatewayChild = null;
  let cliChild = null;

  try {
    gatewayChild = await maybeStartGateway(baseUrl, envLocal);
    const gatewayUp = await isGatewayHealthy(baseUrl);

    const cliPath = path.join(REPO_ROOT, "packages/mcp-plugin/dist/cli.js");
    cliChild = spawn(process.execPath, [cliPath], {
      cwd: REPO_ROOT,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        VENPAY_GATEWAY_URL: baseUrl,
        VENPAY_SOLANA_RPC_URL: rpcUrl,
        VENPAY_PROGRAM_ID: programId,
        VENPAY_VAULT_OWNER: vaultOwnerPubkey,
        VENPAY_DELEGATE_KEYPAIR_PATH: delegateConfigured ? delegatePath : "",
        VENPAY_MAX_PER_CALL_LAMPORTS: "10000000",
        VENPAY_HARNESS: "antigravity",
      },
    });

    const stdoutLines = [];
    let stdoutBuf = "";
    let stderrBuf = "";
    const responses = new Map();
    const waiters = new Map();

    cliChild.stdout.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split("\n");
      stdoutBuf = lines.pop() ?? "";
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        stdoutLines.push(line);
        let parsed;
        try {
          parsed = JSON.parse(line);
        } catch (err) {
          throw new Error(`Non-JSON line written to stdout: "${line}" (${err})`);
        }
        assert.equal(parsed.jsonrpc, "2.0", `Invalid jsonrpc field in line: ${line}`);
        if (typeof parsed.id === "number") {
          responses.set(parsed.id, parsed);
          const resolve = waiters.get(parsed.id);
          if (resolve) {
            waiters.delete(parsed.id);
            resolve(parsed);
          }
        }
      }
    });

    cliChild.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
    });

    const send = (payload) => {
      cliChild.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...payload }) + "\n");
    };

    const waitForId = (id, timeoutMs = 20_000) => {
      if (responses.has(id)) return Promise.resolve(responses.get(id));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiters.delete(id);
          reject(new Error(`Timed out waiting for JSON-RPC id=${id}.\nstderr=${stderrBuf}`));
        }, timeoutMs);
        waiters.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
      });
    };

    send({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "venpay-harness-verifier", version: "0.1.0" },
      },
    });
    const initRes = await waitForId(1);
    assert.ok(initRes.result?.serverInfo?.name === "venpay-wallet");

    send({ method: "notifications/initialized" });

    send({ id: 2, method: "tools/list", params: {} });
    const listRes = await waitForId(2);
    const toolNames = (listRes.result?.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      "venpay_discover_tools",
      "venpay_elevenlabs_tts",
      "venpay_firecrawl_scrape",
      "venpay_solana_audit",
      "venpay_vault_status",
    ]);

    send({
      id: 3,
      method: "tools/call",
      params: { name: "venpay_discover_tools", arguments: {} },
    });
    const discoverRes = await waitForId(3);
    const discoverData = JSON.parse(discoverRes.result?.content?.[0]?.text ?? "{}");
    assert.equal(discoverData.tools?.length, 3);
    console.log(
      `[harness]   venpay_discover_tools source=${discoverData.source}, tools=${discoverData.tools.length}`
    );

    send({
      id: 4,
      method: "tools/call",
      params: { name: "venpay_vault_status", arguments: {} },
    });
    const vaultRes = await waitForId(4);
    const vaultData = JSON.parse(vaultRes.result?.content?.[0]?.text ?? "{}");
    console.log(
      `[harness]   venpay_vault_status configured=${vaultData.configured}, vaultFoundOnChain=${vaultData.vaultFoundOnChain}, balanceLamports=${vaultData.balanceLamports ?? 0}, delegateSolBalance=${vaultData.delegateSolBalance ?? 0}`
    );

    if (
      gatewayUp &&
      vaultData.vaultFoundOnChain &&
      vaultData.active &&
      (vaultData.balanceLamports ?? 0) >= 1_000_000 &&
      (vaultData.delegateSolBalance ?? 0) >= 0.001
    ) {
      console.log("[harness]   Vault funded & gateway up: running live venpay_solana_audit via stdio MCP...");
      send({
        id: 5,
        method: "tools/call",
        params: {
          name: "venpay_solana_audit",
          arguments: { address: programId, network: "devnet" },
        },
      });
      const auditRes = await waitForId(5, 45_000);
      assert.notEqual(
        auditRes.result?.isError,
        true,
        `venpay_solana_audit returned error: ${auditRes.result?.content?.[0]?.text}`
      );
      const auditData = JSON.parse(auditRes.result?.content?.[0]?.text ?? "{}");
      assert.equal(auditData.settled, true);
      assert.ok(auditData.payment?.signature);
      assert.equal(auditData.result?.output?.existsOnChain, true);
      console.log(
        `[harness]   Live stdio venpay_solana_audit passed! tx=${auditData.payment.signature}`
      );
    } else {
      console.log(
        "[harness]   Skipping live paid MCP tool call (vault not yet funded on Devnet or gateway offline)."
      );
    }

    assert.ok(stdoutLines.length >= 4, "Expected at least 4 JSON-RPC responses on stdout");
    assert.ok(stderrBuf.includes("[venpay-mcp]"), "Expected logs strictly on stderr");
    console.log(`[harness]   OK — ${stdoutLines.length} pure JSON-RPC stdout lines, logs isolated to stderr.`);
  } finally {
    await stopChildProcess(cliChild);
    await stopChildProcess(gatewayChild);
  }
}

async function main() {
  const envLocal = parseDotEnvFile(path.join(REPO_ROOT, "apps/web/.env.local"));
  checkZeroZeroZeroZeroBindings();
  checkHarnessManifests();
  await checkStdioMcpServer(envLocal);
  console.log("\n[harness] ALL HARNESS CHECKS PASSED.");
}

main().catch((err) => {
  console.error(`\n[harness] FAILED: ${err instanceof Error ? err.stack || err.message : String(err)}`);
  process.exit(1);
});
