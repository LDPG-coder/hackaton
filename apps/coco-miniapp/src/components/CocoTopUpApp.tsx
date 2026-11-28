"use client";

import type { PagoMovilBeneficiary } from "@cocowallet/miniapp-sdk";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  enableAndScheduleSpendAlert,
  getCocoSession,
  getSpendAlertState,
  isValidSolanaAddress,
  parseCocoSdkError,
  requestCustomAmountInWallet,
  topUpWithPagoMovil,
  topUpWithPolygonUsdc,
  type CocoSessionInfo,
  type SpendAlertState,
} from "@/lib/coco-bridge";
import {
  buildPolygonscanTxUrl,
  buildSolanaExplorerTxUrl,
  submitTopUpReceipt,
  type CocoPaymentMethod,
} from "@/lib/topup-client";

interface TopUpPreset {
  usd: number;
  label: string;
  callsApprox: number;
  highlight?: string;
}

interface TopUpReceiptItem {
  id: string;
  createdAt: string;
  paymentMethod: CocoPaymentMethod;
  amountUsd: number;
  amountBs?: number;
  cocoTxHash: string;
  devnetCreditTx: string | null;
  solanaExplorerUrl: string | null;
  synced: boolean;
  syncError?: string;
  solanaVaultOwner: string;
}

const PRESET_TIERS: readonly TopUpPreset[] = [
  { usd: 1, label: "$1", callsApprox: 250 },
  { usd: 3, label: "$3", callsApprox: 750, highlight: "Popular" },
  { usd: 5, label: "$5", callsApprox: 1250 },
];

const ALERT_THRESHOLDS = [0.5, 1, 2] as const;

const STORAGE_VAULT_KEY = "venpay_coco_solana_vault_owner";
const STORAGE_RECEIPTS_KEY = "venpay_coco_topup_receipts";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_VENPAY_API_URL || "http://127.0.0.1:3000";

const TREASURY_POLYGON_ADDRESS =
  process.env.NEXT_PUBLIC_COCO_TREASURY_POLYGON_ADDRESS ||
  "0x000000000000000000000000000000000000dEaD";

const VES_RATE_ESTIMATE = Number(
  process.env.NEXT_PUBLIC_VES_PER_USD_ESTIMATE || "58.50"
);

const PAGO_MOVIL_BENEFICIARY: PagoMovilBeneficiary = {
  phone: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_PHONE || "04141234567",
  documentId: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_DOCUMENT || "J501234567",
  bankCode: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_BANK_CODE || "0102",
  bankName:
    process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_BANK_NAME || "Banco de Venezuela",
  name: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_NAME || "VenPay Labs CA",
};

