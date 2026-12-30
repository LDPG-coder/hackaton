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

const HOW_IT_WORKS = [
  {
    step: "1. Load a small balance",
    copy: "Start with $1–$5. In Venezuela you can top up with Pago Móvil or USDC in Coco Wallet.",
  },
  {
    step: "2. Use a real tool",
    copy: "Scrape a page, make a short voice clip, or check a Solana wallet. You pay only for that call.",
  },
  {
    step: "3. Keep what you do not spend",
    copy: "Your assistant can only spend up to the limit you set. Unused balance stays yours.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="marketplace" />

      <main
        id="main-content"
        className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-8 sm:gap-14 sm:px-6 sm:py-12"
      >
        <section className="relative overflow-hidden py-2 sm:py-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 right-0 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl"
          />

          <div className="relative max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              For developers who need a few paid AI tools
            </p>

            <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-white sm:text-5xl [text-wrap:balance]">
              Pay only for the tools you use.
            </h1>

            <p className="mt-4 text-base leading-relaxed text-zinc-300 [text-wrap:pretty] sm:text-lg">
              Monthly plans and international cards get in the way when you only need a
              handful of calls. Load a few dollars once, try a real tool, and stop there.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link href="/sandbox" className={buttonClasses("default", "lg", "w-full sm:w-auto")}>
                <ZapIcon className="h-4 w-4" />
                Try a tool
              </Link>
              <ConnectAgentButton />
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 border-t border-zinc-800/80 pt-5 sm:grid-cols-3 sm:gap-8">
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-white">$1–$5</p>
                <p className="text-sm text-zinc-400">enough to try real tools</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-white">From $0.002</p>
                <p className="text-sm text-zinc-400">per call, not per month</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-white">Pago Móvil</p>
                <p className="text-sm text-zinc-400">top up in bolívares at the BCV rate</p>
              </div>
            </div>
          </div>
        </section>

        <VerifiedToolsGrid />

        <section aria-labelledby="how-it-works-heading" className="flex flex-col gap-4">
          <h2
            id="how-it-works-heading"
            className="text-xl font-bold tracking-tight text-white [text-wrap:balance]"
          >
            How it works
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-4"
              >
                <p className="text-sm font-semibold text-emerald-400">{item.step}</p>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">{item.copy}</p>
              </div>
            ))}
          </div>
        </section>

        <SavingsCalculator
          chipLabelClassName={calculatorStyles.chipLabel}
          checkboxClassName={calculatorStyles.checkbox}
        />

        <ComingSoonSection />

        <details
          className={`${disclosureStyles.disclosure} rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-5`}
        >
          <summary className="flex min-h-[52px] items-center gap-2 py-3.5 text-sm font-medium text-zinc-300 hover:text-white">
            <span>Connect Cursor, Claude Code, or another editor</span>
            <span className="ml-auto hidden text-xs text-zinc-500 sm:inline">
              Setup for developers
            </span>
          </summary>
          <div className="border-t border-zinc-800/80 py-4">
            <HarnessQuickstartTabs />
          </div>
        </details>
      </main>
    </div>
  );
}
