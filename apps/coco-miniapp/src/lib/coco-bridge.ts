import {
  CHAIN_IDS,
  MiniApp,
  type NotificationsStatus,
  type PagoMovilBeneficiary,
  type PagoMovilPayoutResult,
  type UserInfo,
} from "@cocowallet/miniapp-sdk";
import {
  LOW_BALANCE_NOTIFICATION_KEY,
  POLYGON_CHAIN_ID,
  POLYGON_USDC_ADDRESS,
  assertUsableTreasuryAddress,
  encodeErc20Transfer,
  isInCocoWebView,
  isValidEvmAddress,
  isValidSolanaAddress,
  parseCocoSdkError,
  resolveUsableTreasuryAddress,
} from "./coco-utils";

export {
  LOW_BALANCE_NOTIFICATION_KEY,
  POLYGON_CHAIN_ID,
  POLYGON_USDC_ADDRESS,
  assertUsableTreasuryAddress,
  encodeErc20Transfer,
  isInCocoWebView,
  isValidEvmAddress,
  isValidSolanaAddress,
  parseCocoSdkError,
  resolveUsableTreasuryAddress,
};

export interface CocoSessionInfo {
  inWebView: boolean;
  address: string | null;
  chainId: number;
  userName: string | null;
  phoneVerified: boolean;
}

export interface PolygonUsdcTopUpResult {
  txHash: string;
  recordedInWalletFeed: boolean;
  chainId: number;
}

export interface SpendAlertState {
  supported: boolean;
  enabled: boolean;
  pushPermission: NotificationsStatus["pushPermission"];
  nextRunAt: string | null;
}

export async function getCocoSession(): Promise<CocoSessionInfo> {
  if (!isInCocoWebView()) {
    return {
      inWebView: false,
      address: null,
      chainId: POLYGON_CHAIN_ID,
      userName: null,
      phoneVerified: false,
    };
  }

  const addrInfo = await MiniApp.getAddress({ chainId: CHAIN_IDS.POLYGON });
  let profile: UserInfo | null = null;
  try {
    profile = await MiniApp.getUserInfo();
  } catch {
    profile = null;
  }

  return {
    inWebView: true,
    address: addrInfo.address,
    chainId: addrInfo.chainId,
    userName: profile?.name ?? null,
    phoneVerified: Boolean(profile?.phoneVerified),
  };
}

export async function requestCustomAmountInWallet(
  defaultUsd: number
): Promise<number | null> {
  if (!isInCocoWebView()) return null;
  try {
    const res = await MiniApp.requestAmount({
      tokenSymbol: "USDC",
      maxAmount: 50,
      title: "Recarga para Ven&Pay",
      label: "Monto en USDC (Polygon)",
      confirmLabel: "Continuar",
    });
    return res.amount > 0 ? res.amount : defaultUsd;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith("USER_REJECTED:")) {
      return null;
    }
    throw err;
  }
}

export async function topUpWithPolygonUsdc(params: {
  treasuryAddress: string;
  amountUsd: number;
  solanaVaultOwner: string;
}): Promise<PolygonUsdcTopUpResult> {
  if (!isInCocoWebView()) {
    throw new Error("NO_BRIDGE: Abre esta Mini App dentro de Coco Wallet para firmar en Polygon.");
  }
  if (!isValidSolanaAddress(params.solanaVaultOwner)) {
    throw new Error("La dirección de tu billetera Solana no es válida.");
  }

  const treasuryAddress = assertUsableTreasuryAddress(params.treasuryAddress);
  const data = encodeErc20Transfer(treasuryAddress, params.amountUsd);
  const { hash } = await MiniApp.sendTransaction({
    to: POLYGON_USDC_ADDRESS,
    data,
    value: "0x0",
    chainId: CHAIN_IDS.POLYGON,
    requiredFunds: {
      token: "USDC",
      amount: params.amountUsd.toFixed(2),
    },
  });

  let recordedInWalletFeed = false;
  try {
    const recordRes = await MiniApp.recordTransaction({
      txHash: hash,
      amount: params.amountUsd,
      tokenSymbol: "USDC",
      tokenName: "USD Coin",
      contractAddress: POLYGON_USDC_ADDRESS,
      decodedMethod: "transfer",
      comment: `Recarga Ven&Pay para billetera Solana ${params.solanaVaultOwner.slice(0, 6)}...${params.solanaVaultOwner.slice(-4)}`,
      direction: "out",
      chainId: CHAIN_IDS.POLYGON,
    });
    recordedInWalletFeed = Boolean(recordRes.success);
  } catch {
    recordedInWalletFeed = false;
  }

  try {
    MiniApp.track("venpay_topup_usdc", {
      amount_usd: Number(params.amountUsd.toFixed(2)),
      chain_id: CHAIN_IDS.POLYGON,
    });
  } catch {
    // Analytics must never interrupt payment flow
  }

  return {
    txHash: hash,
    recordedInWalletFeed,
    chainId: CHAIN_IDS.POLYGON,
  };
}