function shortenAddress(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function CocoTopUpApp() {
  const [session, setSession] = useState<CocoSessionInfo>({
    inWebView: false,
    address: null,
    chainId: 137,
    userName: null,
    phoneVerified: false,
  });
  const [vaultOwner, setVaultOwner] = useState("");
  const [vaultTouched, setVaultTouched] = useState(false);
  const [selectedUsd, setSelectedUsd] = useState<number>(3);
  const [paymentMethod, setPaymentMethod] =
    useState<CocoPaymentMethod>("polygon_usdc");
  const [alertThreshold, setAlertThreshold] = useState<number>(1);
  const [alertState, setAlertState] = useState<SpendAlertState>({
    supported: false,
    enabled: false,
    pushPermission: "unknown",
    nextRunAt: null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [enablingAlerts, setEnablingAlerts] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<TopUpReceiptItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const vaultInputRef = useRef<HTMLInputElement | null>(null);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const savedVault = window.localStorage.getItem(STORAGE_VAULT_KEY);
      if (savedVault) {
        setVaultOwner(savedVault);
      }
      const savedReceipts = window.localStorage.getItem(STORAGE_RECEIPTS_KEY);
      if (savedReceipts) {
        const parsed = JSON.parse(savedReceipts) as TopUpReceiptItem[];
        if (Array.isArray(parsed)) {
          setReceipts(parsed.slice(0, 6));
        }
      }
    } catch {
      // Ignore storage failures inside restricted WebViews
    }

    let cancelled = false;
    (async () => {
      try {
        const [cocoSession, alerts] = await Promise.all([
          getCocoSession(),
          getSpendAlertState(),
        ]);
        if (!cancelled) {
          setSession(cocoSession);
          setAlertState(alerts);
        }
      } catch {
        // Guarded outside Coco WebView
      }
    })();

    return () => {
      cancelled = true;
      if (announceTimerRef.current) {
        clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const vaultError = useMemo(() => {
    if (!vaultTouched) return null;
    const trimmed = vaultOwner.trim();
    if (!trimmed) {
      return "Ingresa la dirección pública de tu bóveda Solana (AgentVault).";
    }
    if (!isValidSolanaAddress(trimmed)) {
      return "Dirección Solana inválida. Debe tener entre 32 y 44 caracteres Base58.";
    }
    return null;
  }, [vaultOwner, vaultTouched]);

  const estimatedBs = useMemo(() => {
    const rate = Number.isFinite(VES_RATE_ESTIMATE) && VES_RATE_ESTIMATE > 0
      ? VES_RATE_ESTIMATE
      : 58.5;
    return (selectedUsd * rate).toFixed(2);
  }, [selectedUsd]);

  const schedulePoliteAnnouncement = (text: string) => {
    if (announceTimerRef.current) {
      clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement("");
    announceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(text);
    }, 450);
  };

  const persistVaultOwner = (nextValue: string) => {
    setVaultOwner(nextValue);
    try {
      window.localStorage.setItem(STORAGE_VAULT_KEY, nextValue.trim());
    } catch {
      // ignore
    }
  };

  const saveReceipt = (item: TopUpReceiptItem) => {
    setReceipts((prev) => {
      const next = [item, ...prev.filter((r) => r.cocoTxHash !== item.cocoTxHash)].slice(0, 6);
      try {
        window.localStorage.setItem(STORAGE_RECEIPTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleCustomAmount = async () => {
    setFeedbackError(null);
    if (!session.inWebView) {
      setFeedbackError(
        "El selector nativo de monto se abre dentro de Coco Wallet. Selecciona $1, $3 o $5 en esta vista previa."
      );
      return;
    }
    try {
      const custom = await requestCustomAmountInWallet(selectedUsd);
      if (custom !== null && custom > 0) {
        setSelectedUsd(Number(custom.toFixed(2)));
      }
    } catch (err) {
      setFeedbackError(parseCocoSdkError(err));
    }
  };

  const handleSubmitTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setVaultTouched(true);

    const trimmedVault = vaultOwner.trim();
    if (!trimmedVault || !isValidSolanaAddress(trimmedVault)) {
      const msg = !trimmedVault
        ? "Ingresa la dirección pública de tu bóveda Solana (AgentVault)."
        : "Dirección Solana inválida. Debe tener entre 32 y 44 caracteres Base58.";
      schedulePoliteAnnouncement(`Bóveda Solana (AgentVault): ${msg}`);
      vaultInputRef.current?.focus();
      return;
    }

    if (!session.inWebView) {
      setFeedbackError(
        "Vista previa fuera de Coco Wallet: abre esta Mini App dentro de Coco Wallet para confirmar el pago en Polygon (137) o Pago Móvil."
      );
      return;
    }

    setSubmitting(true);
    try {
      const cocoWalletAddress = session.address || "unknown_coco_smart_account";
      let cocoTxHash = "";
      let amountBs: number | undefined;
      let exchangeRate: number | undefined;
      let reference: string | undefined;

      if (paymentMethod === "polygon_usdc") {
        const res = await topUpWithPolygonUsdc({
          treasuryAddress: TREASURY_POLYGON_ADDRESS,
          amountUsd: selectedUsd,
          solanaVaultOwner: trimmedVault,
        });
        cocoTxHash = res.txHash;
      } else {
        const payout = await topUpWithPagoMovil({
          amountUsd: selectedUsd,
          beneficiary: PAGO_MOVIL_BENEFICIARY,
          solanaVaultOwner: trimmedVault,
        });
        cocoTxHash = payout.txHash;
        amountBs = payout.amountBs;
        exchangeRate = payout.exchangeRate;
        reference = payout.reference;
      }

      const syncResult = await submitTopUpReceipt(API_BASE_URL, {
        cocoWalletAddress,
        solanaVaultOwner: trimmedVault,
        paymentMethod,
        amountUsd: selectedUsd,
        cocoTxHash,
        amountBs,
        exchangeRate,
        reference,
      });

      const receiptItem: TopUpReceiptItem = {
        id: syncResult.receipt?.id ?? cocoTxHash,
        createdAt: new Date().toISOString(),
        paymentMethod,
        amountUsd: selectedUsd,
        amountBs,
        cocoTxHash,
        devnetCreditTx: syncResult.receipt?.devnetCreditTx ?? null,
        solanaExplorerUrl:
          syncResult.receipt?.solanaExplorerUrl ??
          (syncResult.receipt?.devnetCreditTx
            ? buildSolanaExplorerTxUrl(syncResult.receipt.devnetCreditTx)
            : null),
        synced: syncResult.synced,
        syncError: syncResult.errorMessage,
        solanaVaultOwner: trimmedVault,
      };
      saveReceipt(receiptItem);

      if (syncResult.synced) {
        setFeedbackSuccess(
          `Recarga de $${selectedUsd.toFixed(2)} confirmada y acreditada a tu bóveda Solana Devnet.`
        );
      } else {
        setFeedbackSuccess(
          `Pago confirmado en Coco Wallet (tx ${shortenAddress(cocoTxHash)}). ${syncResult.errorMessage ?? ""}`
        );
      }
    } catch (err) {
      setFeedbackError(parseCocoSdkError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryReceiptSync = async (item: TopUpReceiptItem) => {
    setFeedbackError(null);
    const cocoWalletAddress = session.address || "unknown_coco_smart_account";
    const syncResult = await submitTopUpReceipt(API_BASE_URL, {
      cocoWalletAddress,
      solanaVaultOwner: item.solanaVaultOwner,
      paymentMethod: item.paymentMethod,
      amountUsd: item.amountUsd,
      cocoTxHash: item.cocoTxHash,
      amountBs: item.amountBs,
    });
    saveReceipt({
      ...item,
      id: syncResult.receipt?.id ?? item.id,
      devnetCreditTx: syncResult.receipt?.devnetCreditTx ?? item.devnetCreditTx,
      solanaExplorerUrl:
        syncResult.receipt?.solanaExplorerUrl ?? item.solanaExplorerUrl,
      synced: syncResult.synced,
      syncError: syncResult.errorMessage,
    });
  };

  const handleEnableSpendAlerts = async () => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setVaultTouched(true);

    const trimmedVault = vaultOwner.trim();
    if (!trimmedVault || !isValidSolanaAddress(trimmedVault)) {
      vaultInputRef.current?.focus();
      setFeedbackError(
        "Vincula primero la dirección de tu bóveda Solana para asociar las alertas de saldo."
      );
      return;
    }

    setEnablingAlerts(true);
    try {
      const nextState = await enableAndScheduleSpendAlert({
        vaultOwner: trimmedVault,
        thresholdUsd: alertThreshold,
      });
      setAlertState(nextState);
      setFeedbackSuccess(
        `Alertas activadas: te avisaremos cuando tu bóveda baje de $${alertThreshold.toFixed(2)} USD.`
      );
    } catch (err) {
      setFeedbackError(parseCocoSdkError(err));
    } finally {
      setEnablingAlerts(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-5">
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Header */}
      <header className="rounded-2xl border border-[#333333] bg-[#222222] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#00AF71]">
              Ven&amp;Pay · Coco Wallet
            </p>
            <h1 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
              Recarga tu Agente MCP
            </h1>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              session.inWebView
                ? "border-[#00AF71]/40 bg-[#00AF71]/15 text-[#00AF71]"
                : "border-[#333333] bg-[#2A2A2A] text-[#A3A3A3]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                session.inWebView ? "bg-[#00AF71]" : "bg-[#A3A3A3]"
              }`}
            />
            {session.inWebView ? "Polygon · Chain 137" : "Vista previa web"}
          </span>
        </div>

        <p className="mt-2 text-sm text-[#A3A3A3]">
          Paga en <strong className="text-[#F5F5F5]">USDC (Polygon)</strong> o{" "}
          <strong className="text-[#F5F5F5]">Pago Móvil (Bs)</strong> desde
          Venezuela y acredita saldo al instante en tu{" "}
          <code className="rounded bg-[#181818] px-1.5 py-0.5 text-xs text-[#00AF71]">
            AgentVault
          </code>{" "}
          de <strong className="text-[#F5F5F5]">Solana Devnet</strong>.
        </p>

        {session.address ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#333333] bg-[#181818] px-3 py-2 text-xs">
            <span className="text-[#A3A3A3]">
              Cuenta Coco{session.userName ? ` (${session.userName})` : ""}:
            </span>
            <code className="font-mono text-[#F5F5F5]">
              {shortenAddress(session.address)}
            </code>
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-[#333333] bg-[#181818] px-3 py-2 text-xs text-[#A3A3A3]">
            Modo seguro fuera del WebView móvil (sin error{" "}
            <code className="text-[#F5F5F5]">NO_BRIDGE</code>). Para firmar
            pagos reales, ábrela desde Coco Wallet.
          </div>
        )}
      </header>

      {/* Main Top-Up Form */}
      <form
        noValidate
        onSubmit={handleSubmitTopUp}
        className="flex flex-col gap-4 rounded-2xl border border-[#333333] bg-[#222222] p-4"
      >
        {/* Solana Vault Link */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="vault-owner-input"
            className="text-sm font-semibold text-[#F5F5F5]"
          >
            Bóveda Solana Devnet (Owner Address)
          </label>
          <input
            ref={vaultInputRef}
            id="vault-owner-input"
            name="vaultOwner"
            type="text"
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            placeholder="Ej. 7zP... tu wallet en Solana Devnet"
            value={vaultOwner}
            aria-invalid={Boolean(vaultError)}
            aria-describedby={
              vaultError ? "vault-owner-error" : "vault-owner-help"
            }
            onChange={(e) => {
              persistVaultOwner(e.target.value);
              if (vaultTouched && isValidSolanaAddress(e.target.value)) {
                setLiveAnnouncement("");
              }
            }}
            onBlur={() => {
              setVaultTouched(true);
              const trimmed = vaultOwner.trim();
              if (!trimmed) {
                schedulePoliteAnnouncement(
                  "Bóveda Solana Devnet: Ingresa la dirección pública de tu bóveda Solana (AgentVault)."
                );
              } else if (!isValidSolanaAddress(trimmed)) {
                schedulePoliteAnnouncement(
                  "Bóveda Solana Devnet: Dirección Solana inválida. Debe tener entre 32 y 44 caracteres Base58."
                );
              }
            }}
            className={`w-full rounded-xl border bg-[#181818] px-3.5 py-2.5 font-mono text-sm text-[#F5F5F5] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 ${
              vaultError
                ? "border-red-500 focus:ring-red-500/40"
                : "border-[#333333] focus:border-[#00AF71] focus:ring-[#00AF71]/30"
            }`}
          />
          {vaultError ? (
            <p
              id="vault-owner-error"
              className="text-xs font-medium text-red-400"
            >
              {vaultError}
            </p>
          ) : (
            <p id="vault-owner-help" className="text-xs text-[#A3A3A3]">
              El contrato principal de Ven&amp;Pay liquida cada llamada MCP en
              Solana Devnet.
            </p>
          )}
        </div>

        {/* Amount Tiers */}
        <fieldset className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <legend className="text-sm font-semibold text-[#F5F5F5]">
              Monto de recarga
            </legend>
            <button
              type="button"
              onClick={handleCustomAmount}
              className="rounded-lg border border-[#333333] bg-[#2A2A2A] px-3 py-1.5 text-xs font-medium text-[#00AF71] hover:border-[#00AF71]/60"
            >
              Otro monto
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {PRESET_TIERS.map((tier) => {
              const active = selectedUsd === tier.usd;
              return (
                <button
                  key={tier.usd}
                  type="button"
                  onClick={() => setSelectedUsd(tier.usd)}
                  aria-pressed={active}
                  className={`relative flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition ${
                    active
                      ? "border-[#00AF71] bg-[#00AF71]/15 text-[#F5F5F5]"
                      : "border-[#333333] bg-[#181818] text-[#A3A3A3] hover:border-[#4B5563]"
                  }`}
                >
                  {tier.highlight ? (
                    <span className="mb-0.5 rounded-full bg-[#00AF71] px-2 py-0.5 text-[10px] font-semibold text-[#181818]">
                      {tier.highlight}
                    </span>
                  ) : null}
                  <span className="text-lg font-bold text-[#F5F5F5]">
                    {tier.label}
                  </span>
                  <span className="text-[11px] text-[#A3A3A3]">
                    ~{tier.callsApprox} llamadas
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#333333] bg-[#181818] px-3.5 py-2.5 text-xs">
            <span className="text-[#A3A3A3]">Equivalente estimado en Bs:</span>
            <strong className="text-sm font-semibold text-[#F5F5F5]">
              Bs. {estimatedBs} ({selectedUsd.toFixed(2)} USDC)
            </strong>
          </div>
        </fieldset>

        {/* Payment Method */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-[#F5F5F5]">
            Método de pago en Coco
          </legend>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod("polygon_usdc")}
              aria-pressed={paymentMethod === "polygon_usdc"}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                paymentMethod === "polygon_usdc"
                  ? "border-[#00AF71] bg-[#00AF71]/15"
                  : "border-[#333333] bg-[#181818]"
              }`}
            >
              <span className="text-sm font-semibold text-[#F5F5F5]">
                USDC Polygon
              </span>
              <span className="text-[11px] text-[#A3A3A3]">
                Gas patrocinado + auto-swap
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod("pago_movil_bs")}
              aria-pressed={paymentMethod === "pago_movil_bs"}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                paymentMethod === "pago_movil_bs"
                  ? "border-[#00AF71] bg-[#00AF71]/15"
                  : "border-[#333333] bg-[#181818]"
              }`}
            >
              <span className="text-sm font-semibold text-[#F5F5F5]">
                Pago Móvil (Bs)
              </span>
              <span className="text-[11px] text-[#A3A3A3]">
                Tasa en vivo + escrow
              </span>
            </button>
          </div>
        </fieldset>

        {/* Feedback Banners */}
        {feedbackError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
          >
            {feedbackError}
          </div>
        ) : null}

        {feedbackSuccess ? (
          <div
            role="status"
            className="rounded-xl border border-[#00AF71]/40 bg-[#00AF71]/15 px-3.5 py-2.5 text-xs text-[#D1FAE5]"
          >
            {feedbackSuccess}
          </div>
        ) : null}

        {/* Primary CTA */}
        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#00AF71] px-4 py-3 text-sm font-semibold text-[#181818] transition hover:bg-[#009862] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? "Confirmando en Coco Wallet..."
            : paymentMethod === "polygon_usdc"
              ? `Recargar $${selectedUsd.toFixed(2)} USDC en Polygon`
              : `Pagar $${selectedUsd.toFixed(2)} vía Pago Móvil (Bs)`}
        </button>
      </form>

      {/* Spend Threshold Push Notifications */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[#333333] bg-[#222222] p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Alertas de saldo bajo
            </h2>
            <p className="text-xs text-[#A3A3A3]">
              Recibe avisos push en Coco Wallet antes de que tu agente se quede
              sin liquidez.
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              alertState.enabled
                ? "bg-[#00AF71]/15 text-[#00AF71]"
                : "bg-[#181818] text-[#A3A3A3]"
            }`}
          >
            {alertState.enabled ? "Activas" : "Desactivadas"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {ALERT_THRESHOLDS.map((threshold) => {
            const active = alertThreshold === threshold;
            return (
              <button
                key={threshold}
                type="button"
                onClick={() => setAlertThreshold(threshold)}
                aria-pressed={active}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-[#00AF71] bg-[#00AF71]/15 text-[#00AF71]"
                    : "border-[#333333] bg-[#181818] text-[#A3A3A3]"
                }`}
              >
                &lt; ${threshold.toFixed(2)}
              </button>
            );
          })}
        </div>

        {alertState.pushPermission === "denied" ? (
          <p className="text-xs text-amber-300">
            El permiso push del sistema está desactivado; verás las alertas en el
            centro de notificaciones de Coco Wallet.
          </p>
        ) : null}

        <button
          type="button"
          disabled={enablingAlerts}
          onClick={handleEnableSpendAlerts}
          className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#00AF71]/60 bg-[#181818] px-4 py-2.5 text-sm font-medium text-[#00AF71] transition hover:bg-[#00AF71]/10 disabled:opacity-60"
        >
          {enablingAlerts
            ? "Activando alertas..."
            : alertState.enabled
              ? `Actualizar alerta (< $${alertThreshold.toFixed(2)})`
              : "Activar alertas en Coco Wallet"}
        </button>
      </section>

      {/* Receipts & Cross-Chain Confirmations */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[#333333] bg-[#222222] p-4">
        <h2 className="text-base font-semibold text-[#F5F5F5]">
          Recibos recientes
        </h2>
        {receipts.length === 0 ? (
          <p className="text-xs text-[#A3A3A3]">
            Aún no has realizado recargas desde este dispositivo. Cada pago
            mostrará su hash en Polygonscan y el crédito Devnet en Solana
            Explorer.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {receipts.map((item) => (
              <li
                key={item.cocoTxHash}
                className="flex flex-col gap-1.5 rounded-xl border border-[#333333] bg-[#181818] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F5F5F5]">
                    ${item.amountUsd.toFixed(2)} USD ·{" "}
                    {item.paymentMethod === "polygon_usdc"
                      ? "USDC Polygon"
                      : "Pago Móvil"}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      item.synced
                        ? "bg-[#00AF71]/15 text-[#00AF71]"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {item.synced ? "Acreditado" : "Pendiente gateway"}
                  </span>
                </div>
                {item.amountBs ? (
                  <p className="text-[#A3A3A3]">
                    Monto liquidado: Bs. {item.amountBs.toFixed(2)}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href={buildPolygonscanTxUrl(item.cocoTxHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[#00AF71] underline underline-offset-2"
                  >
                    Ver en Polygonscan
                  </a>
                  {item.solanaExplorerUrl ? (
                    <a
                      href={item.solanaExplorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#00AF71] underline underline-offset-2"
                    >
                      Crédito Solana Devnet
                    </a>
                  ) : null}
                  {!item.synced ? (
                    <button
                      type="button"
                      onClick={() => void handleRetryReceiptSync(item)}
                      className="font-medium text-amber-300 underline underline-offset-2"
                    >
                      Reintentar acreditación
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
