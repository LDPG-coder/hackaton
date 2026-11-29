import type { Metadata } from "next";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";
import { normalizeWalletQueryParam } from "@/components/analytics/wallet-filter";
import { MarketplaceNav } from "@/components/marketplace/MarketplaceNav";
import { VenPayPollarProvider } from "@/components/pollar/VenPayPollarProvider";

export const metadata: Metadata = {
  title: "Analytics — Ven&Pay Devnet Explorer",
  description:
    "Public Solana Devnet explorer for auditable x402 MCP spend, receipts, and Coco Wallet top-ups.",
};

interface AnalyticsPageProps {
  searchParams?: {
    wallet?: string | string[];
  };
}

export default function AnalyticsPage({ searchParams }: AnalyticsPageProps) {
  const initialWallet = normalizeWalletQueryParam(searchParams?.wallet);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="analytics" />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <VenPayPollarProvider>
          <AnalyticsDashboard initialWallet={initialWallet} />
        </VenPayPollarProvider>
      </main>
    </div>
  );
}
