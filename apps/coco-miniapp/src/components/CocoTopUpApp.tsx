"use client";

import type { PagoMovilBeneficiary } from "@cocowallet/miniapp-sdk";
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { VenPayLogo } from "@/components/VenPayLogo";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  type CocoTopUpStatus,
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
  status: CocoTopUpStatus | string;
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
    const rate =
      Number.isFinite(VES_RATE_ESTIMATE) && VES_RATE_ESTIMATE > 0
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
        status: syncResult.receipt?.status ?? (syncResult.synced ? "credited" : "pending"),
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
      status: syncResult.receipt?.status ?? (syncResult.synced ? "credited" : "pending"),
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
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#00AF71] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#181818]"
      >
        Ir al contenido principal
      </a>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-5"
      >
        <div aria-live="polite" className="sr-only">
          {liveAnnouncement}
        </div>

        {/* Brand & Session Header */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <VenPayLogo className="h-11 w-11 shrink-0" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#00AF71]">
                    Ven&amp;Pay · Coco Wallet
                  </p>
                  <h1 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
                    Recarga tu Agente MCP
                  </h1>
                </div>
              </div>

              <Badge variant={session.inWebView ? "default" : "secondary"}>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    session.inWebView ? "bg-[#00AF71]" : "bg-[#A3A3A3]"
                  }`}
                />
                {session.inWebView ? "Polygon · Chain 137" : "Vista previa web"}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-[#A3A3A3]">
              Paga en <strong className="text-[#F5F5F5]">USDC (Polygon)</strong> o{" "}
              <strong className="text-[#F5F5F5]">Pago Móvil (Bs)</strong> desde
              Venezuela y acredita saldo al instante en tu{" "}
              <code className="rounded bg-[#181818] px-1.5 py-0.5 text-xs text-[#00AF71]">
                AgentVault
              </code>{" "}
              de <strong className="text-[#F5F5F5]">Solana Devnet</strong>.
            </p>

            {session.address ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#333333] bg-[#181818] px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#A3A3A3]">
                  <Wallet className="h-3.5 w-3.5 text-[#00AF71]" aria-hidden="true" />
                  Cuenta Coco{session.userName ? ` (${session.userName})` : ""}:
                </span>
                <code className="font-mono text-[#F5F5F5]">
                  {shortenAddress(session.address)}
                </code>
              </div>
            ) : (
              <Alert>
                Modo seguro fuera del WebView móvil (protegido contra{" "}
                <code className="text-[#F5F5F5]">NO_BRIDGE</code>). Para firmar
                pagos reales, ábrela dentro de Coco Wallet.
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Main Top-Up Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#00AF71]" aria-hidden="true" />
              Recargar bóveda Solana
            </CardTitle>
            <CardDescription>
              El contrato principal de Ven&amp;Pay liquida llamadas MCP en Solana Devnet.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              noValidate
              onSubmit={handleSubmitTopUp}
              className="flex flex-col gap-4"
            >
              {/* Step 1: Solana Vault Link */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="vault-owner-input"
                  className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]"
                >
                  <Badge variant="solid" className="px-1.5 py-0 text-[10px]">
                    1
                  </Badge>
                  Bóveda Solana Devnet (Owner Address)
                </label>
                <Input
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
                  className={`font-mono ${
                    vaultError
                      ? "border-red-500 focus:ring-2 focus:ring-red-500/40"
                      : "focus:border-[#00AF71]"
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
                    Tu agente en Antigravity u OpenCode gastará de este saldo bajo su{" "}
                    <code className="text-[#F5F5F5]">max_per_call</code>.
                  </p>
                )}
              </div>

              <Separator />

              {/* Step 2: Amount Tiers */}
              <fieldset className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <legend className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                    <Badge variant="solid" className="px-1.5 py-0 text-[10px]">
                      2
                    </Badge>
                    Monto de recarga
                  </legend>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCustomAmount}
                  >
                    Otro monto
                  </Button>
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
                        className={`relative flex min-h-[74px] flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition ${
                          active
                            ? "border-[#00AF71] bg-[#00AF71]/15 text-[#F5F5F5]"
                            : "border-[#333333] bg-[#181818] text-[#A3A3A3] hover:border-[#4B5563]"
                        }`}
                      >
                        {tier.highlight ? (
                          <Badge variant="solid" className="mb-1 px-2 py-0 text-[10px]">
                            {tier.highlight}
                          </Badge>
                        ) : null}
                        <span className="text-lg font-bold tabular-nums text-[#F5F5F5]">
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
                  <strong className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                    Bs. {estimatedBs} ({selectedUsd.toFixed(2)} USDC)
                  </strong>
                </div>
              </fieldset>

              <Separator />

              {/* Step 3: Payment Method (Accessible Radix Tabs) */}
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <Badge variant="solid" className="px-1.5 py-0 text-[10px]">
                    3
                  </Badge>
                  Método de pago en Coco
                </p>

                <Tabs
                  value={paymentMethod}
                  onValueChange={(val) =>
                    setPaymentMethod(val as CocoPaymentMethod)
                  }
                >
                  <TabsList aria-label="Método de pago en Coco Wallet">
                    <TabsTrigger value="polygon_usdc">
                      <span className="font-semibold text-[#F5F5F5]">
                        USDC Polygon
                      </span>
                      <span className="text-[11px] text-[#A3A3A3]">
                        Gas patrocinado
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="pago_movil_bs">
                      <span className="font-semibold text-[#F5F5F5]">
                        Pago Móvil (Bs)
                      </span>
                      <span className="text-[11px] text-[#A3A3A3]">
                        Tasa + escrow
                      </span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="polygon_usdc">
                    <p className="text-[#A3A3A3]">
                      Transfiere USDC nativo en Polygon (Chain 137) con conversión
                      automática (<code className="text-[#F5F5F5]">requiredFunds</code>) si
                      tienes saldo en otra red soportada.
                    </p>
                  </TabsContent>
                  <TabsContent value="pago_movil_bs">
                    <p className="text-[#A3A3A3]">
                      Coco muestra la tasa VES/USD en tiempo real y protege la orden en{" "}
                      <code className="text-[#F5F5F5]">CocoBankEscrow</code> hasta confirmar
                      la acreditación bancaria.
                    </p>
                  </TabsContent>
                </Tabs>
              </div>

              {/* Feedback Banners */}
              {feedbackError ? (
                <Alert role="alert" variant="destructive">
                  {feedbackError}
                </Alert>
              ) : null}

              {feedbackSuccess ? (
                <Alert role="status" variant="success">
                  {feedbackSuccess}
                </Alert>
              ) : null}

              {/* Primary CTA */}
              <Button type="submit" size="lg" disabled={submitting} className="w-full">
                {submitting
                  ? "Confirmando en Coco Wallet..."
                  : paymentMethod === "polygon_usdc"
                    ? `Recargar $${selectedUsd.toFixed(2)} USDC en Polygon`
                    : `Pagar $${selectedUsd.toFixed(2)} vía Pago Móvil (Bs)`}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Spend Threshold Push Notifications */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#00AF71]" aria-hidden="true" />
                  Alertas de saldo bajo
                </CardTitle>
                <CardDescription>
                  Avisos push en Coco Wallet antes de que tu agente se quede sin saldo.
                </CardDescription>
              </div>
              <Badge variant={alertState.enabled ? "default" : "secondary"}>
                {alertState.enabled ? "Activas" : "Desactivadas"}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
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
                El permiso push del sistema está desactivado; verás las alertas en el
                centro de notificaciones de Coco Wallet.
              </p>
            ) : null}

            <Button
              type="button"
              variant="outline"
              disabled={enablingAlerts}
              onClick={handleEnableSpendAlerts}
              className="w-full border-[#00AF71]/60 text-[#00AF71] hover:bg-[#00AF71]/10"
            >
              {enablingAlerts
                ? "Activando alertas..."
                : alertState.enabled
                  ? `Actualizar alerta (< $${alertThreshold.toFixed(2)})`
                  : "Activar alertas en Coco Wallet"}
            </Button>
          </CardContent>
        </Card>

        {/* Receipts & Cross-Chain Confirmations */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#00AF71]" aria-hidden="true" />
              Recibos recientes
            </CardTitle>
          </CardHeader>

          <CardContent>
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
                      <span className="font-semibold tabular-nums text-[#F5F5F5]">
                        ${item.amountUsd.toFixed(2)} USD ·{" "}
                        {item.paymentMethod === "polygon_usdc"
                          ? "USDC Polygon"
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
                        {item.synced ? "Acreditado" : "Pendiente gateway"}
                      </Badge>
                    </div>
                    {item.amountBs ? (
                      <p className="tabular-nums text-[#A3A3A3]">
                        Monto liquidado: Bs. {item.amountBs.toFixed(2)}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-3 pt-1">
                      <a
                        href={buildPolygonscanTxUrl(item.cocoTxHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[#00AF71] underline underline-offset-2"
                      >
                        Ver en Polygonscan
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      {item.solanaExplorerUrl ? (
                        <a
                          href={item.solanaExplorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[#00AF71] underline underline-offset-2"
                        >
                          Crédito Solana Devnet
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
                          Reintentar acreditación
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
