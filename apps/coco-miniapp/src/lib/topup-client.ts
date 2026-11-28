export type CocoPaymentMethod = "polygon_usdc" | "pago_movil_bs";
export type CocoTopUpStatus = "pending" | "credited" | "failed";

export interface TopUpReceiptPayload {
  cocoWalletAddress: string;
  solanaVaultOwner: string;
  paymentMethod: CocoPaymentMethod;
  amountUsd: number;
  cocoTxHash: string;
  amountBs?: number;
  exchangeRate?: number;
  reference?: string;
}

export interface TopUpReceiptResponse {
  id: string;
  status: CocoTopUpStatus | string;
  cocoTxHash: string;
  devnetCreditLamports: number;
  devnetCreditTx: string | null;
  solanaExplorerUrl: string | null;
}

export interface TopUpReceiptResult {
  synced: boolean;
  receipt?: TopUpReceiptResponse;
  errorMessage?: string;
}

export function buildPolygonscanTxUrl(txHash: string): string {
  return `https://polygonscan.com/tx/${txHash}`;
}

export function buildSolanaExplorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

/**
 * Registers a confirmed Coco Wallet payment on the Ven&Pay gateway (`POST /api/coco/topup`)
 * so Supabase records `coco_topups` and credits Devnet test SOL to the linked AgentVault.
 */
export async function submitTopUpReceipt(
  apiBaseUrl: string,
  payload: TopUpReceiptPayload,
  fetchImpl: typeof fetch = fetch
): Promise<TopUpReceiptResult> {
  const endpoint = `${apiBaseUrl.replace(/\/+$/, "")}/api/coco/topup`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        synced: false,
        errorMessage: `El gateway devolvió HTTP ${response.status}${detail ? `: ${detail.slice(0, 140)}` : ""}`,
      };
    }

    const data = (await response.json()) as Partial<TopUpReceiptResponse> & {
      creditedLamports?: number;
    };
    const devnetCreditTx = data.devnetCreditTx ?? null;
    const devnetCreditLamports =
      typeof data.devnetCreditLamports === "number"
        ? data.devnetCreditLamports
        : typeof data.creditedLamports === "number"
          ? data.creditedLamports
          : 0;

    return {
      synced: true,
      receipt: {
        id: data.id ?? payload.cocoTxHash,
        status: data.status ?? "credited",
        cocoTxHash: data.cocoTxHash ?? payload.cocoTxHash,
        devnetCreditLamports,
        devnetCreditTx,
        solanaExplorerUrl:
          data.solanaExplorerUrl ??
          (devnetCreditTx ? buildSolanaExplorerTxUrl(devnetCreditTx) : null),
      },
    };
  } catch (err) {
    return {
      synced: false,
      errorMessage:
        err instanceof Error
          ? `Pago confirmado en Coco, pero no pudimos contactar al gateway (${err.message}).`
          : "No pudimos sincronizar el recibo con el gateway Ven&Pay.",
    };
  }
}
