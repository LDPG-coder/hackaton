"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VERIFIED_TOOLS_CATALOG, type VerifiedToolSlug } from "./catalog";

type CallCountsMap = Partial<Record<VerifiedToolSlug, number>>;

interface AnalyticsSummaryHint {
  byTool?: Array<{
    toolSlug?: string;
    tool_slug?: string;
    calls?: number;
    count?: number;
  }>;
  receipts?: Array<{
    toolSlug?: string;
    tool_slug?: string;
  }>;
}

export function VerifiedToolsGrid() {
  const [callCounts, setCallCounts] = useState<CallCountsMap>({});
  const [countsStatus, setCountsStatus] = useState<"loading" | "ready" | "fallback">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/analytics", {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          if (!cancelled) setCountsStatus("fallback");
          return;
        }
        const json = (await res.json()) as AnalyticsSummaryHint;
        const nextCounts: CallCountsMap = {};

        if (Array.isArray(json.byTool)) {
          for (const row of json.byTool) {
            const slug = (row.toolSlug ?? row.tool_slug) as VerifiedToolSlug | undefined;
            const count = row.calls ?? row.count;
            if (slug && typeof count === "number") {
              nextCounts[slug] = count;
            }
          }
        } else if (Array.isArray(json.receipts)) {
          for (const rec of json.receipts) {
            const slug = (rec.toolSlug ?? rec.tool_slug) as VerifiedToolSlug | undefined;
            if (slug) {
              nextCounts[slug] = (nextCounts[slug] ?? 0) + 1;
            }
          }
        }

        if (!cancelled) {
          setCallCounts(nextCounts);
          setCountsStatus("ready");
        }
      } catch {
        if (!cancelled) setCountsStatus("fallback");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section aria-labelledby="verified-tools-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
            Live on Solana Devnet
          </span>
          <h2
            id="verified-tools-heading"
            className="mt-2 text-2xl font-bold tracking-tight text-white [text-wrap:balance]"
          >
            Curated Verified MCP Providers
          </h2>
          <p className="mt-1 text-sm text-zinc-400 [text-wrap:pretty]">
            Every provider below is registered in the on-chain{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-zinc-200">
              ToolRegistry
            </code>{" "}
            PDA and settled atomically via{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-emerald-300">
              HTTP 402 (x402)
            </code>
            . Zero user API keys required.
          </p>
        </div>

        <Link
          href="/analytics"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-emerald-400 underline-offset-4 hover:underline"
        >
          View live receipts &amp; savings &rarr;
        </Link>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {VERIFIED_TOOLS_CATALOG.map((tool) => {
          const calls = callCounts[tool.slug];
          const savingsPct = Math.round(
            ((tool.retailMonthlyUsd - tool.estimatedUsd) / tool.retailMonthlyUsd) * 100
          );

          return (
            <article
              key={tool.slug}
              className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 transition hover:border-emerald-500/50"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-xs font-medium text-zinc-300">
                    {tool.category}
                  </span>
                  <span
                    title="Registered & verified in Solana ToolRegistry PDA"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      className="h-3.5 w-3.5 fill-current"
                    >
                      <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm3.28 5.28-3.9 3.9a.75.75 0 0 1-1.06 0L4.72 8.58a.75.75 0 0 1 1.06-1.06l1.07 1.07 3.37-3.37a.75.75 0 1 1 1.06 1.06Z" />
                    </svg>
                    On-Chain Verified
                  </span>
                </div>

                <h3 className="mt-3 text-lg font-semibold text-white [text-wrap:balance]">
                  {tool.name}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-zinc-400">{tool.slug}</p>

                <p className="mt-3 text-sm leading-relaxed text-zinc-300 [text-wrap:pretty]">
                  {tool.description}
                </p>

                <ul className="mt-4 flex flex-col gap-1.5 text-xs text-zinc-400">
                  {tool.capabilities.map((cap) => (
                    <li key={cap} className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 border-t border-zinc-800 pt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xl font-bold text-white">
                      {tool.priceSol} SOL{" "}
                      <span className="text-xs font-normal text-zinc-400">
                        (~${tool.estimatedUsd.toFixed(3)}/call)
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-400">
                      vs. ${tool.retailMonthlyUsd}/mo SaaS ({savingsPct}%+ cheaper per call)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500">Calls</p>
                    <p className="font-mono text-sm font-semibold text-zinc-200">
                      {countsStatus === "loading"
                        ? "..."
                        : typeof calls === "number"
                          ? calls.toLocaleString("en-US")
                          : "0"}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/sandbox?tool=${tool.slug}`}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
                >
                  Test {tool.provider} in 1-Click Sandbox
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
