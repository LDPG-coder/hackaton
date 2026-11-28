import { AnalyticsDashboard } from "../../components/analytics/AnalyticsDashboard";
import { MarketplaceNav } from "../../components/marketplace/MarketplaceNav";

export default function AnalyticsPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="analytics" />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <AnalyticsDashboard />
      </main>
    </div>
  );
}
