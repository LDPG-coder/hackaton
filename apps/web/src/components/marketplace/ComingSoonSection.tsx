import { COMING_SOON_CATALOG } from "./catalog";
import { LockIcon } from "./ui/icons";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader } from "./ui/primitives";

export function ComingSoonSection() {
  return (
    <Card
      aria-labelledby="coming-soon-heading"
      className="bg-zinc-900/40"
    >
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <Badge variant="amber">Phase 2 Roadmap</Badge>
            <h2
              id="coming-soon-heading"
              className="mt-2 text-xl font-bold tracking-tight text-white [text-wrap:balance]"
            >
              Próximamente (Coming Soon): Publica tu MCP Comunitario + Auditorías de Seguridad
              Automatizadas
            </h2>
            <CardDescription className="mt-1.5">
              Why v1 restricts execution to audited providers: opening unvetted community MCPs safely
              requires automated endpoint sandboxing, SSRF isolation, deterministic schema pinning,
              and on-chain stake slashing. In v1, only curated tools verified in{" "}
              <code className="rounded bg-zinc-900 px-1 py-0.5 text-xs text-zinc-200">
                ToolRegistry
              </code>{" "}
              can charge user vaults.
            </CardDescription>
          </div>

          <Button type="button" variant="outline" size="sm" disabled aria-disabled="true">
            <LockIcon className="h-3.5 w-3.5" />
            + Publish Your MCP (Coming Soon)
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COMING_SOON_CATALOG.map((item) => (
            <article
              key={item.slug}
              className="flex flex-col justify-between rounded-xl border border-dashed border-zinc-700/80 bg-zinc-950/60 p-4 opacity-90"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-400">{item.category}</span>
                  <Badge variant="amber" className="text-[10px] uppercase tracking-wide">
                    Coming Soon
                  </Badge>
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
      </CardContent>
    </Card>
  );
}
