"use client";

import type { PagoMovilBeneficiary } from "@cocowallet/miniapp-sdk";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CocoPreviewDemo } from "@/components/CocoPreviewDemo";
import { VenPayLogo } from "@/components/VenPayLogo";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { loadCocoStartupState, shouldShowPreviewDemo } from "@/lib/coco-startup";
import {
  isInCocoWebView,
  parseCustomUsdAmount,
  resolveUsableTreasuryAddress,
  TREASURY_UNAVAILABLE_MESSAGE,
} from "@/lib/coco-utils";
import {
  buildPolygonscanTxUrl,
  buildSolanaExplorerTxUrl,
  submitTopUpReceipt,
  type CocoPaymentMethod,
  type CocoTopUpStatus,
} from "@/lib/topup-client";
import { resolveVenPayApiBaseUrl } from "@/lib/api-base-url";
import {
  calculateVesEquivalent,
  formatVes,
  type VesRateQuote,
} from "@/lib/ves-rate";

interface TopUpPreset {
  usd: number;
  label: string;
  callsLabel: string;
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
  status: CocoTopUpStatus | string;
  synced: boolean;
  syncError?: string;
  solanaVaultOwner: string;
}

interface ScopedFeedback {
  variant: "info" | "success" | "destructive";
  text: string;
}

const PRESET_TIERS: readonly TopUpPreset[] = [
  { usd: 1, label: "$1", callsLabel: "para probar" },
  { usd: 3, label: "$3", callsLabel: "uso puntual" },
  { usd: 5, label: "$5", callsLabel: "más margen" },
];

const ALERT_THRESHOLDS = [0.5, 1, 2] as const;

const STORAGE_VAULT_KEY = "venpay_coco_solana_vault_owner";
const STORAGE_RECEIPTS_KEY = "venpay_coco_topup_receipts";

const API_BASE_URL = resolveVenPayApiBaseUrl();

const TREASURY_POLYGON_ADDRESS = resolveUsableTreasuryAddress(
  process.env.NEXT_PUBLIC_COCO_TREASURY_POLYGON_ADDRESS
);
const USDC_TOPUPS_ENABLED = TREASURY_POLYGON_ADDRESS !== null;

const PAGO_MOVIL_BENEFICIARY: PagoMovilBeneficiary = {
  phone: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_PHONE || "04141234567",
  documentId: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_DOCUMENT || "J501234567",
  bankCode: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_BANK_CODE || "0102",
  bankName:
    process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_BANK_NAME || "Banco de Venezuela",
  name: process.env.NEXT_PUBLIC_VENPAY_PAGO_MOVIL_NAME || "VenPay Labs CA",
};

function shortenAddress(value: string, head = 5, tail = 4): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

