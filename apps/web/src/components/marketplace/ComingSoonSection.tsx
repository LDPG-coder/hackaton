import { COMING_SOON_CATALOG } from "./catalog";

export function ComingSoonSection() {
  return (
    <section
      aria-labelledby="coming-soon-heading"
      className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
            Phase 2 Roadmap
          </span>
          <h2
            id="coming-soon-heading"
            className="mt-2 text-xl font-bold tracking-tight text-white [text-wrap:balance]"
          >
            Próximamente (Coming Soon): Publica tu MCP Comunitario + Auditorías de Seguridad
            Automatizadas
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400 [text-wrap:pretty]">
            Why v1 restricts execution to audited providers: opening unvetted community MCPs safely
            requires automated endpoint sandboxing, SSRF isolation, deterministic schema pinning, and
            on-chain stake slashing. In v1, only curated tools verified in{" "}
            <code className="rounded bg-zinc-900 px-1 py-0.5 text-xs text-zinc-200">
              ToolRegistry
            </code>{" "}
            can charge user vaults.
          </p>
        </div>

        <button
          type="button"
          disabled
          aria-disabled="true"
          className="inline-flex min-h-[44px] cursor-not-allowed items-center rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-400"
        >
          + Publish Your MCP (Coming Soon)
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {COMING_SOON_CATALOG.map((item) => (
          <article
            key={item.slug}
            className="flex flex-col justify-between rounded-xl border border-dashed border-zinc-700/80 bg-zinc-950/60 p-4 opacity-90"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-400">{item.category}</span>
                <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                  Coming Soon
                </span>
              </div>
              <h3 className="mt-2 text-base font-semibold text-zinc-100 [text-wrap:balance]">
                {item.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 [text-wrap:pretty]">
                {item.summary}
              </p>
            </div>
            <p className="mt-3 border-t border-zinc-800/80 pt-2.5 text-xs text-zinc-500">
              Replaces ~${item.retailMonthlyUsd}/mo subscription
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
