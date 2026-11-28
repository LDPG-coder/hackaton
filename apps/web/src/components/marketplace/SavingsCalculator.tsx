"use client";

import { useState } from "react";
import { COMBINED_RETAIL_MONTHLY_USD, VERIFIED_TOOLS_CATALOG } from "./catalog";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/primitives";

const CALL_TIERS = [10, 50, 200, 500] as const;

export function SavingsCalculator() {
  const [monthlyCallsPerTool, setMonthlyCallsPerTool] = useState<number>(50);

  const avgCostPerBundleCallUsd = VERIFIED_TOOLS_CATALOG.reduce(
    (sum, item) => sum + item.estimatedUsd,
    0
  );
  const payPerCallMonthlyUsd = monthlyCallsPerTool * avgCostPerBundleCallUsd;
  const savedUsd = Math.max(0, COMBINED_RETAIL_MONTHLY_USD - payPerCallMonthlyUsd);
  const savingsPct = Math.round((savedUsd / COMBINED_RETAIL_MONTHLY_USD) * 100);

  return (
    <Card className="border-emerald-500/30 bg-gradient-to-br from-zinc-900/90 via-zinc-950 to-zinc-900/80">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge variant="emerald">Interactive Savings Estimator</Badge>
            <CardTitle className="mt-2">
              Compare Fixed SaaS Plans vs. Solana x402 Pay-Per-Call
            </CardTitle>
            <CardDescription className="mt-1">
              Estimate your monthly savings across Firecrawl ($19/mo), ElevenLabs ($22/mo), and
              Solana RPC Pro ($49/mo).
            </CardDescription>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-zinc-400">Monthly Savings</p>
            <p className="font-mono text-3xl font-extrabold tabular-nums text-emerald-400">
              ${savedUsd.toFixed(2)}{" "}
              <span className="text-sm font-semibold text-emerald-300">({savingsPct}%)</span>
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-zinc-300">
            Monthly calls across all 3 verified tools:
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Monthly call volume">
            {CALL_TIERS.map((tier) => {
              const active = monthlyCallsPerTool === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMonthlyCallsPerTool(tier)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold tabular-nums transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                    active
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
                  }`}
                >
                  {tier} calls
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5">
            <p className="text-xs text-zinc-400">Traditional Monthly Subscriptions</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-300 line-through">
              ${COMBINED_RETAIL_MONTHLY_USD.toFixed(2)} / mo
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Requires 3 separate SaaS plans + international cards
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <p className="text-xs text-emerald-300">Ven&amp;Pay Solana Devnet Pay-Per-Call</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
              ${payPerCallMonthlyUsd.toFixed(2)} / mo
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-200/80">
              {monthlyCallsPerTool * 3} total metered calls · zero idle subscription waste
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
