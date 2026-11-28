"use client";

import { useState } from "react";
import { COMBINED_RETAIL_MONTHLY_USD, VERIFIED_TOOLS_CATALOG } from "./catalog";
import { Badge } from "./ui/primitives";

const CALL_TIERS = [5, 25, 100, 300] as const;

export function SavingsCalculator() {
  const [monthlyCallsPerTool, setMonthlyCallsPerTool] = useState<number>(25);

  const avgCostPerBundleCallUsd = VERIFIED_TOOLS_CATALOG.reduce(
    (sum, item) => sum + item.estimatedUsd,
    0
  );
  const payPerCallMonthlyUsd = monthlyCallsPerTool * avgCostPerBundleCallUsd;
  const savedUsd = Math.max(0, COMBINED_RETAIL_MONTHLY_USD - payPerCallMonthlyUsd);
  const savingsPct = Math.round((savedUsd / COMBINED_RETAIL_MONTHLY_USD) * 100);
  const savingsLabel = savingsPct >= 100 ? ">99%" : `${savingsPct}%`;

  return (
    <section
      aria-label="Savings estimate"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-5 py-4"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <span className="text-sm font-semibold text-white">Test or build once</span>
          <p className="text-[11px] text-zinc-500">3 tools bundled</p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Call volume estimate">
          {CALL_TIERS.map((tier) => {
            const active = monthlyCallsPerTool === tier;
            return (
              <button
                key={tier}
                type="button"
                aria-pressed={active}
                onClick={() => setMonthlyCallsPerTool(tier)}
                className={`min-h-[44px] rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold tabular-nums transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  active
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-white"
                }`}
              >
                {tier} calls/tool
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-sm tabular-nums text-zinc-500 line-through">
          ${COMBINED_RETAIL_MONTHLY_USD}/mo
        </span>
        <span className="font-mono text-lg font-bold tabular-nums text-white">
          ${payPerCallMonthlyUsd.toFixed(2)} total
        </span>
        <Badge variant="emerald">Save {savingsLabel}</Badge>
      </div>
    </section>
  );
}
