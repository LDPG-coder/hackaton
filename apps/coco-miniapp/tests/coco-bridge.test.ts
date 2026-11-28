import assert from "node:assert/strict";
import test from "node:test";
import {
  encodeErc20Transfer,
  isInCocoWebView,
  isValidEvmAddress,
  isValidSolanaAddress,
  parseCocoSdkError,
} from "../src/lib/coco-utils";
import {
  buildPolygonscanTxUrl,
  buildSolanaExplorerTxUrl,
  submitTopUpReceipt,
} from "../src/lib/topup-client";

test("isInCocoWebView returns false outside Coco Wallet Flutter WebView without throwing", () => {
  assert.equal(isInCocoWebView(), false);
});

test("encodeErc20Transfer produces valid 68-byte ERC-20 transfer calldata for 6-decimal USDC", () => {
  const calldata = encodeErc20Transfer(
    "0x000000000000000000000000000000000000dEaD",
    3
  );
  // 0x + 8 hex selector + 64 hex recipient + 64 hex amount = 138 chars
  assert.equal(calldata.length, 138);
  assert.ok(calldata.startsWith("0xa9059cbb"));
  assert.ok(calldata.endsWith((3_000_000n).toString(16).padStart(64, "0")));

  assert.throws(() => encodeErc20Transfer("invalid", 3));
  assert.throws(() => encodeErc20Transfer("0x000000000000000000000000000000000000dEaD", 0));
});

test("address validators and Coco SDK error parser handle Spanish UX edge cases", () => {
  assert.equal(isValidSolanaAddress("11111111111111111111111111111111"), true);
  assert.equal(isValidSolanaAddress("short"), false);
  assert.equal(isValidSolanaAddress("0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"), false);

  assert.equal(isValidEvmAddress("0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"), true);
  assert.equal(isValidEvmAddress("0x123"), false);

  assert.match(parseCocoSdkError(new Error("USER_REJECTED: cancelled")), /Cancelaste/);
  assert.match(parseCocoSdkError(new Error("INSUFFICIENT_FUNDS: low")), /Saldo insuficiente/);
  assert.match(parseCocoSdkError(new Error("NO_BRIDGE: missing")), /WebView móvil/);
});

test("submitTopUpReceipt posts expected payload to /api/coco/topup and handles offline gateway", async () => {
  let capturedUrl = "";
  let capturedBody: Record<string, unknown> = {};

  const okRes = await submitTopUpReceipt(
    "http://127.0.0.1:3000/",
    {
      cocoWalletAddress: "0xabc0000000000000000000000000000000000123",
      solanaVaultOwner: "11111111111111111111111111111111",
      paymentMethod: "polygon_usdc",
      amountUsd: 3,
      cocoTxHash: "0xhash123",
    },
    async (url, init) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          id: "topup-1",
          status: "credited",
          cocoTxHash: "0xhash123",
          devnetCreditTx: "SolanaCreditSig11111111111111111111111111",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  );

  assert.equal(capturedUrl, "http://127.0.0.1:3000/api/coco/topup");
  assert.equal(capturedBody.amountUsd, 3);
  assert.equal(okRes.synced, true);
  assert.equal(
    okRes.receipt?.solanaExplorerUrl,
    buildSolanaExplorerTxUrl("SolanaCreditSig11111111111111111111111111")
  );
  assert.equal(
    buildPolygonscanTxUrl("0xhash123"),
    "https://polygonscan.com/tx/0xhash123"
  );

  const errRes = await submitTopUpReceipt(
    "http://127.0.0.1:3000",
    {
      cocoWalletAddress: "0xabc0000000000000000000000000000000000123",
      solanaVaultOwner: "11111111111111111111111111111111",
      paymentMethod: "pago_movil_bs",
      amountUsd: 5,
      cocoTxHash: "0xhash456",
      amountBs: 292.5,
    },
    async () => new Response("Service Unavailable", { status: 503 })
  );
  assert.equal(errRes.synced, false);
  assert.match(errRes.errorMessage ?? "", /503/);
});
