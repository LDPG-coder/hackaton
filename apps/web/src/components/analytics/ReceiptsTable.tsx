"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLinkIcon } from "../marketplace/ui/icons";
import { Badge, buttonClasses } from "../marketplace/ui/primitives";
import styles from "./analytics-table.module.css";
import { truncateMiddle, type AnalyticsHarness, type CallReceiptRecord } from "./types";

interface ReceiptsTableProps {
  receipts: CallReceiptRecord[];
  activeWallet?: string;
}

const HARNESS_FILTERS: ReadonlyArray<"all" | AnalyticsHarness> = [
  "all",
  "antigravity",
  "opencode",
  "cursor",
  "claude",
  "sandbox",
];

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ReceiptsTable({ receipts, activeWallet }: ReceiptsTableProps) {
  const [harnessFilter, setHarnessFilter] = useState<"all" | AnalyticsHarness>("all");

  const filtered =
    harnessFilter === "all"
      ? receipts
      : receipts.filter((receipt) => receipt.harness === harnessFilter);

  return (
    <section aria-labelledby="receipts-table-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="receipts-table-heading" className="text-lg font-bold text-white">
          Call Receipts
        </h2>
        <span className="text-xs tabular-nums text-zinc-400">
          {filtered.length} {filtered.length === 1 ? "receipt" : "receipts"}
        </span>
      </div>

      {receipts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter receipts by harness">
          {HARNESS_FILTERS.map((filter) => {
            const active = harnessFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                aria-pressed={active}
                onClick={() => setHarnessFilter(filter)}
                className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-semibold capitalize transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  active
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-white"
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 text-sm text-zinc-400">
          <span>
            {receipts.length === 0
              ? activeWallet
                ? "No paid calls recorded for this wallet yet."
                : "No paid calls yet. Run a test in Sandbox to see on-chain receipts."
              : `No receipts matched "${harnessFilter}".`}
          </span>
          {receipts.length === 0 ? (
            <Link href="/sandbox" className={buttonClasses("secondary", "sm")}>
              Open Sandbox
            </Link>
          ) : null}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="receipts-table-heading"
          className={styles.tableWrapper}
        >
          <table className={`${styles.responsiveTable} ${styles.receiptsTable}`}>
            <caption>Solana Devnet x402 settlements</caption>
            <thead>
              <tr>
                <th scope="col">Tool</th>
                <th scope="col">Harness</th>
                <th scope="col">Cost</th>
                <th scope="col">Latency</th>
                <th scope="col">Status</th>
                <th scope="col">Solana Explorer</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((receipt) => {
                const sol = (receipt.amountLamports / 1_000_000_000).toFixed(4);
                const explorerUrl = receipt.explorerUrl || null;
                const isError = receipt.status === "provider_error";

                return (
                  <tr key={receipt.id}>
                    <th scope="row">
                      <div className="flex flex-col">
                        <span className="font-mono text-xs text-emerald-300">{receipt.toolSlug}</span>
                        {receipt.inputSummary ? (
                          <span className="max-w-[200px] truncate text-[11px] font-normal text-zinc-400">
                            {receipt.inputSummary}
                          </span>
                        ) : null}
                      </div>
                    </th>
                    <td>
                      <Badge variant="neutral" className="capitalize">
                        {receipt.harness}
                      </Badge>
                    </td>
                    <td className="tabular-nums">
                      <span className="font-mono text-xs text-white">{sol} SOL</span>{" "}
                      <span className="text-xs text-zinc-400">
                        (${receipt.estimatedUsd.toFixed(3)})
                      </span>
                    </td>
                    <td className="font-mono text-xs tabular-nums text-zinc-300">
                      {receipt.latencyMs}ms{receipt.cached ? " · cached" : ""}
                    </td>
                    <td>
                      <Badge variant={isError ? "destructive" : "emerald"}>
                        {receipt.status}
                      </Badge>
                    </td>
                    <td>
                      {explorerUrl ? (
                        <a
                          href={explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={receipt.txSignature}
                          aria-label={`View transaction ${receipt.txSignature} on Solana Explorer`}
                          className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs font-medium text-emerald-400 underline underline-offset-4 hover:text-emerald-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                        >
                          {truncateMiddle(receipt.txSignature)}
                          <ExternalLinkIcon />
                        </a>
                      ) : (
                        <span className="text-xs text-zinc-500">Pending</span>
                      )}
                    </td>
                    <td className="text-xs text-zinc-400">{formatTimestamp(receipt.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
