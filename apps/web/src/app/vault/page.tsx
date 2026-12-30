import type { Metadata } from "next";
import { MarketplaceNav } from "@/components/marketplace/MarketplaceNav";
import { VenPayPollarProvider } from "@/components/pollar/VenPayPollarProvider";
import { VaultDashboard } from "@/components/vault/VaultDashboard";

export const metadata: Metadata = {
  title: "Wallet — Ven&Pay",
  description:
    "Create a spending wallet, set a per-call limit, and connect it to your editor.",
};

export default function VaultPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="vault" />
      <main
        id="main-content"
        className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10"
      >
        <VenPayPollarProvider>
          <VaultDashboard />
        </VenPayPollarProvider>
      </main>
    </div>
  );
}