export async function topUpWithPagoMovil(params: {
  amountUsd: number;
  beneficiary: PagoMovilBeneficiary;
  solanaVaultOwner: string;
}): Promise<PagoMovilPayoutResult> {
  if (!isInCocoWebView()) {
    throw new Error("NO_BRIDGE: Abre esta Mini App dentro de Coco Wallet para pagar con Pago Móvil.");
  }
  if (!isValidSolanaAddress(params.solanaVaultOwner)) {
    throw new Error("La dirección de tu billetera Solana no es válida.");
  }

  const reference = `venpay_${Date.now()}`;
  const result = await MiniApp.requestPagoMovilPayout({
    amountUsd: Number(params.amountUsd.toFixed(2)),
    beneficiary: params.beneficiary,
    comment: `Recarga Ven&Pay MCP (${params.solanaVaultOwner.slice(0, 6)}...)`,
    reference,
  });

  try {
    MiniApp.track("venpay_topup_pago_movil", {
      amount_usd: Number(params.amountUsd.toFixed(2)),
      amount_bs: Number(result.amountBs.toFixed(2)),
    });
  } catch {
    // Non-blocking telemetry
  }

  return result;
}

export async function getSpendAlertState(): Promise<SpendAlertState> {
  if (!isInCocoWebView() || !MiniApp.notifications.isSupported()) {
    return {
      supported: false,
      enabled: false,
      pushPermission: "unknown",
      nextRunAt: null,
    };
  }

  try {
    const status = await MiniApp.notifications.status();
    let nextRunAt: string | null = null;
    if (status.enabled) {
      try {
        const schedules = await MiniApp.notifications.list();
        const match = schedules.find(
          (s) => s.key === LOW_BALANCE_NOTIFICATION_KEY && s.status === "active"
        );
        nextRunAt = match?.nextRunAt ?? null;
      } catch {
        nextRunAt = null;
      }
    }

    return {
      supported: true,
      enabled: status.enabled,
      pushPermission: status.pushPermission,
      nextRunAt,
    };
  } catch {
    return {
      supported: true,
      enabled: false,
      pushPermission: "unknown",
      nextRunAt: null,
    };
  }
}

export async function enableAndScheduleSpendAlert(params: {
  vaultOwner: string;
  thresholdUsd: number;
}): Promise<SpendAlertState> {
  if (!isInCocoWebView()) {
    throw new Error("NO_BRIDGE: Abre la Mini App dentro de Coco Wallet para activar notificaciones push.");
  }
  if (!MiniApp.notifications.isSupported()) {
    throw new Error("NOTIFICATIONS_UNSUPPORTED: Tu versión de Coco Wallet no soporta notificaciones.");
  }

  const optIn = await MiniApp.notifications.enable();
  let nextRunAt: string | null = null;

  if (optIn.enabled) {
    try {
      const schedule = await MiniApp.notifications.schedule({
        key: LOW_BALANCE_NOTIFICATION_KEY,
        every: "24h",
        timezone: "America/Caracas",
        params: {
          vaultShort: `${params.vaultOwner.slice(0, 6)}...${params.vaultOwner.slice(-4)}`,
          thresholdUsd: params.thresholdUsd.toFixed(2),
        },
      });
      nextRunAt = schedule.nextRunAt;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("unknown") && !msg.includes("NOTIFICATIONS_FAILED:")) {
        throw err;
      }
    }
  }

  return {
    supported: true,
    enabled: optIn.enabled,
    pushPermission: optIn.pushPermission,
    nextRunAt,
  };
}
