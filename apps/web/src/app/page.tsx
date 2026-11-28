import Link from "next/link";
import { ComingSoonSection } from "../components/marketplace/ComingSoonSection";
import { HarnessQuickstartTabs } from "../components/marketplace/HarnessQuickstartTabs";
import { MarketplaceNav } from "../components/marketplace/MarketplaceNav";
import { SavingsCalculator } from "../components/marketplace/SavingsCalculator";
import { VerifiedToolsGrid } from "../components/marketplace/VerifiedToolsGrid";
import { COMBINED_RETAIL_MONTHLY_USD } from "../components/marketplace/catalog";
import { ShieldCheckIcon, ZapIcon } from "../components/marketplace/ui/icons";
import { Badge, buttonClasses } from "../components/marketplace/ui/primitives";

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

      <main
        id="main-content"
        className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-8 sm:px-6 sm:py-12"
      >
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 p-6 sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl"
          />

          <div className="relative grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="emerald">x402 Micropayments on Solana Devnet</Badge>
                <Badge variant="violet">Built at Build Station Caracas</Badge>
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
                  className={buttonClasses("default", "lg")}
                >
                  <ZapIcon className="h-4 w-4" />
                  Launch 1-Click Devnet Sandbox
                </Link>
                <Link
                  href="/vault"
                  className={buttonClasses("secondary", "lg")}
                >
                  <ShieldCheckIcon className="h-4 w-4 text-emerald-400" />
                  Manage AgentVault &amp; Plugin Config
                </Link>
                <Link
                  href="/analytics"
                  className={buttonClasses("outline", "lg")}
                >
                  Analytics &amp; Receipts
                </Link>
              </div>
            </div>

            {/* 15-Second Flow Explainer */}
            <aside className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 shadow-inner">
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

          <div className="relative mt-8 grid gap-3 border-t border-zinc-800/80 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            {SUPPORTED_HARNESSES.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3.5 py-2.5"
              >
                <p className="text-xs font-semibold text-white">{item.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{item.mode}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Verified Tools Marketplace */}
        <VerifiedToolsGrid />

        {/* Interactive SaaS Savings Estimator */}
        <SavingsCalculator />

        {/* Universal Harness Quickstart */}
        <HarnessQuickstartTabs />

        {/* Coming Soon Community MCPs */}
        <ComingSoonSection />
      </main>
    </div>
  );
}
