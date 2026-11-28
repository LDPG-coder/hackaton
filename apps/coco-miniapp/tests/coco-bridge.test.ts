import assert from "node:assert/strict";
import test from "node:test";
import {
  encodeErc20Transfer,
  isInCocoWebView,
  isValidEvmAddress,
  isValidSolanaAddress,
  parseCocoSdkError,
  POLYGON_CHAIN_ID,
  POLYGON_USDC_ADDRESS,
} from "../src/lib/coco-utils";
import {
  buildPolygonscanTxUrl,
  buildSolanaExplorerTxUrl,
  submitTopUpReceipt,
} from "../src/lib/topup-client";

test("isInCocoWebView detects Flutter bridge safely and never crashes outside WebView", () => {
  assert.equal(isInCocoWebView(), false);

  const originalWindow = (globalThis as unknown as { window?: unknown }).window;
  try {
    (globalThis as unknown as { window: unknown }).window = { flutter_inappwebview: {} };
    assert.equal(isInCocoWebView(), true);

    (globalThis as unknown as { window: unknown }).window = {};
    assert.equal(isInCocoWebView(), false);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window: unknown }).window = originalWindow;
    }
  }
});

test("encodeErc20Transfer encodes fractional and tier USDC amounts accurately and rejects invalid inputs", () => {
  assert.equal(POLYGON_CHAIN_ID, 137);
  assert.equal(POLYGON_USDC_ADDRESS, "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359");

  const treasury = "0x000000000000000000000000000000000000dEaD";
  for (const [usd, expectedMicro] of [
    [0.01, 10_000n],
    [1, 1_000_000n],
    [1.5, 1_500_000n],
    [3, 3_000_000n],
    [5, 5_000_000n],
  ] as const) {
    const calldata = encodeErc20Transfer(treasury, usd);
    assert.equal(calldata.length, 138);
    assert.ok(calldata.startsWith("0xa9059cbb"));
    assert.ok(calldata.endsWith(expectedMicro.toString(16).padStart(64, "0")));
  }

  assert.throws(() => encodeErc20Transfer("invalid", 3));
  assert.throws(() => encodeErc20Transfer(treasury, 0));
  assert.throws(() => encodeErc20Transfer(treasury, -2));
  assert.throws(() => encodeErc20Transfer(treasury, Number.NaN));
});

test("address validators and parseCocoSdkError handle all 12 Coco SDK error codes in Spanish", () => {
  assert.equal(isValidSolanaAddress("11111111111111111111111111111111"), true);
  assert.equal(isValidSolanaAddress("HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9"), true);
  assert.equal(isValidSolanaAddress("short"), false);
  assert.equal(isValidSolanaAddress("0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"), false);

  assert.equal(isValidEvmAddress("0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"), true);
  assert.equal(isValidEvmAddress("0x123"), false);

  const cases: Array<[string, RegExp]> = [
    ["USER_REJECTED: cancelled", /Cancelaste/],
    ["INSUFFICIENT_FUNDS: low", /Saldo insuficiente/],
    ["INSUFFICIENT_GAS_FUNDS: paymaster", /gas patrocinado/],
    ["NO_BRIDGE: missing", /WebView móvil/],
    ["NO_SESSION: signed out", /Inicia sesión/],
    ["BUSY: pending sheet", /otra confirmación/],
    ["TIMEOUT: expired", /tardó demasiado/],
    ["PAYOUT_FAILED: bank down", /Pago Móvil/],
    ["NOTIFICATIONS_UNSUPPORTED: old app", /no soporta alertas/],
    ["NOTIFICATIONS_DISABLED: opt out", /permiso de notificaciones/],
    ["NOTIFICATIONS_FAILED: gateway", /programar la alerta/],
    ["TX_FAILED: reverted", /No se pudo enviar/],
  ];

  for (const [errMsg, pattern] of cases) {
    assert.match(parseCocoSdkError(new Error(errMsg)), pattern);
  }
});

test("submitTopUpReceipt syncs polygon_usdc and pago_movil_bs payloads and handles errors gracefully", async () => {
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
          devnetCreditLamports: 15_000_000,
          devnetCreditTx: "SolanaCreditSig11111111111111111111111111",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  );

  assert.equal(capturedUrl, "http://127.0.0.1:3000/api/coco/topup");
  assert.equal(capturedBody.amountUsd, 3);
  assert.equal(okRes.synced, true);
  assert.equal(okRes.receipt?.devnetCreditLamports, 15_000_000);
  assert.equal(okRes.receipt?.status, "credited");
  assert.equal(
    okRes.receipt?.solanaExplorerUrl,
    buildSolanaExplorerTxUrl("SolanaCreditSig11111111111111111111111111")
  );
  assert.equal(buildPolygonscanTxUrl("0xhash123"), "https://polygonscan.com/tx/0xhash123");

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

  const netErrRes = await submitTopUpReceipt(
    "http://127.0.0.1:3000",
    {
      cocoWalletAddress: "0xabc0000000000000000000000000000000000123",
      solanaVaultOwner: "11111111111111111111111111111111",
      paymentMethod: "polygon_usdc",
      amountUsd: 1,
      cocoTxHash: "0xhash789",
    },
    async () => {
      throw new Error("ECONNREFUSED");
    }
  );
  assert.equal(netErrRes.synced, false);
  assert.match(netErrRes.errorMessage ?? "", /ECONNREFUSED/);
});
