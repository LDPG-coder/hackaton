"use client";

import {
  CURATED_TOOLS,
  LAMPORTS_PER_SOL,
  isCuratedToolSlug,
  type CuratedToolSlug,
  type PaymentMode,
  type X402Challenge,
} from "@venpay/shared";
import * as React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircleIcon,
  CopyIcon,
  ExternalLinkIcon,
  LockIcon,
  RefreshIcon,
  ShieldCheckIcon,
  ZapIcon,
} from "@/components/marketplace/ui/icons";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Separator,
} from "@/components/marketplace/ui/primitives";
import {
  SafePollarWalletButton,
  useSafePollar,
  useVenPayPollarConfig,
} from "@/components/pollar/VenPayPollarProvider";
import {
  AdapterError,
  DEFAULT_VENPAY_PROGRAM_ID,
  DevnetBurnerAdapter,
  PollarWalletAdapter,
  PollarWalletFundingError,
  SOLANA_FAUCET_URL,
  SandboxFundingError,
  type PollarSolanaWalletDetails,
} from "@/lib/adapters";

type RailChoice = "devnet_burner" | "pollar_solana";

type InspectorPhase = "idle" | "requesting_402" | "settling_tx" | "executing_tool" | "completed" | "error";

interface FirecrawlOutputView {
  url: string;
  title: string | null;
  description: string | null;
  markdown: string;
  summary: string;
  metadata: Record<string, unknown>;
}

interface ElevenLabsOutputView {
  audioBase64: string;
  mimeType: string;
  byteLength: number;
  charCount: number;
  voiceId: string;
  modelId: string;
}

interface SolanaAuditOutputView {
  address: string;
  network: "devnet" | "mainnet-beta";
  balanceLamports: number;
  balanceSol: number;
  existsOnChain: boolean;
  executable: boolean;
  ownerProgram: string | null;
  dataLength: number;
  tokenAccounts: Array<{
    tokenAccount: string;
    mint: string;
    uiAmountString: string;
    decimals: number;
  }>;
  recentTransactions: Array<{
    signature: string;
    slot: number;
    blockTime: number | null;
    err: unknown;
    confirmationStatus: string | null;
  }>;
  explorerUrl: string;
}

interface SuccessGatewayResponse {
  ok: true;
  tool: CuratedToolSlug;
  cached: boolean;
  latencyMs: number;
  output: unknown;
  payment: {
    signature: string;
    nonce: string;
    mode: PaymentMode;
    amountLamports: number;
    estimatedUsd: number;
    retailMonthlyUsd: number;
    savedVsMonthlyUsd: number;
    explorerUrl: string;
  };
}

interface GatewayErrorView {
  status?: number;
  code: string;
  message: string;
  faucetAddress?: string;
  faucetUrl?: string;
  explorerUrl?: string;
  suggestBurnerFallback?: boolean;
}

const INPUT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

