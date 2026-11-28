"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VERIFIED_TOOLS_CATALOG, type VerifiedToolSlug } from "./catalog";
import { ShieldCheckIcon, ZapIcon } from "./ui/icons";
import { Badge, buttonClasses, Card, CardContent, CardFooter, CardHeader } from "./ui/primitives";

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

const CATEGORIES = ["All", "Web Extraction", "Voice AI", "Blockchain Data"] as const;
type CategoryFilter = (typeof CATEGORIES)[number];

export function VerifiedToolsGrid() {
  const [callCounts, setCallCounts] = useState<CallCountsMap>({});
  const [countsStatus, setCountsStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("All");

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

  const visibleTools =
    selectedCategory === "All"
      ? VERIFIED_TOOLS_CATALOG
      : VERIFIED_TOOLS_CATALOG.filter((tool) => tool.category === selectedCategory);

  return (
    <section aria-labelledby="verified-tools-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="emerald">Live on Solana Devnet</Badge>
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
          className="inline-flex min-h-[44px] items-center text-sm font-semibold text-emerald-400 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
        >
          View live receipts &amp; savings &rarr;
        </Link>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tools by category">
        {CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(category)}
              className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                active
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700 hover:text-white"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {visibleTools.map((tool) => {
          const calls = callCounts[tool.slug];
          const savingsPct = Math.round(
            ((tool.retailMonthlyUsd - tool.estimatedUsd) / tool.retailMonthlyUsd) * 100
          );

          return (
            <Card
              key={tool.slug}
              className="flex flex-col justify-between transition hover:border-emerald-500/50"
            >
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="neutral">{tool.category}</Badge>
                  <Badge
                    variant="emerald"
                    title="Registered & verified in Solana ToolRegistry PDA"
                  >
                    <ShieldCheckIcon className="h-3.5 w-3.5" />
                    On-Chain Verified
                  </Badge>
                </div>

                <h3 className="mt-3 text-lg font-semibold text-white [text-wrap:balance]">
                  {tool.name}
                </h3>
                <p className="font-mono text-xs text-zinc-400">{tool.slug}</p>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <div>
                  <p className="text-sm leading-relaxed text-zinc-300 [text-wrap:pretty]">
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

                <div className="border-t border-zinc-800/80 pt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xl font-bold tabular-nums text-white">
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
                      <p className="font-mono text-sm font-semibold tabular-nums text-zinc-200">
                        {countsStatus === "loading"
                          ? "..."
                          : typeof calls === "number"
                            ? calls.toLocaleString("en-US")
                            : "0"}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>

              <CardFooter>
                <Link
                  href={`/sandbox?tool=${tool.slug}`}
                  className={buttonClasses("default", "default", "w-full")}
                >
                  <ZapIcon className="h-4 w-4" />
                  Test {tool.provider} in 1-Click Sandbox
                </Link>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
