import styles from "./analytics-table.module.css";
import { truncateMiddle, type CallReceiptRecord } from "./types";

interface ReceiptsTableProps {
  receipts: CallReceiptRecord[];
}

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

export function ReceiptsTable({ receipts }: ReceiptsTableProps) {
  return (
    <section aria-labelledby="receipts-table-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="receipts-table-heading" className="text-lg font-bold text-white">
          On-Chain x402 Call Receipts
        </h2>
        <span className="text-xs text-zinc-400">
          {receipts.length} {receipts.length === 1 ? "receipt" : "receipts"} recorded
        </span>
      </div>

      {receipts.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-400">
          No paid calls recorded yet. Run a live call from{" "}
          <span className="font-semibold text-white">/sandbox</span> or your connected Antigravity /
          OpenCode harness to see verifiable Solana Devnet settlements here.
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="receipts-table-heading"
          className={styles.tableWrapper}
        >
          <table className={`${styles.responsiveTable} ${styles.receiptsTable}`}>
            <caption>
              Confirmed Solana Devnet x402 call settlements with Explorer verification links
            </caption>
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
              {receipts.map((receipt) => {
                const sol = (receipt.amountLamports / 1_000_000_000).toFixed(4);
                const explorerUrl = receipt.txSignature
                  ? `https://explorer.solana.com/tx/${receipt.txSignature}?cluster=devnet`
                  : null;

                return (
                  <tr key={receipt.id}>
                    <th scope="row">
                      <span className="font-mono text-xs text-emerald-300">{receipt.toolSlug}</span>
                    </th>
                    <td>
                      <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs font-medium capitalize text-zinc-200">
                        {receipt.harness}
                      </span>
                    </td>
                    <td>
                      <span className="font-mono text-xs text-white">{sol} SOL</span>{" "}
                      <span className="text-xs text-zinc-400">
                        (${receipt.estimatedUsd.toFixed(3)})
                      </span>
                    </td>
                    <td className="font-mono text-xs text-zinc-300">
                      {receipt.latencyMs}ms{receipt.cached ? " · cached" : ""}
                    </td>
                    <td>
                      <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                        {receipt.status}
                      </span>
                    </td>
                    <td>
                      {explorerUrl ? (
                        <a
                          href={explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={receipt.txSignature}
                          aria-label={`View transaction ${receipt.txSignature} on Solana Explorer`}
                          className="inline-flex min-h-[44px] items-center font-mono text-xs font-medium text-emerald-400 underline underline-offset-4 hover:text-emerald-300"
                        >
                          {truncateMiddle(receipt.txSignature)} &nearr;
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
