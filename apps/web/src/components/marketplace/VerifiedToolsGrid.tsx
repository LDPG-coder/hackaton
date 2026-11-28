"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  VERIFIED_TOOLS_CATALOG,
  type VerifiedToolCatalogItem,
  type VerifiedToolSlug,
} from "./catalog";
import { ToolBrandMark } from "./ui/BrandMarks";
import { ModalDialog } from "./ui/ModalDialog";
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

const CATEGORIES = ["All", "Web", "Voice", "Solana"] as const;
type CategoryFilter = (typeof CATEGORIES)[number];

export function VerifiedToolsGrid() {
  const [callCounts, setCallCounts] = useState<CallCountsMap>({});
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("All");
  const [activeTool, setActiveTool] = useState<VerifiedToolCatalogItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/analytics", {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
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
        }
      } catch {
        // Keep cards clean without surfacing background telemetry failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleTools =
    selectedCategory === "All"
      ? VERIFIED_TOOLS_CATALOG
      : VERIFIED_TOOLS_CATALOG.filter((tool) => tool.shortCategory === selectedCategory);

  const activeCalls = activeTool ? (callCounts[activeTool.slug] ?? 0) : 0;
  const activeSavingsPct = activeTool
    ? Math.round(
        ((activeTool.retailMonthlyUsd - activeTool.estimatedUsd) /
          activeTool.retailMonthlyUsd) *
          100
      )
    : 0;
  const activeSavingsLabel = activeSavingsPct >= 100 ? ">99%" : `${activeSavingsPct}%`;

  return (
    <section aria-labelledby="verified-tools-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="verified-tools-heading"
            className="text-xl font-bold tracking-tight text-white [text-wrap:balance]"
          >
            Live Tools
          </h2>
          <Badge variant="emerald">x402 Devnet</Badge>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter tools by category">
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
                    : "border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-white"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {visibleTools.map((tool) => {
          const calls = callCounts[tool.slug];

          return (
            <Card
              key={tool.slug}
              className="flex flex-col justify-between transition hover:border-zinc-700"
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ToolBrandMark slug={tool.slug} />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-base font-semibold text-white [text-wrap:balance]">
                          {tool.name}
                        </h3>
                        <span
                          title="Verified on-chain"
                          aria-label="Verified on-chain"
                          className="text-emerald-400"
                        >
                          <ShieldCheckIcon className="h-4 w-4" />
                        </span>
                      </div>
                      <span className="text-xs font-medium text-zinc-500">
                        {tool.shortCategory}
                      </span>
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pb-4 pt-1">
                <p className="line-clamp-2 text-sm leading-relaxed text-zinc-400">
                  {tool.shortDescription}
                </p>
              </CardContent>

              <CardFooter className="justify-between gap-2 py-3">
                <div className="flex flex-col">
                  <span className="text-sm font-bold tabular-nums text-white">
                    ~${tool.estimatedUsd.toFixed(3)}
                    <span className="text-xs font-normal text-zinc-400">/call</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                    {tool.priceSol} SOL
                    {typeof calls === "number" && calls > 0
                      ? ` · ${calls.toLocaleString("en-US")} calls`
                      : ""}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTool(tool)}
                    className={buttonClasses("ghost", "sm")}
                  >
                    Details
                  </button>
                  <Link
                    href={`/sandbox?tool=${tool.slug}`}
                    className={buttonClasses("secondary", "sm")}
                  >
                    Try
                  </Link>
                </div>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      <ModalDialog
        open={activeTool !== null}
        onClose={() => setActiveTool(null)}
        titleId="tool-detail-title"
        title={activeTool?.name ?? ""}
        subtitle={activeTool ? `${activeTool.category} · ${activeTool.slug}` : undefined}
      >
        {activeTool ? (
          <div className="flex flex-col gap-5 text-sm">
            <div className="flex items-start gap-3">
              <ToolBrandMark slug={activeTool.slug} />
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-emerald-400">
                  Ideal for: {activeTool.oneOffUseCase}
                </span>
                <p className="leading-relaxed text-zinc-300 [text-wrap:pretty]">
                  {activeTool.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeTool.capabilities.map((cap) => (
                <Badge key={cap} variant="neutral">
                  {cap}
                </Badge>
              ))}
            </div>

            <div className="grid gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-zinc-400">Pay-per-call price</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
                  {activeTool.priceSol} SOL{" "}
                  <span className="text-xs font-normal text-zinc-400">
                    (~${activeTool.estimatedUsd.toFixed(3)})
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">vs. Monthly SaaS</p>
                <p className="mt-1 text-sm font-semibold text-emerald-400">
                  Save {activeSavingsLabel} vs ${activeTool.retailMonthlyUsd}/mo
                </p>
                {activeCalls > 0 ? (
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {activeCalls.toLocaleString("en-US")} recorded calls
                  </p>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800/80 bg-zinc-950 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Example Agent Prompt
              </p>
              <p className="mt-1 font-mono text-xs text-zinc-200">
                &ldquo;{activeTool.samplePrompt}&rdquo;
              </p>
            </div>

            <Link
              href={`/sandbox?tool=${activeTool.slug}`}
              className={buttonClasses("default", "lg", "w-full")}
            >
              <ZapIcon className="h-4 w-4" />
              Test in Sandbox
            </Link>
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
