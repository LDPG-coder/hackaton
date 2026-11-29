"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useSafePollar } from "@/components/pollar/VenPayPollarProvider";
import { DEFAULT_SOLANA_DEVNET_RPC_URL, PollarWalletAdapter } from "@/lib/adapters";
import { RefreshIcon } from "../marketplace/ui/icons";
import {
  Alert,
  Button,
  buttonClasses,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from "../marketplace/ui/primitives";
import { ReceiptsTable } from "./ReceiptsTable";
import { TopUpsTable } from "./TopUpsTable";
import {
  normalizeAnalyticsPayload,
  truncateMiddle,
  type NormalizedAnalyticsData,
} from "./types";
import {
  buildAnalyticsApiUrl,
  dedupeDetectedWallets,
  isValidSolanaAddress,
  normalizeWalletQueryParam,
  readStoredBurnerAddress,
  resolveAnalyticsScope,
  type DetectedWallet,
} from "./wallet-filter";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: NormalizedAnalyticsData };

interface AnalyticsDashboardProps {
  initialWallet?: string;
}

interface InjectedSolanaProvider {
  isConnected?: boolean;
  publicKey?: { toBase58?: () => string };
}

function readConnectedExtensionAddresses(): DetectedWallet[] {
  if (typeof window === "undefined") return [];
  const win = window as Window & {
    phantom?: { solana?: InjectedSolanaProvider };
    solana?: InjectedSolanaProvider;
    solflare?: InjectedSolanaProvider;
  };
  const providers = [win.phantom?.solana, win.solana, win.solflare];
  const detected: DetectedWallet[] = [];
  for (const provider of providers) {
    if (provider?.isConnected && provider.publicKey?.toBase58) {
      const candidate = provider.publicKey.toBase58();
      if (isValidSolanaAddress(candidate)) {
        detected.push({ address: candidate, source: "Wallet" });
      }
    }
  }
  return detected;
}

