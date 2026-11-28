import type { Metadata } from "next";
import { MarketplaceNav } from "@/components/marketplace/MarketplaceNav";
import { VenPayPollarProvider } from "@/components/pollar/VenPayPollarProvider";
import { SandboxWorkspace } from "@/components/sandbox/SandboxWorkspace";

export const metadata: Metadata = {
  title: "Live Devnet Sandbox — Ven&Pay x402",
  description:
    "Test real HTTP 402 pay-per-call MCP tools on Solana Devnet with a 1-click browser burner wallet or Pollar Wallet.",
};

interface SandboxPageProps {
  searchParams?: {
    tool?: string;
  };
}

export default function SandboxPage({ searchParams }: SandboxPageProps) {
  const initialTool = typeof searchParams?.tool === "string" ? searchParams.tool : undefined;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <MarketplaceNav activeRoute="sandbox" />
      <main
        id="main-content"
        className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10"
      >
        <VenPayPollarProvider>
          <SandboxWorkspace initialTool={initialTool} />
        </VenPayPollarProvider>
      </main>
    </div>
  );
}
