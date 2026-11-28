"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { COMBINED_RETAIL_MONTHLY_USD } from "../marketplace/catalog";
import { RefreshIcon } from "../marketplace/ui/icons";
import { Alert, Button, buttonClasses, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from "../marketplace/ui/primitives";
import { ReceiptsTable } from "./ReceiptsTable";
import { TopUpsTable } from "./TopUpsTable";
import { normalizeAnalyticsPayload, type NormalizedAnalyticsData } from "./types";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: NormalizedAnalyticsData };

export function AnalyticsDashboard() {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  const loadAnalytics = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/analytics", {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        setState({
          status: "error",
          message: `Analytics API returned HTTP ${response.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`,
        });
        return;
      }
      const raw = (await response.json()) as unknown;
      setState({
        status: "ready",
        data: normalizeAnalyticsPayload(raw),
      });
    } catch (err) {
      setState({
        status: "error",
        message: err instanceof Error ? err.message : "Failed to load /api/analytics",
      });
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (state.status === "loading") {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <Skeleton key={idx} className="h-28 rounded-2xl border border-zinc-800" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl border border-zinc-800" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <Alert role="alert" variant="destructive" className="flex flex-col items-start gap-4 p-6">
        <div>
          <h2 className="text-lg font-bold text-red-200">Unable to load live analytics</h2>
          <p className="mt-1 text-sm text-red-200/80">{state.message}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" onClick={() => void loadAnalytics()}>
            Retry
          </Button>
          <Link href="/sandbox" className={buttonClasses("secondary", "default")}>
            Open Live Sandbox
          </Link>
        </div>
      </Alert>
    );
  }

  const { data } = state;
  const maxToolCalls = Math.max(1, ...data.byTool.map((t) => t.calls));
  const maxHarnessCalls = Math.max(1, ...data.byHarness.map((h) => h.calls));

  return (
    <div className="flex flex-col gap-8">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
            Analytics &amp; On-Chain Receipts
          </h1>
          <p className="mt-1 text-sm text-zinc-400 [text-wrap:pretty]">
            Real-time spend telemetry across Antigravity, OpenCode, Cursor, Claude Code, and Live
            Sandbox calls settled on Solana Devnet.
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={() => void loadAnalytics()}>
          <RefreshIcon className="h-4 w-4" />
          Refresh Metrics
        </Button>
      </div>

      {/* KPI Cards */}
      <section
        aria-label="Aggregate spend and savings metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card>
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Total Paid MCP Calls
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-white">
              {data.totalCalls.toLocaleString("en-US")}
            </p>
            <p className="mt-1 text-xs text-zinc-400">Anti-replay verified via Supabase</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Solana Devnet Spend
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-white">
              {data.totalSpentSol.toFixed(4)} <span className="text-base font-semibold">SOL</span>
            </p>
            <p className="mt-1 text-xs tabular-nums text-zinc-400">
              ~${data.totalSpentUsd.toFixed(3)} USD total settled
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-500/30 bg-emerald-500/10">
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Estimated SaaS Savings
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-emerald-300">
              ${data.estimatedSavingsUsd.toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-emerald-200/80">
              vs. ${data.retailEquivalentMonthlyUsd || COMBINED_RETAIL_MONTHLY_USD}/mo fixed plans
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Coco Wallet Top-Ups
            </p>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-white">
              ${data.totalCocoTopUpsUsd.toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {data.topUps.length} Venezuelan mobile top-up(s)
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Breakdown Charts */}
      <section aria-label="Usage distribution" className="grid gap-6 lg:grid-cols-2">
        <Card className="bg-zinc-900/60">
          <CardHeader>
            <CardTitle className="text-base">Distribution by Verified Tool</CardTitle>
            <CardDescription className="text-xs">
              Actual pay-per-call spend compared against monthly SaaS subscriptions ($19–$49+/mo)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.byTool.length === 0 ? (
              <p className="text-sm text-zinc-500">No tool calls recorded yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.byTool.map((item) => {
                  const widthPct = Math.max(6, Math.round((item.calls / maxToolCalls) * 100));
                  return (
                    <li key={item.toolSlug} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-zinc-200">{item.toolSlug}</span>
                        <span className="tabular-nums text-zinc-400">
                          {item.calls} calls · ${item.totalUsd.toFixed(3)} vs. ${item.retailMonthlyUsd}
                          /mo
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
            <CardTitle className="text-base">Distribution by Agent Harness</CardTitle>
            <CardDescription className="text-xs">
              Calls originating from Antigravity, OpenCode, Cursor, Claude Code, or Live Sandbox
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.byHarness.length === 0 ? (
              <p className="text-sm text-zinc-500">No harness telemetry recorded yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.byHarness.map((item) => {
                  const widthPct = Math.max(6, Math.round((item.calls / maxHarnessCalls) * 100));
                  return (
                    <li key={item.harness} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold capitalize text-zinc-200">{item.harness}</span>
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

      {/* Receipts & Coco Top-Ups Tables */}
      <ReceiptsTable receipts={data.receipts} />
      <TopUpsTable topUps={data.topUps} />
    </div>
  );
}