export function AnalyticsDashboard({ initialWallet = "" }: AnalyticsDashboardProps) {
  const initialNormalized = normalizeWalletQueryParam(initialWallet);
  const pollar = useSafePollar();

  const [activeWallet, setActiveWallet] = useState<string>(initialNormalized);
  const [walletInput, setWalletInput] = useState<string>(initialNormalized);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [detectedWallets, setDetectedWallets] = useState<DetectedWallet[]>([]);
  const [state, setState] = useState<LoadState>({ status: "loading" });

  const inputRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef(0);
  const walletInputId = useId();
  const walletHintId = useId();
  const walletErrorId = useId();

  useEffect(() => {
    const candidates: DetectedWallet[] = [];
    const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_DEVNET_RPC_URL;

    if (pollar?.isAuthenticated) {
      try {
        const info = new PollarWalletAdapter({
          client: pollar.getClient(),
          rpcUrl,
        }).getWalletInfo();
        if (info?.address) {
          candidates.push({ address: info.address, source: "Pollar" });
        }
      } catch {
        // Ignore uninitialized Pollar client and keep checking passive local wallets
      }
    }

    candidates.push(...readConnectedExtensionAddresses());

    if (typeof window !== "undefined") {
      const burnerAddr = readStoredBurnerAddress(window.localStorage);
      if (burnerAddr) {
        candidates.push({ address: burnerAddr, source: "Burner" });
      }
    }

    setDetectedWallets(dedupeDetectedWallets(candidates));
  }, [pollar]);

  const loadAnalytics = useCallback(async (wallet: string, signal?: AbortSignal) => {
    const reqId = ++requestSeqRef.current;
    setState({ status: "loading" });
    try {
      const response = await fetch(buildAnalyticsApiUrl(wallet), {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal,
      });
      if (signal?.aborted || reqId !== requestSeqRef.current) return;

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        setState({
          status: "error",
          message: `Analytics API returned HTTP ${response.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`,
        });
        return;
      }

      const raw = (await response.json()) as unknown;
      if (signal?.aborted || reqId !== requestSeqRef.current) return;

      setState({
        status: "ready",
        data: normalizeAnalyticsPayload(raw),
      });
    } catch (err) {
      if (
        signal?.aborted ||
        reqId !== requestSeqRef.current ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      setState({
        status: "error",
        message: err instanceof Error ? err.message : "Failed to load /api/analytics",
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadAnalytics(activeWallet, controller.signal);
    return () => controller.abort();
  }, [activeWallet, loadAnalytics]);

  const applyWalletFilter = useCallback((nextWallet: string) => {
    const trimmed = nextWallet.trim();
    setActiveWallet(trimmed);
    setWalletInput(trimmed);
    setWalletError(null);
    if (typeof window !== "undefined") {
      const targetUrl = trimmed
        ? `/analytics?wallet=${encodeURIComponent(trimmed)}`
        : "/analytics";
      window.history.replaceState(null, "", targetUrl);
    }
  }, []);

  const handleWalletInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setWalletInput(e.target.value);
    if (walletError) {
      setWalletError(null);
    }
  };

  const handleWalletInputBlur = () => {
    const trimmed = walletInput.trim();
    if (trimmed.length > 0 && !isValidSolanaAddress(trimmed)) {
      setWalletError("Enter a valid Solana wallet address (32–44 Base58 characters).");
    }
  };

  const handleWalletSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = walletInput.trim();
    if (!trimmed) {
      applyWalletFilter("");
      return;
    }
    if (!isValidSolanaAddress(trimmed)) {
      setWalletError("Enter a valid Solana wallet address (32–44 Base58 characters).");
      inputRef.current?.focus();
      return;
    }
    applyWalletFilter(trimmed);
  };

  const scope = resolveAnalyticsScope(
    activeWallet,
    detectedWallets.map((w) => w.address)
  );

  return (
    <div className="flex flex-col gap-8">
      {/* Header + Public Explorer Controls (always mounted so filtering preserves focus) */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
              Analytics
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Public Devnet explorer · Auditable x402 spend &amp; receipts (private SIWS mode in
              production).
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadAnalytics(activeWallet)}
          >
            <RefreshIcon className="h-4 w-4" />
            Refresh
          </Button>
        </div>

        <search
          aria-label="Filter analytics by wallet"
          className="flex flex-col gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4"
        >
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Analytics scope">
            <button
              type="button"
              aria-pressed={scope === "all"}
              onClick={() => applyWalletFilter("")}
              className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                scope === "all"
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
              }`}
            >
              All Devnet
            </button>

            {detectedWallets.map((wallet) => {
              const selected = activeWallet === wallet.address;
              const pillLabel =
                detectedWallets.length === 1
                  ? `My Wallet (${truncateMiddle(wallet.address)}) · ${wallet.source}`
                  : `${wallet.source} (${truncateMiddle(wallet.address)})`;
              return (
                <button
                  key={wallet.address}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => applyWalletFilter(wallet.address)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                    selected
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                  }`}
                >
                  {pillLabel}
                </button>
              );
            })}
          </div>

          <form
            action="/analytics"
            method="GET"
            onSubmit={handleWalletSubmit}
            noValidate
            className="flex flex-col gap-1.5"
          >
            <label htmlFor={walletInputId} className="text-xs font-semibold text-zinc-300">
              Filter by Solana wallet
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                ref={inputRef}
                id={walletInputId}
                name="wallet"
                type="search"
                value={walletInput}
                onChange={handleWalletInputChange}
                onBlur={handleWalletInputBlur}
                placeholder="Paste a Solana wallet address"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
                aria-invalid={walletError ? "true" : undefined}
                aria-describedby={walletError ? walletErrorId : walletHintId}
                className={`min-h-[48px] w-full flex-1 rounded-xl border bg-zinc-950 px-3.5 font-mono text-base text-zinc-100 placeholder:text-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  walletError ? "border-red-500/80" : "border-zinc-800"
                }`}
              />
              <div className="flex items-center gap-2">
                <Button type="submit" variant="secondary" className="min-h-[48px] px-4">
                  Filter
                </Button>
                {activeWallet ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-[48px] px-4"
                    onClick={() => applyWalletFilter("")}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>

            {walletError ? (
              <p
                id={walletErrorId}
                role="alert"
                aria-live="polite"
                className="mt-0.5 text-xs font-medium text-red-400"
              >
                {walletError}
              </p>
            ) : (
              <p id={walletHintId} role="status" aria-live="polite" className="text-xs text-zinc-400">
                {activeWallet
                  ? `Showing full Devnet receipts for ${truncateMiddle(activeWallet)}.`
                  : "Public Devnet feed — prompt details hidden globally. Filter by wallet to inspect full receipts."}
              </p>
            )}
          </form>
        </search>
      </div>

      {/* Dynamic Telemetry Content */}
      {state.status === "loading" ? (
        <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((idx) => (
              <Skeleton key={idx} className="h-28 rounded-2xl border border-zinc-800" />
            ))}
          </div>
          <Skeleton className="h-48 rounded-2xl border border-zinc-800" />
        </div>
      ) : state.status === "error" ? (
        <Alert role="alert" variant="destructive" className="flex flex-col items-start gap-4 p-6">
          <div>
            <h2 className="text-lg font-bold text-red-200">Unable to load analytics</h2>
            <p className="mt-1 text-sm text-red-200/80">{state.message}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={() => void loadAnalytics(activeWallet)}>
              Retry
            </Button>
            <Link href="/sandbox" className={buttonClasses("secondary", "default")}>
              Open Sandbox
            </Link>
          </div>
        </Alert>
      ) : (
        <ReadyTelemetryView
          data={state.data}
          activeWallet={activeWallet || undefined}
        />
      )}
    </div>
  );
}