function truncateAddress(address: string): string {
  if (address.length <= 14) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

function formatSol(lamports: number): string {
  return (lamports / LAMPORTS_PER_SOL).toFixed(4);
}

export function SandboxWorkspace({ initialTool }: { initialTool?: string }) {
  const defaultSlug: CuratedToolSlug =
    initialTool && isCuratedToolSlug(initialTool) ? initialTool : "firecrawl_scrape";

  const [selectedRail, setSelectedRail] = useState<RailChoice>("devnet_burner");
  const [selectedTool, setSelectedTool] = useState<CuratedToolSlug>(defaultSlug);

  // Burner state
  const burnerAdapter = useMemo(() => new DevnetBurnerAdapter(), []);
  const [burnerAddress, setBurnerAddress] = useState<string>("");
  const [burnerBalanceLamports, setBurnerBalanceLamports] = useState<number | null>(null);
  const [burnerBusy, setBurnerBusy] = useState(false);
  const [useVaultIfAvailable, setUseVaultIfAvailable] = useState(false);

  // Pollar state
  const pollarConfig = useVenPayPollarConfig();
  const pollar = useSafePollar();
  const [pollarBalanceLamports, setPollarBalanceLamports] = useState<number | null>(null);
  const [pollarWalletInfo, setPollarWalletInfo] = useState<PollarSolanaWalletDetails | null>(
    null
  );

  // Tool inputs
  const [scrapeUrl, setScrapeUrl] = useState("https://solana.com");
  const [onlyMainContent, setOnlyMainContent] = useState(true);
  const [ttsText, setTtsText] = useState(
    "Ven&Pay connects AI coding agents to verified MCP tools using atomic HTTP 402 micropayments on Solana Devnet."
  );
  const [auditAddress, setAuditAddress] = useState(DEFAULT_VENPAY_PROGRAM_ID);
  const [auditNetwork, setAuditNetwork] = useState<"devnet" | "mainnet-beta">("devnet");

  // Inspector & Execution state
  const [phase, setPhase] = useState<InspectorPhase>("idle");
  const [challenge, setChallenge] = useState<X402Challenge | null>(null);
  const [txResult, setTxResult] = useState<{
    signature: string;
    payerAddress: string;
    mode: PaymentMode;
    explorerUrl: string;
  } | null>(null);
  const [gatewayResult, setGatewayResult] = useState<SuccessGatewayResponse | null>(null);
  const [errorView, setErrorView] = useState<GatewayErrorView | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState<string>("");
  const [sessionCalls, setSessionCalls] = useState(0);
  const [sessionSpentUsd, setSessionSpentUsd] = useState(0);

  const selectedSpec = useMemo(
    () => CURATED_TOOLS.find((t) => t.slug === selectedTool) ?? CURATED_TOOLS[0]!,
    [selectedTool]
  );

  const refreshBurnerBalance = useCallback(async () => {
    setBurnerBusy(true);
    try {
      const { address } = await burnerAdapter.connect();
      setBurnerAddress(address);
      const balance = await burnerAdapter.getBalanceLamports(address);
      setBurnerBalanceLamports(balance);
    } catch {
      // Balance fetch may transiently fail offline
    } finally {
      setBurnerBusy(false);
    }
  }, [burnerAdapter]);

  useEffect(() => {
    void refreshBurnerBalance();
  }, [refreshBurnerBalance]);

  const refreshPollarWallet = useCallback(async () => {
    if (!pollar || !pollar.isAuthenticated) {
      setPollarWalletInfo(null);
      setPollarBalanceLamports(null);
      return;
    }
    const client = pollar.getClient();
    const adapter = new PollarWalletAdapter({ client });
    const info = adapter.getWalletInfo();
    setPollarWalletInfo(info);
    if (info) {
      try {
        const balance = await adapter.getBalanceLamports(info.address);
        setPollarBalanceLamports(balance);
      } catch {
        setPollarBalanceLamports(null);
      }
    } else {
      setPollarBalanceLamports(null);
    }
  }, [pollar]);

  useEffect(() => {
    void refreshPollarWallet();
  }, [refreshPollarWallet, pollar?.wallets]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(`Copied ${label}`);
      setTimeout(() => setCopiedNotice(""), 2400);
    } catch {
      // Ignore clipboard failures outside secure context
    }
  };

  const handleRequestBurnerAirdrop = async () => {
    setErrorView(null);
    setBurnerBusy(true);
    try {
      const res = await burnerAdapter.requestAirdrop();
      setBurnerBalanceLamports(res.balanceLamports);
    } catch (err) {
      if (err instanceof SandboxFundingError) {
        setErrorView({
          code: err.code,
          message: err.message,
          faucetAddress: err.address,
          faucetUrl: err.faucetUrl,
        });
      } else {
        setErrorView({
          code: "AIRDROP_FAILED",
          message: err instanceof Error ? err.message : "Failed to airdrop Devnet SOL.",
        });
      }
    } finally {
      setBurnerBusy(false);
    }
  };

  const handleResetBurner = () => {
    const { address } = burnerAdapter.resetBurner();
    setBurnerAddress(address);
    setBurnerBalanceLamports(0);
    setErrorView(null);
    void refreshBurnerBalance();
  };

  const buildToolRequestBody = (): Record<string, unknown> => {
    if (selectedTool === "firecrawl_scrape") {
      return {
        url: scrapeUrl.trim(),
        formats: ["markdown"],
        onlyMainContent,
      };
    }
    if (selectedTool === "elevenlabs_tts") {
      return {
        text: ttsText,
      };
    }
    return {
      address: auditAddress.trim(),
      network: auditNetwork,
      recentTxLimit: 5,
    };
  };

  const handleRunTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorView(null);
    setChallenge(null);
    setTxResult(null);
    setGatewayResult(null);
    setShowRawJson(false);

    if (selectedTool === "elevenlabs_tts" && (ttsText.trim().length === 0 || ttsText.trim().length > 300)) {
      setPhase("error");
      setErrorView({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "ElevenLabs demo text must be between 1 and 300 characters.",
      });
      return;
    }

    const requestBody = buildToolRequestBody();
    setPhase("requesting_402");

    try {
      // Step 1: Unpaid request -> HTTP 402 Challenge
      const challengeRes = await fetch(`/api/x402/tools/${selectedTool}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-VENPAY-HARNESS": "sandbox",
        },
        body: JSON.stringify(requestBody),
      });

      const challengeJson = (await challengeRes.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;

      if (challengeRes.status !== 402) {
        setPhase("error");
        setErrorView({
          status: challengeRes.status,
          code: typeof challengeJson.error === "string" ? challengeJson.error : `HTTP_${challengeRes.status}`,
          message:
            typeof challengeJson.message === "string"
              ? challengeJson.message
              : `Expected HTTP 402 challenge, received HTTP ${challengeRes.status}.`,
        });
        return;
      }

      const x402Challenge = challengeJson as unknown as X402Challenge;
      setChallenge(x402Challenge);
      setPhase("settling_tx");

      // Step 2: Settle on Solana Devnet via selected rail
      let settlementSignature: string;
      let payerAddress: string;
      let explorerUrl: string;
      let paymentMode: PaymentMode;

      if (selectedRail === "pollar_solana") {
        if (!pollarConfig.configured || !pollar) {
          throw new AdapterError(
            "WALLET_NOT_CONNECTED",
            "Pollar API key is not configured in this environment. Use 1-Click Devnet Sandbox."
          );
        }
        const client = pollar.getClient();
        const pollarAdapter = new PollarWalletAdapter({ client });
        const settlement = await pollarAdapter.settlePayment(x402Challenge);
        settlementSignature = settlement.signature;
        payerAddress = settlement.payerAddress;
        explorerUrl = settlement.explorerUrl;
        paymentMode = "direct_pay";
        void refreshPollarWallet();
      } else {
        const settlement = await burnerAdapter.settlePayment(x402Challenge, {
          useVaultIfInitialized: useVaultIfAvailable,
        });
        settlementSignature = settlement.signature;
        payerAddress = settlement.payerAddress;
        explorerUrl = settlement.explorerUrl;
        paymentMode = settlement.rail === "solana_vault" ? "vault_settle" : "sandbox_demo";
        void refreshBurnerBalance();
      }

      setTxResult({
        signature: settlementSignature,
        payerAddress,
        mode: paymentMode,
        explorerUrl,
      });

      // Step 3: Retry with X-PAYMENT header -> 200 OK real tool output
      setPhase("executing_tool");
      const paidRes = await fetch(`/api/x402/tools/${selectedTool}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-VENPAY-HARNESS": "sandbox",
          "X-PAYMENT": JSON.stringify({
            signature: settlementSignature,
            nonce: x402Challenge.nonce,
            vaultOwner: payerAddress,
            mode: paymentMode,
            harness: "sandbox",
          }),
        },
        body: JSON.stringify(requestBody),
      });

      const paidJson = (await paidRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!paidRes.ok) {
        setPhase("error");
        setErrorView({
          status: paidRes.status,
          code: typeof paidJson.error === "string" ? paidJson.error : `HTTP_${paidRes.status}`,
          message:
            typeof paidJson.message === "string"
              ? paidJson.message
              : `Gateway returned HTTP ${paidRes.status}.`,
          explorerUrl:
            typeof paidJson.explorerUrl === "string" ? paidJson.explorerUrl : explorerUrl,
        });
        return;
      }

      const successPayload = paidJson as unknown as SuccessGatewayResponse;
      setGatewayResult(successPayload);
      setPhase("completed");
      setSessionCalls((prev) => prev + 1);
      setSessionSpentUsd((prev) => prev + successPayload.payment.estimatedUsd);
    } catch (err) {
      setPhase("error");
      if (err instanceof SandboxFundingError) {
        setErrorView({
          code: err.code,
          message: err.message,
          faucetAddress: err.address,
          faucetUrl: err.faucetUrl,
        });
      } else if (err instanceof PollarWalletFundingError) {
        setErrorView({
          code: err.code,
          message: err.message,
          faucetAddress: err.address,
          faucetUrl: SOLANA_FAUCET_URL,
          suggestBurnerFallback: true,
        });
      } else if (err instanceof AdapterError) {
        setErrorView({
          code: err.code,
          message: err.message,
          suggestBurnerFallback: selectedRail === "pollar_solana",
        });
      } else {
        setErrorView({
          code: "SANDBOX_ERROR",
          message: err instanceof Error ? err.message : "Unexpected sandbox error.",
        });
      }
    }
  };

  const isRunning =
    phase === "requesting_402" || phase === "settling_tx" || phase === "executing_tool";

  return (
    <div className="flex flex-col gap-6">
      <div aria-live="polite" className="sr-only">
        {copiedNotice}
      </div>

      {/* Header */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="emerald">Solana Devnet Live</Badge>
          <Badge variant="violet">x402 HTTP 402 Protocol</Badge>
          <Badge variant="neutral">Zero User API Keys Required</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
          1-Click x402 Devnet Sandbox
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-zinc-400 sm:text-base [text-wrap:pretty]">
          Execute real paid MCP tools against the Ven&amp;Pay x402 Gateway with an instant
          browser Devnet burner wallet or Pollar Wallet. Inspect every step live: HTTP 402
          challenge, Solana Devnet settlement, Explorer link, real tool output, and SaaS savings.
        </p>
      </section>

      {/* Payment Rail Selector */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>1. Select Payment Rail</CardTitle>
              <CardDescription>
                Choose 1-Click Devnet Sandbox for instant judge testing or connect via Pollar.
              </CardDescription>
            </div>
            <div
              role="tablist"
              aria-label="Sandbox payment rails"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedRail === "devnet_burner"}
                onClick={() => setSelectedRail("devnet_burner")}
                className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  selectedRail === "devnet_burner"
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                1-Click Devnet Sandbox
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedRail === "pollar_solana"}
                onClick={() => setSelectedRail("pollar_solana")}
                className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  selectedRail === "pollar_solana"
                    ? "border-violet-500/60 bg-violet-500/15 text-violet-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                Pollar Wallet
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {selectedRail === "devnet_burner" ? (
            <div className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                    Browser Ephemeral Devnet Burner
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-zinc-900 px-2 py-1 font-mono text-xs text-emerald-300">
                      {burnerAddress ? truncateAddress(burnerAddress) : "Generating..."}
                    </code>
                    {burnerAddress && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void copyText(burnerAddress, "burner address")}
                      >
                        <CopyIcon className="h-3.5 w-3.5" />
                        Copy
                      </Button>
                    )}
                    <a
                      href={
                        burnerAddress
                          ? `https://explorer.solana.com/address/${burnerAddress}?cluster=devnet`
                          : "#"
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs font-medium text-zinc-400 hover:text-emerald-300"
                    >
                      Explorer <ExternalLinkIcon className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-right">
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                      Devnet Balance
                    </p>
                    <p className="font-mono text-sm font-semibold tabular-nums text-white">
                      {burnerBalanceLamports === null
                        ? "..."
                        : `${formatSol(burnerBalanceLamports)} SOL`}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={burnerBusy}
                    onClick={() => void handleRequestBurnerAirdrop()}
                  >
                    <ZapIcon className="h-3.5 w-3.5 text-emerald-400" />
                    {burnerBusy ? "Funding..." : "Airdrop 0.05 SOL"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={burnerBusy}
                    onClick={() => void refreshBurnerBalance()}
                    aria-label="Refresh burner balance"
                  >
                    <RefreshIcon className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={burnerBusy}
                    onClick={handleResetBurner}
                  >
                    Reset Burner
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 text-xs text-zinc-400">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useVaultIfAvailable}
                    onChange={(e) => setUseVaultIfAvailable(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
                  />
                  <span>
                    Prefer on-chain <code className="text-zinc-200">AgentVault</code> PDA if
                    initialized &amp; funded (otherwise direct x402 Memo tx)
                  </span>
                </label>
                <span>Stored locally in browser storage only</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4">
              {!pollarConfig.configured ? (
                <Alert>
                  <p className="font-semibold text-white">Pollar SDK key not configured</p>
                  <p className="mt-1 text-xs text-zinc-400">
                    Set <code className="text-zinc-200">NEXT_PUBLIC_POLLAR_API_KEY</code> in{" "}
                    <code className="text-zinc-200">.env.local</code> to mount the Pollar login
                    widget, or switch to{" "}
                    <button
                      type="button"
                      onClick={() => setSelectedRail("devnet_burner")}
                      className="font-semibold text-emerald-400 underline underline-offset-2"
                    >
                      1-Click Devnet Sandbox
                    </button>{" "}
                    for instant testing.
                  </p>
                </Alert>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="violet">Pollar ({pollarConfig.env})</Badge>
                      {pollarWalletInfo ? (
                        <Badge variant="emerald">
                          Solana · {pollarWalletInfo.custody === "external" ? "SIWS External" : "Embedded"}
                        </Badge>
                      ) : (
                        <Badge variant="amber">No Solana Wallet Connected</Badge>
                      )}
                    </div>

                    {pollarWalletInfo ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="rounded bg-zinc-900 px-2 py-1 font-mono text-xs text-violet-300">
                          {truncateAddress(pollarWalletInfo.address)}
                        </code>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void copyText(pollarWalletInfo.address, "Pollar Solana address")
                          }
                        >
                          <CopyIcon className="h-3.5 w-3.5" />
                          Copy
                        </Button>
                        <span className="font-mono text-xs text-zinc-300">
                          {pollarBalanceLamports === null
                            ? "..."
                            : `${formatSol(pollarBalanceLamports)} SOL (Devnet)`}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400">
                        Connect with Phantom/Solflare SIWS or social login via Pollar to inspect
                        your Solana wallet.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SafePollarWalletButton />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void refreshPollarWallet()}
                      aria-label="Refresh Pollar wallet balance"
                    >
                      <RefreshIcon className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Grid: Tool Execution Form + Live 5-Step Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Tool Selection & Parameters */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>2. Configure Verified MCP Tool</CardTitle>
            <CardDescription>
              Select one of the 3 curated providers registered in{" "}
              <code className="text-zinc-200">ToolRegistry</code>.
            </CardDescription>
          </CardHeader>

          <form onSubmit={(e) => void handleRunTool(e)}>
            <CardContent className="flex flex-col gap-5">
              {/* Tool selector tabs */}
              <div
                role="tablist"
                aria-label="Curated MCP tools"
                className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1"
              >
                {CURATED_TOOLS.map((tool) => {
                  const active = tool.slug === selectedTool;
                  return (
                    <button
                      key={tool.slug}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedTool(tool.slug);
                        setErrorView(null);
                      }}
                      className={`flex min-h-[44px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                        active
                          ? "border-emerald-500/60 bg-emerald-500/15 text-white"
                          : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold">{tool.name}</p>
                        <p className="font-mono text-[11px] text-zinc-400">{tool.slug}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xs font-semibold text-emerald-300">
                          {tool.priceSol} SOL
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          ~${tool.estimatedUsd.toFixed(3)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <Separator />

              {/* Tool-specific form */}
              {selectedTool === "firecrawl_scrape" && (
                <div className="flex flex-col gap-3">
                  <label htmlFor="firecrawl-url" className="text-xs font-semibold text-zinc-300">
                    Public URL to Scrape (SSRF-Protected)
                  </label>
                  <input
                    id="firecrawl-url"
                    type="url"
                    required
                    value={scrapeUrl}
                    onChange={(e) => setScrapeUrl(e.target.value)}
                    placeholder="https://solana.com"
                    className={INPUT_CLASS}
                  />
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                    <input
                      type="checkbox"
                      checked={onlyMainContent}
                      onChange={(e) => setOnlyMainContent(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
                    />
                    <span>Extract main content only (server caches identical scrapes for 5m)</span>
                  </label>
                  <p className="text-xs text-zinc-500">
                    <LockIcon className="mr-1 inline h-3 w-3" />
                    Private IPs, localhost, and cloud metadata endpoints are blocked (HTTP 400{" "}
                    <code>SSRF_BLOCKED</code>) before charging.
                  </p>
                </div>
              )}

              {selectedTool === "elevenlabs_tts" && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <label htmlFor="elevenlabs-text" className="text-xs font-semibold text-zinc-300">
                      Speech Prompt (Audio/MPEG)
                    </label>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        ttsText.trim().length > 300 || ttsText.trim().length === 0
                          ? "text-red-400"
                          : "text-zinc-400"
                      }`}
                    >
                      {ttsText.trim().length} / 300
                    </span>
                  </div>
                  <textarea
                    id="elevenlabs-text"
                    rows={4}
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    placeholder="Enter up to 300 characters to synthesize into MP3 audio..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                  />
                  <p className="text-xs text-zinc-500">
                    Generates playable MP3 audio directly in the browser without requiring an
                    ElevenLabs API key.
                  </p>
                </div>
              )}

              {selectedTool === "solana_audit" && (
                <div className="flex flex-col gap-3">
                  <label htmlFor="audit-address" className="text-xs font-semibold text-zinc-300">
                    Solana Base58 Account / Program Address
                  </label>
                  <input
                    id="audit-address"
                    type="text"
                    required
                    value={auditAddress}
                    onChange={(e) => setAuditAddress(e.target.value)}
                    placeholder="Base58 Solana public key..."
                    className={`${INPUT_CLASS} font-mono text-xs`}
                  />
                  <div className="flex flex-wrap gap-2">
                    {burnerAddress && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAuditAddress(burnerAddress)}
                      >
                        Use Burner Address
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setAuditAddress(DEFAULT_VENPAY_PROGRAM_ID)}
                    >
                      Use Ven&amp;Pay Program ID
                    </Button>
                  </div>

                  <label htmlFor="audit-network" className="text-xs font-semibold text-zinc-300">
                    Solana Cluster
                  </label>
                  <select
                    id="audit-network"
                    value={auditNetwork}
                    onChange={(e) =>
                      setAuditNetwork(e.target.value as "devnet" | "mainnet-beta")
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="devnet">devnet</option>
                    <option value="mainnet-beta">mainnet-beta</option>
                  </select>
                </div>
              )}
            </CardContent>

            <CardFooter className="flex flex-col items-stretch gap-3">
              <Button type="submit" size="lg" disabled={isRunning} className="w-full">
                <ZapIcon className="h-4 w-4" />
                {phase === "requesting_402"
                  ? "1/3 Requesting HTTP 402 Challenge..."
                  : phase === "settling_tx"
                    ? "2/3 Settling on Solana Devnet..."
                    : phase === "executing_tool"
                      ? "3/3 Verifying & Calling Upstream Tool..."
                      : `Pay ${selectedSpec.priceSol} SOL (~$${selectedSpec.estimatedUsd.toFixed(3)}) & Execute`}
              </Button>
              <p className="text-center text-xs text-zinc-500">
                Retail subscription: ${selectedSpec.retailMonthlyUsd}/mo · Ven&amp;Pay x402: $
                {selectedSpec.estimatedUsd.toFixed(3)}/call
              </p>
            </CardFooter>
          </form>
        </Card>

        {/* Right: Step-by-Step Live x402 Inspector */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>3. Live x402 Settlement Inspector</CardTitle>
                <CardDescription>
                  Real-time trace from unpaid HTTP 402 challenge to Devnet finality &amp; output.
                </CardDescription>
              </div>
              {phase === "completed" && (
                <Badge variant="emerald">
                  <CheckCircleIcon className="h-3.5 w-3.5" />
                  200 OK Verified
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {errorView && (
              <Alert variant="destructive">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider">
                      {errorView.status ? `HTTP ${errorView.status} · ` : ""}
                      {errorView.code}
                    </span>
                    {errorView.explorerUrl && (
                      <a
                        href={errorView.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline"
                      >
                        Inspect Tx <ExternalLinkIcon className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-sm">{errorView.message}</p>

                  {errorView.faucetAddress && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 rounded-xl border border-red-500/30 bg-zinc-950/60 p-3 text-xs">
                      <code className="font-mono text-zinc-200">{errorView.faucetAddress}</code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void copyText(errorView.faucetAddress!, "Devnet address")
                        }
                      >
                        <CopyIcon className="h-3.5 w-3.5" />
                        Copy Address
                      </Button>
                      {errorView.faucetUrl && (
                        <a
                          href={errorView.faucetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-emerald-300 underline"
                        >
                          Open Solana Faucet <ExternalLinkIcon className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {errorView.suggestBurnerFallback && (
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedRail("devnet_burner");
                          setErrorView(null);
                        }}
                      >
                        Switch to 1-Click Devnet Sandbox
                      </Button>
                    </div>
                  )}
                </div>
              </Alert>
            )}

            {/* Step 1: HTTP 402 Challenge */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Step 1 · HTTP 402 Challenge
                </span>
                <Badge variant={challenge ? "emerald" : "neutral"}>
                  {challenge ? "402 Received" : phase === "requesting_402" ? "Requesting..." : "Pending"}
                </Badge>
              </div>
              {challenge ? (
                <div className="mt-2 grid gap-2 font-mono text-xs text-zinc-300 sm:grid-cols-2">
                  <div>
                    <span className="text-zinc-500">nonce:</span>{" "}
                    <span className="text-emerald-300">{challenge.nonce}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">amount:</span>{" "}
                    <span>
                      {challenge.amountLamports.toLocaleString("en-US")} lamports (
                      {formatSol(challenge.amountLamports)} SOL)
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-zinc-500">programId:</span>{" "}
                    <span>{challenge.programId}</span>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-500">
                  Gateway issues a single-use nonce and Solana Devnet payment specification.
                </p>
              )}
            </div>

            {/* Step 2 & 3: Solana Devnet Tx + Explorer Link */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Step 2 &amp; 3 · Solana Devnet Transaction &amp; Explorer
                </span>
                <Badge variant={txResult ? "emerald" : "neutral"}>
                  {txResult
                    ? `Confirmed (${txResult.mode})`
                    : phase === "settling_tx"
                      ? "Signing & Confirming..."
                      : "Pending"}
                </Badge>
              </div>
              {txResult ? (
                <div className="mt-2 flex flex-col gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-zinc-200">
                    <span className="text-zinc-500">sig:</span>
                    <span className="break-all">{txResult.signature}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={txResult.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-emerald-400 underline underline-offset-4 hover:text-emerald-300"
                    >
                      View Confirmed Transaction on Solana Explorer
                      <ExternalLinkIcon className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-500">
                  Real Solana Devnet transfer / Anchor <code>settle_call</code> bound to the x402
                  nonce.
                </p>
              )}
            </div>

            {/* Step 4: 200 OK Real Result */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Step 4 · 200 OK Upstream Output
                </span>
                {gatewayResult ? (
                  <div className="flex items-center gap-2">
                    <Badge variant={gatewayResult.cached ? "violet" : "emerald"}>
                      {gatewayResult.cached ? "Cache Hit" : "Live Upstream"}
                    </Badge>
                    <Badge variant="neutral">{gatewayResult.latencyMs} ms</Badge>
                  </div>
                ) : (
                  <Badge variant="neutral">
                    {phase === "executing_tool" ? "Executing..." : "Pending"}
                  </Badge>
                )}
              </div>

              {gatewayResult ? (
                <div className="mt-3 flex flex-col gap-3">
                  {gatewayResult.tool === "firecrawl_scrape" && (() => {
                    const out = gatewayResult.output as FirecrawlOutputView;
                    return (
                      <div className="flex flex-col gap-2">
                        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
                          <p className="text-sm font-semibold text-white">
                            {out.title || out.url}
                          </p>
                          <p className="mt-1 text-xs text-zinc-400">{out.summary}</p>
                        </div>
                        <pre className="max-h-64 overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 font-mono text-xs leading-relaxed text-zinc-200 whitespace-pre-wrap">
                          {out.markdown.slice(0, 4000)}
                        </pre>
                      </div>
                    );
                  })()}

                  {gatewayResult.tool === "elevenlabs_tts" && (() => {
                    const out = gatewayResult.output as ElevenLabsOutputView;
                    const audioSrc = `data:${out.mimeType};base64,${out.audioBase64}`;
                    return (
                      <div className="flex flex-col gap-3 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3">
                        <audio controls src={audioSrc} className="w-full" />
                        <div className="flex flex-wrap gap-3 font-mono text-xs text-zinc-400">
                          <span>mime: {out.mimeType}</span>
                          <span>size: {(out.byteLength / 1024).toFixed(1)} KB</span>
                          <span>chars: {out.charCount}</span>
                          <span>voice: {out.voiceId}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {gatewayResult.tool === "solana_audit" && (() => {
                    const out = gatewayResult.output as SolanaAuditOutputView;
                    return (
                      <div className="flex flex-col gap-3">
                        <div className="grid gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-xs sm:grid-cols-3">
                          <div>
                            <span className="text-zinc-500">SOL Balance</span>
                            <p className="font-mono text-sm font-semibold text-white">
                              {out.balanceSol.toFixed(6)} SOL
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-500">On-Chain Status</span>
                            <p className="font-semibold text-emerald-300">
                              {out.existsOnChain ? (out.executable ? "Executable Program" : "Active Account") : "Unfunded / Not Found"}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-500">SPL Tokens / Recent Txs</span>
                            <p className="font-mono text-white">
                              {out.tokenAccounts.length} tokens · {out.recentTransactions.length} txs
                            </p>
                          </div>
                        </div>

                        {out.recentTransactions.length > 0 && (
                          <div className="flex flex-col gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
                            <p className="text-xs font-semibold text-zinc-300">
                              Recent Signatures
                            </p>
                            {out.recentTransactions.map((tx) => (
                              <div
                                key={tx.signature}
                                className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-400"
                              >
                                <a
                                  href={`https://explorer.solana.com/tx/${tx.signature}${
                                    out.network === "devnet" ? "?cluster=devnet" : ""
                                  }`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                                >
                                  {truncateAddress(tx.signature)}
                                  <ExternalLinkIcon className="h-3 w-3" />
                                </a>
                                <span>
                                  slot {tx.slot} · {tx.err ? "failed" : tx.confirmationStatus ?? "ok"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowRawJson((v) => !v)}
                    >
                      {showRawJson ? "Hide Raw JSON" : "Inspect Raw JSON"}
                    </Button>
                  </div>

                  {showRawJson && (
                    <pre className="max-h-60 overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 font-mono text-[11px] text-zinc-300">
                      {JSON.stringify(gatewayResult.output, null, 2)}
                    </pre>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-500">
                  Real Firecrawl Markdown, ElevenLabs MP3 audio, or Solana RPC audit output appears
                  here after atomic x402 verification.
                </p>
              )}
            </div>

            {/* Step 5: Savings Counter */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheckIcon className="h-5 w-5 text-emerald-400" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Step 5 · Pay-Per-Call Savings Counter
                    </p>
                    <p className="text-xs text-zinc-300">
                      {gatewayResult
                        ? `Paid $${gatewayResult.payment.estimatedUsd.toFixed(
                            3
                          )} vs $${gatewayResult.payment.retailMonthlyUsd}/mo ${selectedSpec.name} plan.`
                        : `Pay $${selectedSpec.estimatedUsd.toFixed(
                            3
                          )}/call instead of a $${selectedSpec.retailMonthlyUsd}/mo ${selectedSpec.name} plan.`}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-mono text-lg font-bold tabular-nums text-white">
                    {gatewayResult
                      ? `$${gatewayResult.payment.savedVsMonthlyUsd.toFixed(2)} vs 1-mo plan`
                      : `vs $${selectedSpec.retailMonthlyUsd}/mo plan`}
                  </p>
                  <p className="text-[11px] text-emerald-300">
                    Session: {sessionCalls} calls · ${sessionSpentUsd.toFixed(3)} total spent
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
