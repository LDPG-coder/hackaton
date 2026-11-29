import Link from "next/link";
import { ComingSoonSection } from "../components/marketplace/ComingSoonSection";
import { ConnectAgentButton } from "../components/marketplace/ConnectAgentButton";
import { HarnessQuickstartTabs } from "../components/marketplace/HarnessQuickstartTabs";
import { MarketplaceNav } from "../components/marketplace/MarketplaceNav";
import { SavingsCalculator } from "../components/marketplace/SavingsCalculator";
import { VerifiedToolsGrid } from "../components/marketplace/VerifiedToolsGrid";
import calculatorStyles from "../components/marketplace/SavingsCalculator.module.css";
import disclosureStyles from "../components/marketplace/disclosure.module.css";
import { ZapIcon } from "../components/marketplace/ui/icons";
import { buttonClasses } from "../components/marketplace/ui/primitives";

const VALUE_STEPS = [
  {
    step: "1. Test beyond free tiers",
    copy: "Run real production calls for pennies before committing.",
  },
  {
    step: "2. Ship one-off ideas",
    copy: "Use voice, scraping, or design tools once—no monthly lock-in.",
  },
  {
    step: "3. Scoped Solana wallet",
    copy: "Hard per-call limits via x402; private keys stay local.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="marketplace" />

      <main
        id="main-content"
        className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12"
      >
        {/* OpenRouter / Smithery Airy Hero */}
        <section className="relative overflow-hidden py-4 sm:py-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 right-0 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl"
          />

          <div className="relative max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Pay-per-call MCP · Solana x402
            </p>

            <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-white sm:text-5xl [text-wrap:balance]">
              Build once. Test for real.{" "}
              <span className="text-zinc-400">Free from subscriptions.</span>
            </h1>

            <p className="mt-4 text-base leading-relaxed text-zinc-400 [text-wrap:pretty]">
              Free tiers fall short, and monthly plans lock you in. Load one balance and spend it
              across as many paid MCPs as you want, in whatever mix you need.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/sandbox" className={buttonClasses("default", "lg")}>
                <ZapIcon className="h-4 w-4" />
                Try Sandbox
              </Link>
              <ConnectAgentButton />
            </div>

            <div className="mt-8 flex flex-wrap gap-8 border-t border-zinc-800/80 pt-5">
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-white">$1–$5</p>
                <p className="text-xs text-zinc-500">split freely across any paid MCP</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-white">$0.002–$0.01</p>
                <p className="text-xs text-zinc-500">per real API call</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-white">$0/mo</p>
                <p className="text-xs text-zinc-500">idle subscriptions</p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Curated Tool Cards with Brand Marks + Native Detail Modal */}
        <VerifiedToolsGrid />

        {/* Single-Row Savings Bar */}
        <SavingsCalculator
          chipLabelClassName={calculatorStyles.chipLabel}
          checkboxClassName={calculatorStyles.checkbox}
        />

        {/* Paid Design & One-Off MCPs Showcase (Coming Soon) */}
        <ComingSoonSection />

        {/* Why Pay-Per-Call + Collapsible Harness Setup */}
        <section aria-label="How x402 works and plugin configuration" className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {VALUE_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3.5"
              >
                <p className="text-xs font-semibold text-emerald-400">{item.step}</p>
                <p className="mt-1 text-sm text-zinc-300">{item.copy}</p>
              </div>
            ))}
          </div>

          <details
            className={`${disclosureStyles.disclosure} rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-5`}
          >
            <summary className="flex min-h-[52px] items-center gap-2 py-3.5 text-sm font-medium text-zinc-300 hover:text-white">
              <span>Plugin setup &amp; JSON config</span>
              <span className="ml-auto text-xs text-zinc-500">
                Antigravity · OpenCode · Cursor
              </span>
            </summary>
            <div className="border-t border-zinc-800/80 py-4">
              <HarnessQuickstartTabs />
            </div>
          </details>
        </section>
      </main>
    </div>
  );
}
