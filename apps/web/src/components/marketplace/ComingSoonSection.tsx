import { COMING_SOON_CATALOG } from "./catalog";
import styles from "./disclosure.module.css";
import { ToolBrandMark } from "./ui/BrandMarks";
import { LockIcon } from "./ui/icons";
import { Badge, Button } from "./ui/primitives";

export function ComingSoonSection() {
  return (
    <section aria-labelledby="design-oneoff-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id="design-oneoff-heading"
            className="text-xl font-bold tracking-tight text-white [text-wrap:balance]"
          >
            Design &amp; One-Off MCPs
          </h2>
          <Badge variant="amber">Coming Soon</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-zinc-500">Curated v1 · Open in v2</span>
          <Button type="button" variant="outline" size="sm" disabled aria-disabled="true">
            <LockIcon className="h-3.5 w-3.5" />
            + Publish Your MCP
          </Button>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {COMING_SOON_CATALOG.map((item) => (
          <article
            key={item.slug}
            className="flex flex-col justify-between rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/35 p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ToolBrandMark slug={item.slug} />
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100 [text-wrap:balance]">
                      {item.name}
                    </h3>
                    <span className="text-xs text-zinc-500">{item.category}</span>
                  </div>
                </div>
                <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                  Soon
                </span>
              </div>

              <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                {item.summary}
              </p>
            </div>

            <p className="mt-3 border-t border-zinc-800/80 pt-2.5 font-mono text-[11px] text-zinc-500">
              Skip ~${item.retailMonthlyUsd}/mo
            </p>
          </article>
        ))}
      </div>

      <details
        className={`${styles.disclosure} rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-5`}
      >
        <summary className="flex min-h-[48px] items-center gap-2 py-3 text-sm font-medium text-zinc-400 hover:text-white">
          <span>Why v1 runs audited providers only</span>
        </summary>
        <p className="border-t border-zinc-800/80 py-3.5 text-xs leading-relaxed text-zinc-400">
          v1 executes curated providers verified in ToolRegistry only while automated SSRF
          sandboxing, deterministic schema pinning, and stake slashing roll out for community and
          design MCPs.
        </p>
      </details>
    </section>
  );
}