function ReadyTelemetryView({
  data,
  activeWallet,
}: {
  data: NormalizedAnalyticsData;
  activeWallet?: string;
}) {
  const maxToolCalls = Math.max(1, ...data.byTool.map((t) => t.calls));
  const maxHarnessCalls = Math.max(1, ...data.byHarness.map((h) => h.calls));
  const hasDistribution = data.byTool.length > 0 || data.byHarness.length > 0;

  return (
    <>
      {/* KPI Cards */}
      <section
        aria-label="Spend and savings metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card>
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Calls</p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-white">
              {data.totalCalls.toLocaleString("en-US")}
            </p>
            <p className="mt-1 text-xs text-zinc-400">Verified on Devnet</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Solana Spend
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-white">
              {data.totalSpentSol.toFixed(4)} <span className="text-base font-semibold">SOL</span>
            </p>
            <p className="mt-1 text-xs tabular-nums text-zinc-400">
              ~${data.totalSpentUsd.toFixed(3)} USD
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-500/30 bg-emerald-500/10">
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Est. Savings
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-emerald-300">
              ${data.estimatedSavingsUsd.toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-emerald-200/80">
              {data.totalCalls === 0
                ? "No calls yet"
                : `vs $${data.retailEquivalentMonthlyUsd}/mo (${data.byTool.length} ${data.byTool.length === 1 ? "tool" : "tools"} used)`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Coco Top-Ups
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-white">
              ${data.totalCocoTopUpsUsd.toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {data.topUps.length} {data.topUps.length === 1 ? "top-up" : "top-ups"}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Distribution Breakdown (shown only when telemetry exists) */}
      {hasDistribution ? (
        <section aria-label="Usage distribution" className="grid gap-6 lg:grid-cols-2">
          <Card className="bg-zinc-900/60">
            <CardHeader>
              <CardTitle className="text-base">By Tool</CardTitle>
            </CardHeader>
            <CardContent>
              {data.byTool.length === 0 ? (
                <p className="text-sm text-zinc-500">No tool calls yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.byTool.map((item) => {
                    const widthPct = Math.max(6, Math.round((item.calls / maxToolCalls) * 100));
                    return (
                      <li key={item.toolSlug} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-zinc-200">
                            {item.toolSlug}
                          </span>
                          <span className="tabular-nums text-zinc-400">
                            {item.calls} calls · ${item.totalUsd.toFixed(3)}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="bg-zinc-900/60">
            <CardHeader>
              <CardTitle className="text-base">By Harness</CardTitle>
            </CardHeader>
            <CardContent>
              {data.byHarness.length === 0 ? (
                <p className="text-sm text-zinc-500">No harness calls yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.byHarness.map((item) => {
                    const widthPct = Math.max(6, Math.round((item.calls / maxHarnessCalls) * 100));
                    return (
                      <li key={item.harness} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold capitalize text-zinc-200">
                            {item.harness}
                          </span>
                          <span className="font-mono tabular-nums text-zinc-400">
                            {item.calls} calls ·{" "}
                            {(item.totalLamports / 1_000_000_000).toFixed(4)} SOL
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-violet-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      ) : null}

      {/* Receipts & Coco Top-Ups Tables */}
      <ReceiptsTable receipts={data.receipts} activeWallet={activeWallet} />
      <TopUpsTable topUps={data.topUps} activeWallet={activeWallet} />
    </>
  );
}
