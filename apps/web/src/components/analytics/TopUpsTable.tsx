import { ExternalLinkIcon } from "../marketplace/ui/icons";
import { Badge } from "../marketplace/ui/primitives";
import styles from "./analytics-table.module.css";
import { truncateMiddle, type CocoTopUpRecord } from "./types";

interface TopUpsTableProps {
  topUps: CocoTopUpRecord[];
}

export function TopUpsTable({ topUps }: TopUpsTableProps) {
  return (
    <section aria-labelledby="topups-table-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="topups-table-heading" className="text-lg font-bold text-white">
          Coco Wallet Venezuela Top-Ups
        </h2>
        <span className="text-xs text-zinc-400">
          Polygon USDC &amp; Pago Móvil (Bs) &rarr; Solana Devnet Vault Credits
        </span>
      </div>

      {topUps.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-400">
          No Coco Wallet top-ups synced yet. Top-ups initiated from{" "}
          <code className="text-zinc-200">apps/coco-miniapp</code> via{" "}
          <code className="text-zinc-200">POST /api/coco/topup</code> appear here automatically.
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="topups-table-heading"
          className={styles.tableWrapper}
        >
          <table className={`${styles.responsiveTable} ${styles.topUpsTable}`}>
            <caption>
              Coco Wallet Polygon USDC and Pago Móvil (Bs) top-ups linked to Solana Devnet AgentVaults
            </caption>
            <thead>
              <tr>
                <th scope="col">Vault Owner</th>
                <th scope="col">Method</th>
                <th scope="col">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Coco Tx</th>
                <th scope="col">Devnet Credit</th>
              </tr>
            </thead>
            <tbody>
              {topUps.map((item) => {
                const statusVariant =
                  item.status === "failed"
                    ? "destructive"
                    : item.status === "pending"
                      ? "amber"
                      : "emerald";

                return (
                  <tr key={item.id}>
                    <th scope="row">
                      <span className="font-mono text-xs text-zinc-100" title={item.solanaVaultOwner}>
                        {truncateMiddle(item.solanaVaultOwner)}
                      </span>
                    </th>
                    <td>
                      <Badge variant="neutral">
                        {item.paymentMethod === "pago_movil_bs" ? "Pago Móvil (Bs)" : "Polygon USDC"}
                      </Badge>
                    </td>
                    <td className="font-mono text-xs font-semibold tabular-nums text-white">
                      ${item.amountUsd.toFixed(2)} USD
                    </td>
                    <td>
                      <Badge variant={statusVariant}>{item.status}</Badge>
                    </td>
                    <td>
                      {item.cocoTxHash ? (
                        <a
                          href={`https://polygonscan.com/tx/${item.cocoTxHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs text-emerald-400 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                        >
                          {truncateMiddle(item.cocoTxHash)}
                          <ExternalLinkIcon />
                        </a>
                      ) : (
                        <span className="text-xs text-zinc-500">—</span>
                      )}
                    </td>
                    <td>
                      {item.solanaExplorerUrl && item.devnetCreditTx ? (
                        <a
                          href={item.solanaExplorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs text-violet-300 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                        >
                          {truncateMiddle(item.devnetCreditTx)}
                          <ExternalLinkIcon />
                        </a>
                      ) : (
                        <span className="text-xs text-zinc-400">Pending credit</span>
                      )}
                    </td>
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
