import Link from "next/link";

export type NavRoute = "marketplace" | "sandbox" | "vault" | "analytics";

interface MarketplaceNavProps {
  activeRoute: NavRoute;
}

const NAV_ITEMS: ReadonlyArray<{
  key: NavRoute;
  href: string;
  label: string;
}> = [
  { key: "marketplace", href: "/", label: "Marketplace" },
  { key: "sandbox", href: "/sandbox", label: "Live Sandbox" },
  { key: "vault", href: "/vault", label: "AgentVault" },
  { key: "analytics", href: "/analytics", label: "Analytics" },
];

export function MarketplaceNav({ activeRoute }: MarketplaceNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2.5 text-base font-bold tracking-tight text-white"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-xs font-extrabold text-emerald-400"
          >
            V&amp;P
          </span>
          <span>Ven&amp;Pay</span>
          <span className="hidden rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300 sm:inline-block">
            Solana Devnet · x402
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive = item.key === activeRoute;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/40"
                    : "text-zinc-300 hover:bg-zinc-800/70 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
