export const POLYGON_USDC_ADDRESS = "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359";
export const POLYGON_CHAIN_ID = 137 as const;
export const LOW_BALANCE_NOTIFICATION_KEY = "venpay_low_balance";

const EVM_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Guards every @cocowallet/miniapp-sdk call so the Mini App renders cleanly
 * outside the Coco Wallet Flutter WebView without throwing NO_BRIDGE.
 */
export function isInCocoWebView(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as unknown as { flutter_inappwebview?: unknown }).flutter_inappwebview)
  );
}

export function isValidSolanaAddress(value: string): boolean {
  return SOLANA_BASE58_REGEX.test(value.trim());
}

export function isValidEvmAddress(value: string): boolean {
  return EVM_ADDRESS_REGEX.test(value.trim());
}

/**
 * Parses a custom USD top-up amount string within Mini App guardrails ($0.50–$50.00).
 */
export function parseCustomUsdAmount(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0.5 || num > 50) return null;
  return Number(num.toFixed(2));
}

/**
 * Encodes standard ERC-20 `transfer(address to, uint256 value)` calldata for USDC (6 decimals).
 */
export function encodeErc20Transfer(recipient: string, amountUsd: number): string {
  const trimmedRecipient = recipient.trim();
  if (!isValidEvmAddress(trimmedRecipient)) {
    throw new Error("La dirección de tesorería en Polygon no es válida.");
  }
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error("El monto de recarga debe ser mayor a cero.");
  }

  const microUsdc = BigInt(Math.round(amountUsd * 1_000_000));
  if (microUsdc <= 0n) {
    throw new Error("El monto mínimo de recarga es $0.01 USDC.");
  }

  const selector = "a9059cbb";
  const paddedAddress = trimmedRecipient.slice(2).toLowerCase().padStart(64, "0");
  const paddedAmount = microUsdc.toString(16).padStart(64, "0");
  return `0x${selector}${paddedAddress}${paddedAmount}`;
}

export function parseCocoSdkError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);

  if (raw.startsWith("USER_REJECTED:")) {
    return "Cancelaste la confirmación en Coco Wallet. Puedes intentarlo nuevamente cuando quieras.";
  }
  if (raw.startsWith("INSUFFICIENT_FUNDS:")) {
    return "Saldo insuficiente en tu billetera Coco para completar este monto.";
  }
  if (raw.startsWith("INSUFFICIENT_GAS_FUNDS:")) {
    return "No hay gas patrocinado disponible en este momento para completar la transacción.";
  }
  if (raw.startsWith("NO_BRIDGE:")) {
    return "Esta acción requiere abrir Ven&Pay dentro de Coco Wallet (WebView móvil).";
  }
  if (raw.startsWith("NO_SESSION:")) {
    return "Inicia sesión en tu cuenta de Coco Wallet antes de recargar.";
  }
  if (raw.startsWith("BUSY:")) {
    return "Ya hay otra confirmación abierta en Coco Wallet. Complétala primero.";
  }
  if (raw.startsWith("TIMEOUT:")) {
    return "La billetera tardó demasiado en responder. Verifica tu conexión e intenta de nuevo.";
  }
  if (raw.startsWith("PAYOUT_FAILED:")) {
    return "No pudimos procesar el Pago Móvil. Tus fondos están protegidos por el escrow de Coco.";
  }
  if (raw.startsWith("NOTIFICATIONS_UNSUPPORTED:")) {
    return "Tu versión actual de Coco Wallet aún no soporta alertas push de mini apps.";
  }
  if (raw.startsWith("NOTIFICATIONS_DISABLED:")) {
    return "Primero debes activar el permiso de notificaciones para programar alertas.";
  }
  if (raw.startsWith("NOTIFICATIONS_FAILED:")) {
    return "El servicio de notificaciones de Coco no pudo programar la alerta. Intenta más tarde.";
  }
  if (raw.startsWith("TX_FAILED:") || raw.startsWith("INVALID_PARAMS:")) {
    return `No se pudo enviar la transacción: ${raw}`;
  }
  return raw || "Ocurrió un error inesperado al comunicarnos con Coco Wallet.";
}
