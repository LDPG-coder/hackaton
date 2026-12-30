"use client";

import { useState } from "react";
import { VERIFIED_TOOLS_CATALOG, type VerifiedToolSlug } from "./catalog";
import { Badge } from "./ui/primitives";

const CALL_TIERS = [5, 25, 100, 300] as const;
const DEFAULT_SELECTED_SLUGS: readonly VerifiedToolSlug[] = VERIFIED_TOOLS_CATALOG.map(
  (tool) => tool.slug
);

export interface SavingsEstimate {
  selectedCount: number;
  retailMonthlyUsd: number;
  payPerCallTotalUsd: number;
  savedUsd: number;
  savingsPct: number;
  savingsLabel: string;
}

export function calculateSavings(
  selectedSlugs: readonly VerifiedToolSlug[],
  callsPerTool: number
): SavingsEstimate {
  if (selectedSlugs.length === 0) {
    return {
      selectedCount: 0,
      retailMonthlyUsd: 0,
      payPerCallTotalUsd: 0,
      savedUsd: 0,
      savingsPct: 0,
      savingsLabel: "0%",
    };
  }

  const activeSet = new Set(selectedSlugs);
  const activeTools = VERIFIED_TOOLS_CATALOG.filter((tool) => activeSet.has(tool.slug));

  if (activeTools.length === 0) {
    return {
      selectedCount: 0,
      retailMonthlyUsd: 0,
      payPerCallTotalUsd: 0,
      savedUsd: 0,
      savingsPct: 0,
      savingsLabel: "0%",
    };
  }

  const retailMonthlyUsd = activeTools.reduce((sum, item) => sum + item.retailMonthlyUsd, 0);
  const perCycleCostUsd = activeTools.reduce((sum, item) => sum + item.estimatedUsd, 0);
  const payPerCallTotalUsd = callsPerTool * perCycleCostUsd;
  const savedUsd = Math.max(0, retailMonthlyUsd - payPerCallTotalUsd);
  const savingsPct = Math.round((savedUsd / retailMonthlyUsd) * 100);
  const savingsLabel = savingsPct >= 100 ? ">99%" : `${savingsPct}%`;

  return {
    selectedCount: activeTools.length,
    retailMonthlyUsd,
    payPerCallTotalUsd,
    savedUsd,
    savingsPct,
    savingsLabel,
  };
}

function shortToolName(slug: VerifiedToolSlug, provider: string): string {
  return slug === "solana_audit" ? "Solana" : provider;
}

export interface SavingsCalculatorProps {
  chipLabelClassName?: string;
  checkboxClassName?: string;
}

export function SavingsCalculator({
  chipLabelClassName = "inline-flex min-h-[44px] cursor-pointer items-center gap-2",
  checkboxClassName = "h-[1.125em] w-[1.125em] shrink-0 cursor-pointer accent-emerald-500",
}: SavingsCalculatorProps = {}) {
  const [monthlyCallsPerTool, setMonthlyCallsPerTool] = useState<number>(25);
  const [selectedSlugs, setSelectedSlugs] =
    useState<readonly VerifiedToolSlug[]>(DEFAULT_SELECTED_SLUGS);

  const toggleTool = (slug: VerifiedToolSlug) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const estimate = calculateSavings(selectedSlugs, monthlyCallsPerTool);

  return (
    <section
      aria-label="Savings estimate"
      className="flex flex-col gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-sm font-semibold text-white">Compare with monthly plans</span>
          <p className="text-xs text-zinc-400">
            {estimate.selectedCount}{" "}
            {estimate.selectedCount === 1 ? "tool selected" : "tools selected"}
          </p>
        </div>

        <fieldset
          aria-label="Included subscriptions"
          className="flex flex-wrap gap-2 border-0 p-0 m-0"
        >
          {VERIFIED_TOOLS_CATALOG.map((tool) => {
            const checked = selectedSlugs.includes(tool.slug);
            const checkboxId = `calc-tool-${tool.slug}`;
            return (
              <label
                key={tool.slug}
                htmlFor={checkboxId}
                className={`${chipLabelClassName} rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  checked
                    ? "border-emerald-500/50 bg-emerald-500/10 text-zinc-100"
                    : "border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
                }`}
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleTool(tool.slug)}
                  className={checkboxClassName}
                />
                <span>{shortToolName(tool.slug, tool.provider)}</span>
                <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                  ${tool.retailMonthlyUsd}
                </span>
              </label>
            );
          })}
        </fieldset>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/70 pt-3">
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
                {tier} calls each
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm tabular-nums text-zinc-500 line-through">
            ${estimate.retailMonthlyUsd}/mo
          </span>
          <span className="font-mono text-lg font-bold tabular-nums text-white">
            ${estimate.payPerCallTotalUsd.toFixed(2)} total
          </span>
          {estimate.selectedCount > 0 ? (
            <Badge variant="emerald">Save {estimate.savingsLabel}</Badge>
          ) : (
            <Badge variant="neutral">Select a tool</Badge>
          )}
        </div>
      </div>
    </section>
  );
}
