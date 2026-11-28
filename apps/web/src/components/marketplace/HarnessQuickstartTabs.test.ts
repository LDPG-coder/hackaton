import assert from "node:assert/strict";
import test from "node:test";
import {
  buildHarnessSetupPrompt,
  buildHarnessSnippets,
  resolveQuickstartGatewayUrl,
} from "./HarnessQuickstartTabs";

test("resolveQuickstartGatewayUrl prefers NEXT_PUBLIC_APP_URL and trims trailing slashes", () => {
  assert.equal(
    resolveQuickstartGatewayUrl("https://venpay.vercel.app///", "https://preview.vercel.app"),
    "https://venpay.vercel.app"
  );
});

test("resolveQuickstartGatewayUrl uses browser origin when NEXT_PUBLIC_APP_URL is unset or local on non-local host", () => {
  assert.equal(
    resolveQuickstartGatewayUrl(undefined, "https://venpay.vercel.app/"),
    "https://venpay.vercel.app"
  );
  assert.equal(
    resolveQuickstartGatewayUrl("http://127.0.0.1:3000", "https://venpay.vercel.app"),
    "https://venpay.vercel.app"
  );
  assert.equal(
    resolveQuickstartGatewayUrl("http://localhost:3000", "https://venpay.vercel.app"),
    "https://venpay.vercel.app"
  );
});

test("resolveQuickstartGatewayUrl falls back to http://127.0.0.1:3000 when both env and origin are unset", () => {
  assert.equal(resolveQuickstartGatewayUrl(undefined, undefined), "http://127.0.0.1:3000");
  assert.equal(resolveQuickstartGatewayUrl("   ", ""), "http://127.0.0.1:3000");
});

test("buildHarnessSnippets injects resolved production URL into Antigravity and Claude/Cursor configs", () => {
  const snippets = buildHarnessSnippets("https://venpay-demo.vercel.app/");
  const antigravity = snippets.find((s) => s.id === "antigravity");
  const claudeCursor = snippets.find((s) => s.id === "claude-cursor");
  const opencode = snippets.find((s) => s.id === "opencode");

  assert.ok(antigravity);
  assert.ok(claudeCursor);
  assert.ok(opencode);

  const agParsed = JSON.parse(antigravity.code);
  assert.equal(
    agParsed.mcpServers["venpay-wallet"].env.VENPAY_GATEWAY_URL,
    "https://venpay-demo.vercel.app"
  );
  assert.ok(!antigravity.code.includes("127.0.0.1"));

  const ccParsed = JSON.parse(claudeCursor.code);
  assert.equal(
    ccParsed.mcpServers["venpay-wallet"].env.VENPAY_GATEWAY_URL,
    "https://venpay-demo.vercel.app"
  );
  assert.ok(!claudeCursor.code.includes("127.0.0.1"));

  const ocParsed = JSON.parse(opencode.code);
  assert.equal(ocParsed.mcp["venpay-wallet"].environment.VENPAY_GATEWAY_URL, "{env:VENPAY_GATEWAY_URL}");
});

test("buildHarnessSetupPrompt includes demo scope, 5 MCP tools, smoke tests, and resolved URL per harness", () => {
  const productionUrl = "https://hackaton-mu-gules.vercel.app/";
  const snippets = buildHarnessSnippets(productionUrl);

  for (const snippet of snippets) {
    const prompt = buildHarnessSetupPrompt(snippet.id, productionUrl);
    assert.equal(snippet.setupPrompt, prompt);
    assert.ok(prompt.includes("https://hackaton-mu-gules.vercel.app"), `Expected Vercel URL in ${snippet.id}`);
    assert.ok(!prompt.includes("127.0.0.1"), `Unexpected localhost leak in ${snippet.id}`);
    assert.ok(prompt.includes("HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9"));
    assert.ok(prompt.includes("venpay_vault_status"));
    assert.ok(prompt.includes("venpay_discover_tools"));
    assert.ok(prompt.includes("venpay_solana_audit"));
    assert.ok(prompt.includes("venpay_firecrawl_scrape"));
    assert.ok(prompt.includes("venpay_elevenlabs_tts"));
    assert.ok(prompt.includes("Coming Soon"));
  }

  assert.ok(buildHarnessSetupPrompt("antigravity", productionUrl).includes("mcp_config.json"));
  assert.ok(buildHarnessSetupPrompt("opencode", productionUrl).includes("opencode.json"));
  assert.ok(buildHarnessSetupPrompt("claude-cursor", productionUrl).includes(".mcp.json"));
});
