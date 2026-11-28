import Link from "next/link";
import { VenPayLogo } from "./VenPayLogo";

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
  { key: "sandbox", href: "/sandbox", label: "Sandbox" },
  { key: "vault", href: "/vault", label: "Vault" },
  { key: "analytics", href: "/analytics", label: "Analytics" },
];

export function MarketplaceNav({ activeRoute }: MarketplaceNavProps) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-emerald-500 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-zinc-950"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg text-base font-bold tracking-tight text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
          >
            <VenPayLogo className="h-8 w-8 shrink-0" />
            <span>Ven&amp;Pay</span>
          </Link>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = item.key === activeRoute;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative inline-flex min-h-[44px] items-center rounded-lg border-b-2 px-3 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                    isActive
                      ? "border-b-emerald-400 bg-emerald-500/10 text-emerald-300"
                      : "border-b-transparent text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
    </>
  );
}
