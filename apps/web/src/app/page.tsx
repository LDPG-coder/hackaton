import Link from "next/link";
import { ComingSoonSection } from "../components/marketplace/ComingSoonSection";
import { MarketplaceNav } from "../components/marketplace/MarketplaceNav";
import { VerifiedToolsGrid } from "../components/marketplace/VerifiedToolsGrid";
import { COMBINED_RETAIL_MONTHLY_USD } from "../components/marketplace/catalog";

const SUPPORTED_HARNESSES = [
  { name: "Antigravity Desktop & CLI", mode: "stdio + plugin.json" },
  { name: "OpenCode Desktop & CLI", mode: "opencode.json local/remote" },
  { name: "Cursor & Claude Code", mode: "standard .mcp.json" },
  { name: "Coco Wallet Mini App", mode: "Polygon USDC + Pago Móvil (Bs)" },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="marketplace" />

      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 p-6 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                  x402 Micropayments on Solana Devnet
                </span>
                <span className="rounded-full border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-300">
                  Built at Build Station Caracas
                </span>
              </div>

              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl [text-wrap:balance]">
                Pay per MCP call. Cancel ${COMBINED_RETAIL_MONTHLY_USD}/mo in SaaS subscriptions.
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-300 [text-wrap:pretty]">
                <strong className="text-white">Ven&amp;Pay</strong> equips your AI coding agent
                (Antigravity, OpenCode, Cursor, Claude Code) with verified paid tools settled
                atomically via{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-sm text-emerald-300">
                  HTTP 402
                </code>{" "}
                and a non-custodial Solana{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-sm text-violet-300">
                  AgentVault
                </code>{" "}
                with hard per-call spending caps.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/sandbox"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
                >
                  Launch 1-Click Devnet Sandbox
                </Link>
                <Link
                  href="/vault"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-semibold text-white transition hover:border-emerald-500/50 hover:bg-zinc-800"
                >
                  Manage AgentVault &amp; Plugin Config
                </Link>
                <Link
                  href="/analytics"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                >
                  Analytics &amp; Receipts
                </Link>
              </div>
            </div>

            {/* 15-Second Flow Explainer */}
            <aside className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                How x402 Settlement Works
              </p>
              <ol className="mt-3 flex flex-col gap-3 text-sm">
                <li className="flex gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-800 font-mono text-xs font-bold text-emerald-300">
                    1
                  </span>
                  <span className="text-zinc-300">
                    Agent calls <code className="text-white">/api/x402/tools/[slug]</code> &rarr;
                    gateway returns <strong className="text-amber-300">HTTP 402</strong> with
                    single-use nonce &amp; lamport price.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-800 font-mono text-xs font-bold text-emerald-300">
                    2
                  </span>
                  <span className="text-zinc-300">
                    Local scoped <code className="text-white">delegate</code> signs{" "}
                    <code className="text-violet-300">settle_call</code> (95% provider / 5%
                    treasury) within <code className="text-white">max_per_call</code>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-800 font-mono text-xs font-bold text-emerald-300">
                    3
                  </span>
                  <span className="text-zinc-300">
                    Gateway verifies Devnet tx + anti-replay nonce, executes real API, and returns{" "}
                    <strong className="text-emerald-300">200 OK</strong> + Explorer receipt.
                  </span>
                </li>
              </ol>
            </aside>
          </div>

          <div className="mt-8 grid gap-3 border-t border-zinc-800/80 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            {SUPPORTED_HARNESSES.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2.5"
              >
                <p className="text-xs font-semibold text-white">{item.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{item.mode}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Verified Tools Marketplace */}
        <VerifiedToolsGrid />

        {/* Coming Soon Community MCPs */}
        <ComingSoonSection />
      </main>
    </div>
  );
}