function estimateCallsLabel(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

export function CocoTopUpApp() {
  const [session, setSession] = useState<CocoSessionInfo>({
    inWebView: false,
    address: null,
    chainId: 137,
    userName: null,
    phoneVerified: false,
  });
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionReloadKey, setSessionReloadKey] = useState(0);
  const [vaultOwner, setVaultOwner] = useState("");
  const [vaultTouched, setVaultTouched] = useState(false);
  const [selectedUsd, setSelectedUsd] = useState<number>(3);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customUsdText, setCustomUsdText] = useState("");
  const [customUsdError, setCustomUsdError] = useState<string | null>(null);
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
  const [checkoutFeedback, setCheckoutFeedback] = useState<ScopedFeedback | null>(
    null
  );
  const [alertFeedback, setAlertFeedback] = useState<ScopedFeedback | null>(null);
  const [receipts, setReceipts] = useState<TopUpReceiptItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [vesRate, setVesRate] = useState<{
    status: "loading" | "ready" | "error";
    quote: VesRateQuote | null;
  }>({ status: "loading", quote: null });

  const vaultInputRef = useRef<HTMLInputElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadVesRate = useCallback(async (signal?: { cancelled: boolean }) => {
    setVesRate((prev) => ({ status: "loading", quote: prev.quote }));
    try {
      const res = await fetch("/api/ves-rate", {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        if (!signal?.cancelled) {
          setVesRate({ status: "error", quote: null });
        }
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        rate?: unknown;
        source?: unknown;
        updatedAt?: unknown;
      };
      if (
        json.ok &&
        typeof json.rate === "number" &&
        Number.isFinite(json.rate) &&
        json.rate > 0
      ) {
        if (!signal?.cancelled) {
          setVesRate({
            status: "ready",
            quote: {
              rate: json.rate,
              source: typeof json.source === "string" ? json.source : "BCV",
              updatedAt:
                typeof json.updatedAt === "string"
                  ? json.updatedAt
                  : new Date().toISOString(),
            },
          });
        }
        return;
      }
      if (!signal?.cancelled) {
        setVesRate({ status: "error", quote: null });
      }
    } catch {
      if (!signal?.cancelled) {
        setVesRate({ status: "error", quote: null });
      }
    }
  }, []);

  useEffect(() => {
    try {
      const vaultParam = new URLSearchParams(window.location.search).get("vault");
      if (vaultParam && isValidSolanaAddress(vaultParam)) {
        const cleanParam = vaultParam.trim();
        setVaultOwner(cleanParam);
        window.localStorage.setItem(STORAGE_VAULT_KEY, cleanParam);
      } else {
        const savedVault = window.localStorage.getItem(STORAGE_VAULT_KEY);
        if (savedVault) {
          setVaultOwner(savedVault);
        }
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

    const token = { cancelled: false };
    (async () => {
      const inCocoWebView = isInCocoWebView();
      const startup = await loadCocoStartupState({
        inCocoWebView,
        loadSession: getCocoSession,
        loadAlerts: getSpendAlertState,
        fallbackSession: {
          inWebView: inCocoWebView,
          address: null,
          chainId: 137,
          userName: null,
          phoneVerified: false,
        },
      });
      if (!token.cancelled) {
        setSession(startup.session);
        setAlertState(startup.alerts as SpendAlertState);
        setSessionError(startup.sessionError);
        setSessionReady(true);
      }
    })();

    void loadVesRate(token);

    return () => {
      token.cancelled = true;
      if (announceTimerRef.current) {
        clearTimeout(announceTimerRef.current);
      }
    };
  }, [loadVesRate, sessionReloadKey]);

  const vaultError = useMemo(() => {
    if (!vaultTouched) return null;
    const trimmed = vaultOwner.trim();
    if (!trimmed) {
      return "Ingresa la dirección de tu billetera Solana.";
    }
    if (!isValidSolanaAddress(trimmed)) {
      return "Esa dirección Solana no es válida.";
    }
    return null;
  }, [vaultOwner, vaultTouched]);

  const vaultIsValid = useMemo(
    () => vaultOwner.trim().length > 0 && isValidSolanaAddress(vaultOwner),
    [vaultOwner]
  );

  const estimatedBsFormatted = useMemo(() => {
    if (!vesRate.quote) return null;
    return formatVes(calculateVesEquivalent(selectedUsd, vesRate.quote.rate));
  }, [selectedUsd, vesRate.quote]);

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

  const handlePasteVault = async () => {
    setCheckoutFeedback(null);
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      vaultInputRef.current?.focus();
      setCheckoutFeedback({
        variant: "info",
        text: "Pega tu dirección directamente en el campo Billetera Solana.",
      });
      return;
    }

    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        vaultInputRef.current?.focus();
        setCheckoutFeedback({
          variant: "info",
          text: "El portapapeles está vacío.",
        });
        return;
      }
      persistVaultOwner(text);
      setVaultTouched(true);
      if (isValidSolanaAddress(text)) {
        schedulePoliteAnnouncement("Billetera Solana válida pegada.");
      } else {
        schedulePoliteAnnouncement("Billetera Solana: esa dirección no es válida.");
      }
    } catch {
      vaultInputRef.current?.focus();
      setCheckoutFeedback({
        variant: "info",
        text: "No se pudo leer el portapapeles; pega tu dirección manualmente.",
      });
    }
  };

  const handleClearVault = () => {
    persistVaultOwner("");
    setVaultTouched(false);
    setLiveAnnouncement("");
    vaultInputRef.current?.focus();
  };

  const saveReceipt = (item: TopUpReceiptItem) => {
    setReceipts((prev) => {
      const next = [
        item,
        ...prev.filter((r) => r.cocoTxHash !== item.cocoTxHash),
      ].slice(0, 6);
      try {
        window.localStorage.setItem(STORAGE_RECEIPTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleCustomAmount = async () => {
    setCheckoutFeedback(null);
    setCustomUsdError(null);

    if (session.inWebView) {
      try {
        const custom = await requestCustomAmountInWallet(selectedUsd);
        if (custom !== null && custom > 0) {
          setSelectedUsd(Number(custom.toFixed(2)));
          setShowCustomInput(false);
        }
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.startsWith("TIMEOUT:") && !msg.startsWith("NO_BRIDGE:")) {
          setCheckoutFeedback({ variant: "destructive", text: parseCocoSdkError(err) });
          return;
        }
      }
    }

    setShowCustomInput((prev) => {
      const next = !prev;
      if (next) {
        setCustomUsdText(selectedUsd.toFixed(2).replace(/\.00$/, ""));
        setTimeout(() => customInputRef.current?.focus(), 0);
      }
      return next;
    });
  };

  const handleCustomUsdChange = (value: string) => {
    setCustomUsdText(value);
    setCustomUsdError(null);
    const parsed = parseCustomUsdAmount(value);
    if (parsed !== null) {
      setSelectedUsd(parsed);
    }
  };

  const handleCustomUsdBlur = () => {
    if (!customUsdText.trim()) return;
    const parsed = parseCustomUsdAmount(customUsdText);
    if (parsed === null) {
      setCustomUsdError("Ingresa un monto entre $0.50 y $50.00.");
    } else {
      setSelectedUsd(parsed);
      setCustomUsdError(null);
    }
  };

  const handleSubmitTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutFeedback(null);
    setVaultTouched(true);

    if (showCustomInput && customUsdText.trim()) {
      const parsed = parseCustomUsdAmount(customUsdText);
      if (parsed === null) {
        setCustomUsdError("Ingresa un monto entre $0.50 y $50.00.");
        customInputRef.current?.focus();
        return;
      }
    }

    const trimmedVault = vaultOwner.trim();
    if (!trimmedVault || !isValidSolanaAddress(trimmedVault)) {
      const msg = !trimmedVault
        ? "Ingresa la dirección de tu billetera Solana."
        : "Esa dirección Solana no es válida.";
      schedulePoliteAnnouncement(`Billetera Solana: ${msg}`);
      vaultInputRef.current?.focus();
      return;
    }

    if (!session.inWebView) {
      setCheckoutFeedback({
        variant: "info",
        text: "Abre Ven&Pay dentro de Coco Wallet para confirmar este pago.",
      });
      return;
    }

    if (paymentMethod === "polygon_usdc" && !TREASURY_POLYGON_ADDRESS) {
      setCheckoutFeedback({
        variant: "info",
        text: TREASURY_UNAVAILABLE_MESSAGE,
      });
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
        if (!TREASURY_POLYGON_ADDRESS) {
          throw new Error(`TREASURY_UNAVAILABLE: ${TREASURY_UNAVAILABLE_MESSAGE}`);
        }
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
        status: syncResult.receipt?.status ?? (syncResult.synced ? "credited" : "pending"),
        synced: syncResult.synced,
        syncError: syncResult.errorMessage,
        solanaVaultOwner: trimmedVault,
      };
      saveReceipt(receiptItem);

      if (syncResult.synced) {
        setCheckoutFeedback({
          variant: "success",
          text: `Recarga de $${selectedUsd.toFixed(2)} acreditada en tu billetera Solana.`,
        });
      } else {
        setCheckoutFeedback({
          variant: "success",
          text: `Pago confirmado (${shortenAddress(cocoTxHash)}). ${syncResult.errorMessage ?? ""}`,
        });
      }
    } catch (err) {
      setCheckoutFeedback({
        variant: "destructive",
        text: parseCocoSdkError(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryReceiptSync = async (item: TopUpReceiptItem) => {
    setCheckoutFeedback(null);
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
      status: syncResult.receipt?.status ?? (syncResult.synced ? "credited" : "pending"),
      synced: syncResult.synced,
      syncError: syncResult.errorMessage,
    });
  };

  const handleEnableSpendAlerts = async () => {
    setAlertFeedback(null);
    setVaultTouched(true);

    const trimmedVault = vaultOwner.trim();
    if (!trimmedVault || !isValidSolanaAddress(trimmedVault)) {
      vaultInputRef.current?.focus();
      setAlertFeedback({
        variant: "info",
        text: "Primero ingresa arriba tu billetera Solana para asociar las alertas.",
      });
      return;
    }

    if (!session.inWebView) {
      setAlertFeedback({
        variant: "info",
        text: "Abre Ven&Pay dentro de Coco Wallet para activar las alertas.",
      });
      return;
    }

    setEnablingAlerts(true);
    try {
      const nextState = await enableAndScheduleSpendAlert({
        vaultOwner: trimmedVault,
        thresholdUsd: alertThreshold,
      });
      setAlertState(nextState);
      setAlertFeedback({
        variant: "success",
        text: `Alertas activadas para saldo menor a $${alertThreshold.toFixed(2)} USD.`,
      });
    } catch (err) {
      setAlertFeedback({
        variant: "destructive",
        text: parseCocoSdkError(err),
      });
    } finally {
      setEnablingAlerts(false);
    }
  };

  if (!sessionReady) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md items-center justify-center px-4 py-8">
        <p className="text-sm text-[#A3A3A3]">Cargando Ven&amp;Pay...</p>
      </main>
    );
  }

  if (shouldShowPreviewDemo(session.inWebView)) {
    return <CocoPreviewDemo />;
  }

  if (sessionError) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 py-8">
        <p className="text-center text-sm leading-relaxed text-[#F5F5F5]">
          No pudimos abrir tu sesión de Coco Wallet. Tus recibos siguen en este
          dispositivo.
        </p>
        <Button
          type="button"
          size="lg"
          onClick={() => {
            setSessionReady(false);
            setSessionError(null);
            setSessionReloadKey((value) => value + 1);
          }}
        >
          Reintentar
        </Button>
      </main>
    );
  }

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#00AF71] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#181818]"
      >
        Ir al contenido principal
      </a>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-3 md:my-6 md:rounded-[28px] md:border md:border-[#2E2E2E] md:bg-[#1E1E1E] md:p-5 md:shadow-2xl"
      >
        <div aria-live="polite" className="sr-only">
          {liveAnnouncement}
        </div>

        {/* Compact Single-Row Header */}
        <header className="flex items-center justify-between gap-2 py-1">
          <div className="flex items-center gap-2.5">
            <VenPayLogo className="h-8 w-8 shrink-0" />
            <h1 className="text-base font-bold tracking-tight text-[#F5F5F5]">
              Ven&amp;Pay
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {session.address ? (
              <span className="rounded-full border border-[#333333] bg-[#222222] px-2.5 py-1 font-mono text-[11px] text-[#A3A3A3]">
                {shortenAddress(session.address)}
              </span>
            ) : null}
            <Badge variant={session.inWebView ? "default" : "secondary"}>
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  session.inWebView ? "bg-[#00AF71]" : "bg-[#A3A3A3]"
                }`}
              />
              Coco Wallet
            </Badge>
          </div>
        </header>

        <p className="px-1 text-sm leading-relaxed text-[#A3A3A3]">
          Recarga saldo para pagar solo las herramientas que uses.
        </p>

        {/* Primary checkout card */}
        <Card>
          <CardContent className="pt-4">
            <form
              noValidate
              onSubmit={handleSubmitTopUp}
              className="flex flex-col gap-3.5"
            >
              {/* Payment Method Segmented Control */}
              <Tabs
                value={paymentMethod}
                onValueChange={(val) =>
                  setPaymentMethod(val as CocoPaymentMethod)
                }
              >
                <TabsList aria-label="Método de pago">
                  <TabsTrigger
                    value="polygon_usdc"
                    className="items-center text-center"
                  >
                    <span className="font-semibold">USDC</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="pago_movil_bs"
                    className="items-center text-center"
                  >
                    <span className="font-semibold">Pago Móvil (Bs)</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {/* Amount Presets (role=group + aria-labelledby) */}
              <div
                role="group"
                aria-labelledby="monto-label"
                className="flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    id="monto-label"
                    className="text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]"
                  >
                    Monto
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCustomAmount()}
                    className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-xs font-semibold text-[#00AF71] transition hover:bg-[#00AF71]/10"
                  >
                    {showCustomInput ? "Cerrar" : "Otro"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {PRESET_TIERS.map((tier) => {
                    const active = !showCustomInput && selectedUsd === tier.usd;
                    return (
                      <button
                        key={tier.usd}
                        type="button"
                        onClick={() => {
                          setShowCustomInput(false);
                          setCustomUsdError(null);
                          setSelectedUsd(tier.usd);
                        }}
                        aria-pressed={active}
                        className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition ${
                          active
                            ? "border-[#00AF71] bg-[#00AF71]/15 text-[#F5F5F5]"
                            : "border-[#333333] bg-[#181818] text-[#A3A3A3] hover:border-[#4B5563]"
                        }`}
                      >
                        <span className="text-lg font-bold tabular-nums text-[#F5F5F5]">
                          {tier.label}
                        </span>
                        <span className="text-[11px] text-[#A3A3A3]">
                          {tier.callsLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {showCustomInput ? (
                  <div className="flex flex-col gap-1">
                    <div className="relative flex items-center">
                      <label htmlFor="custom-usd-input" className="sr-only">
                        Monto personalizado en USD
                      </label>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 text-sm font-semibold text-[#A3A3A3]"
                      >
                        $
                      </span>
                      <Input
                        ref={customInputRef}
                        id="custom-usd-input"
                        name="customUsd"
                        type="text"
                        inputMode="decimal"
                        enterKeyHint="done"
                        placeholder="Ej. 10.00"
                        value={customUsdText}
                        aria-invalid={Boolean(customUsdError)}
                        aria-describedby={
                          customUsdError ? "custom-usd-error" : undefined
                        }
                        onChange={(e) => handleCustomUsdChange(e.target.value)}
                        onBlur={handleCustomUsdBlur}
                        className={`pl-7 pr-28 font-mono tabular-nums ${
                          customUsdError
                            ? "border-red-500 focus:ring-2 focus:ring-red-500/40"
                            : "focus:border-[#00AF71]"
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3 text-[11px] text-[#A3A3A3]">
                        {estimateCallsLabel(selectedUsd)}
                      </span>
                    </div>
                    {customUsdError ? (
                      <p
                        id="custom-usd-error"
                        className="flex items-center gap-1 text-xs font-medium text-red-400"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="sr-only">Error: </span>
                        {customUsdError}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex items-center justify-center gap-1.5 text-center text-xs tabular-nums text-[#A3A3A3]">
                  {paymentMethod === "polygon_usdc" ? (
                    <span>{selectedUsd.toFixed(2)} USDC · Sin comisión de gas</span>
                  ) : vesRate.status === "ready" && estimatedBsFormatted && vesRate.quote ? (
                    <>
                      <span>
                        ≈ Bs. {estimatedBsFormatted} · Tasa BCV (Bs. {formatVes(vesRate.quote.rate)}/$)
                      </span>
                      <button
                        type="button"
                        onClick={() => void loadVesRate()}
                        aria-label="Actualizar tasa BCV"
                        title="Actualizar tasa oficial BCV"
                        className="inline-flex min-h-[44px] min-w-[44px] -my-2 items-center justify-center rounded-lg text-[#00AF71] transition hover:bg-[#00AF71]/10"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  ) : vesRate.status === "loading" ? (
                    <span>Consultando tasa oficial BCV...</span>
                  ) : (
                    <>
                      <span>Tasa oficial al confirmar en Coco Wallet</span>
                      <button
                        type="button"
                        onClick={() => void loadVesRate()}
                        aria-label="Reintentar consulta de tasa BCV"
                        className="inline-flex min-h-[44px] min-w-[44px] -my-2 items-center justify-center rounded-lg text-[#00AF71] transition hover:bg-[#00AF71]/10"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <Separator />

              {/* Solana Wallet Input with 1-Tap Paste & Clear */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="vault-owner-input"
                  className="text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]"
                >
                  Billetera Solana <span aria-hidden="true" className="text-[#00AF71]">*</span>
                </label>
                <div className="relative flex items-center">
                  <Input
                    ref={vaultInputRef}
                    id="vault-owner-input"
                    name="vaultOwner"
                    type="text"
                    inputMode="text"
                    enterKeyHint="done"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    placeholder="Pega tu dirección Solana (7zP...)"
                    value={vaultOwner}
                    aria-invalid={Boolean(vaultError)}
                    aria-describedby={vaultError ? "vault-owner-error" : undefined}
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
                          "Billetera Solana: ingresa la dirección de tu billetera."
                        );
                      } else if (!isValidSolanaAddress(trimmed)) {
                        schedulePoliteAnnouncement(
                          "Billetera Solana: esa dirección no es válida."
                        );
                      }
                    }}
                    className={`pr-20 font-mono ${
                      vaultError
                        ? "border-red-500 focus:ring-2 focus:ring-red-500/40"
                        : vaultIsValid
                          ? "border-[#00AF71]/60 focus:border-[#00AF71]"
                          : "focus:border-[#00AF71]"
                    }`}
                  />

                  <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
                    {vaultOwner.trim() ? (
                      <>
                        {vaultIsValid ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-[#00AF71]"
                            aria-label="Dirección Solana válida"
                          />
                        ) : null}
                        <button
                          type="button"
                          onClick={handleClearVault}
                          aria-label="Limpiar dirección Solana"
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#A3A3A3] transition hover:text-[#F5F5F5]"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handlePasteVault()}
                        aria-label="Pegar dirección Solana"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#00AF71] transition hover:bg-[#00AF71]/10"
                      >
                        <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pegar</span>
                      </button>
                    )}
                  </div>
                </div>

                {vaultError ? (
                  <p
                    id="vault-owner-error"
                    className="flex items-center gap-1 text-xs font-medium text-red-400"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="sr-only">Error: </span>
                    {vaultError}
                  </p>
                ) : null}
              </div>

              {paymentMethod === "polygon_usdc" && !USDC_TOPUPS_ENABLED ? (
                <Alert role="status" variant="info">
                  {TREASURY_UNAVAILABLE_MESSAGE} Puedes recargar con Pago Móvil
                  mientras tanto.
                </Alert>
              ) : null}

              {/* Contextual Checkout Feedback */}
              {checkoutFeedback ? (
                <Alert
                  role={checkoutFeedback.variant === "destructive" ? "alert" : "status"}
                  variant={checkoutFeedback.variant}
                >
                  {checkoutFeedback.text}
                </Alert>
              ) : null}

              {/* Single Primary CTA */}
              <Button
                type="submit"
                size="lg"
                disabled={
                  submitting ||
                  (paymentMethod === "polygon_usdc" && !USDC_TOPUPS_ENABLED)
                }
                className="w-full"
              >
                {submitting
                  ? "Confirmando..."
                  : paymentMethod === "polygon_usdc" && !USDC_TOPUPS_ENABLED
                    ? "Recargas con USDC no disponibles"
                    : paymentMethod === "polygon_usdc"
                      ? `Recargar $${selectedUsd.toFixed(2)} USDC`
                      : estimatedBsFormatted
                        ? `Pagar Bs. ${estimatedBsFormatted} · Pago Móvil`
                        : `Pagar $${selectedUsd.toFixed(2)} · Pago Móvil`}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Progressive Disclosures (Secondary Actions & History) */}
        <details className="coco-disclosure rounded-2xl border border-[#333333] bg-[#222222] px-4">
          <summary className="flex min-h-[48px] items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
            <Bell className="h-4 w-4 shrink-0 text-[#00AF71]" aria-hidden="true" />
            <span>Alertas de saldo bajo</span>
            <Badge
              variant={alertState.enabled ? "default" : "secondary"}
              className="ml-auto"
            >
              {alertState.enabled ? "Activas" : "Inactivas"}
            </Badge>
          </summary>

          <div className="flex flex-col gap-3 border-t border-[#333333] py-3">
            <div className="grid grid-cols-3 gap-2">
              {ALERT_THRESHOLDS.map((threshold) => {
                const active = alertThreshold === threshold;
                return (
                  <button
                    key={threshold}
                    type="button"
                    onClick={() => setAlertThreshold(threshold)}
                    aria-pressed={active}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition ${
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
                Push del sistema desactivado; verás avisos dentro de Coco Wallet.
              </p>
            ) : null}

            {alertFeedback ? (
              <Alert
                role={alertFeedback.variant === "destructive" ? "alert" : "status"}
                variant={alertFeedback.variant}
              >
                {alertFeedback.text}
              </Alert>
            ) : null}

            <Button
              type="button"
              variant="outline"
              disabled={enablingAlerts}
              onClick={() => void handleEnableSpendAlerts()}
              className="w-full border-[#00AF71]/60 text-[#00AF71] hover:bg-[#00AF71]/10"
            >
              {enablingAlerts
                ? "Activando..."
                : alertState.enabled
                  ? `Actualizar (< $${alertThreshold.toFixed(2)})`
                  : "Activar alertas"}
            </Button>
          </div>
        </details>

        <details className="coco-disclosure rounded-2xl border border-[#333333] bg-[#222222] px-4">
          <summary className="flex min-h-[48px] items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#00AF71]"
              aria-hidden="true"
            />
            <span>Recibos</span>
            <Badge variant="secondary" className="ml-auto tabular-nums">
              {receipts.length}
            </Badge>
          </summary>

          <div className="border-t border-[#333333] py-3">
            {receipts.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">
                Sin recargas recientes en este dispositivo.
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {receipts.map((item) => (
                  <li
                    key={item.cocoTxHash}
                    className="flex flex-col gap-1.5 rounded-xl border border-[#333333] bg-[#181818] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold tabular-nums text-[#F5F5F5]">
                        ${item.amountUsd.toFixed(2)} ·{" "}
                        {item.paymentMethod === "polygon_usdc"
                          ? "USDC"
                          : "Pago Móvil"}
                      </span>
                      <Badge
                        variant={
                          item.status === "failed"
                            ? "destructive"
                            : item.synced
                              ? "default"
                              : "warning"
                        }
                      >
                        {item.synced ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : null}
                        {item.synced ? "Acreditado" : "Pendiente"}
                      </Badge>
                    </div>
                    {item.amountBs ? (
                      <p className="tabular-nums text-[#A3A3A3]">
                        Bs. {formatVes(item.amountBs)}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-3 pt-1">
                      <a
                        href={buildPolygonscanTxUrl(item.cocoTxHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[#00AF71] underline underline-offset-2"
                      >
                        Polygonscan
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      {item.solanaExplorerUrl ? (
                        <a
                          href={item.solanaExplorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[#00AF71] underline underline-offset-2"
                        >
                          Solana Explorer
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                      {!item.synced ? (
                        <button
                          type="button"
                          onClick={() => void handleRetryReceiptSync(item)}
                          className="inline-flex min-h-[44px] items-center gap-1 font-medium text-amber-300 underline underline-offset-2"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          Reintentar
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <details className="coco-disclosure rounded-xl px-2 text-xs text-[#A3A3A3]">
          <summary className="flex min-h-[44px] items-center gap-2 font-medium text-[#A3A3A3] hover:text-[#F5F5F5]">
            <span>¿Cómo funciona?</span>
          </summary>
          <p className="pb-2 pl-5 leading-relaxed text-[#A3A3A3]">
            Recargas $1, $3 o $5 y el saldo queda en tu billetera Solana para
            pagar solo las herramientas que uses. El equivalente en bolívares se
            calcula con la tasa BCV.
          </p>
        </details>
      </main>
    </>
  );
}
