import assert from "node:assert/strict";
import test from "node:test";
import { buildHarnessSnippets, resolveQuickstartGatewayUrl } from "./HarnessQuickstartTabs";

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
