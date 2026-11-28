"use client";

import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { CheckCircleIcon, CopyIcon } from "./ui/icons";
import { Button } from "./ui/primitives";

type HarnessTabId = "antigravity" | "opencode" | "claude-cursor";

interface HarnessSnippet {
  id: HarnessTabId;
  label: string;
  fileHint: string;
  verifyStep: string;
  code: string;
}

const LOCAL_FALLBACK_GATEWAY_URL = "http://127.0.0.1:3000";
const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i;

export function resolveQuickstartGatewayUrl(
  envAppUrl?: string | null,
  browserOrigin?: string | null
): string {
  const configured = envAppUrl?.trim().replace(/\/+$/, "");
  const origin = browserOrigin?.trim().replace(/\/+$/, "");

  if (configured) {
    if (origin && LOCAL_ORIGIN_RE.test(configured) && !LOCAL_ORIGIN_RE.test(origin)) {
      return origin;
    }
    return configured;
  }

  if (origin) {
    return origin;
  }

  return LOCAL_FALLBACK_GATEWAY_URL;
}

export function buildHarnessSnippets(gatewayUrl: string): readonly HarnessSnippet[] {
  const normalizedUrl = gatewayUrl.trim().replace(/\/+$/, "") || LOCAL_FALLBACK_GATEWAY_URL;

  return [
    {
      id: "antigravity",
      label: "Antigravity",
      fileHint: "plugins/antigravity/mcp_config.json",
      verifyStep: "Enable Ven&Pay in Customizations -> run venpay_vault_status.",
      code: JSON.stringify(
        {
          mcpServers: {
            "venpay-wallet": {
              command: "node",
              args: ["packages/mcp-plugin/dist/cli.js"],
              env: {
                VENPAY_GATEWAY_URL: normalizedUrl,
                VENPAY_HARNESS: "antigravity",
                VENPAY_MAX_PER_CALL_LAMPORTS: "10000000",
              },
            },
          },
        },
        null,
        2
      ),
    },
    {
      id: "opencode",
      label: "OpenCode",
      fileHint: "plugins/opencode/opencode.json",
      verifyStep: "Run /mcps in OpenCode to verify venpay-wallet.",
      code: JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            "venpay-wallet": {
              type: "local",
              command: ["node", "packages/mcp-plugin/dist/cli.js"],
              enabled: true,
              environment: {
                VENPAY_GATEWAY_URL: "{env:VENPAY_GATEWAY_URL}",
                VENPAY_HARNESS: "opencode",
              },
            },
          },
        },
        null,
        2
      ),
    },
    {
      id: "claude-cursor",
      label: "Claude / Cursor",
      fileHint: "plugins/claude-cursor/.mcp.json",
      verifyStep: "Set VENPAY_HARNESS to 'claude' or 'cursor' and reload MCPs.",
      code: JSON.stringify(
        {
          mcpServers: {
            "venpay-wallet": {
              command: "node",
              args: ["packages/mcp-plugin/dist/cli.js"],
              env: {
                VENPAY_GATEWAY_URL: normalizedUrl,
                VENPAY_HARNESS: "claude",
                VENPAY_MAX_PER_CALL_LAMPORTS: "10000000",
              },
            },
          },
        },
        null,
        2
      ),
    },
  ] as const;
}

export function HarnessQuickstartTabs() {
  const instanceId = React.useId();
  const [selectedId, setSelectedId] = useState<HarnessTabId>("antigravity");
  const [copiedId, setCopiedId] = useState<HarnessTabId | null>(null);
  const [gatewayUrl, setGatewayUrl] = useState<string>(() =>
    resolveQuickstartGatewayUrl(process.env.NEXT_PUBLIC_APP_URL)
  );
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      const nextUrl = resolveQuickstartGatewayUrl(
        process.env.NEXT_PUBLIC_APP_URL,
        window.location.origin
      );
      setGatewayUrl(nextUrl);
    }
  }, []);

  const snippets = useMemo(() => buildHarnessSnippets(gatewayUrl), [gatewayUrl]);

  const selectAndFocus = (id: HarnessTabId) => {
    setSelectedId(id);
    tabRefs.current[id]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = snippets.findIndex((s) => s.id === selectedId);
    if (idx === -1) return;

    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (idx + 1) % snippets.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (idx - 1 + snippets.length) % snippets.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = snippets.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const target = snippets[nextIdx];
      if (target) {
        selectAndFocus(target.id);
      }
    }
  };

  const handleCopy = async (snippet: HarnessSnippet) => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopiedId(snippet.id);
      setTimeout(() => setCopiedId((prev) => (prev === snippet.id ? null : prev)), 2500);
    } catch {
      // Clipboard may be unavailable outside secure contexts
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label="Supported AI harnesses"
        onKeyDown={handleKeyDown}
        className="flex flex-wrap gap-1 border-b border-zinc-800 sm:flex-nowrap"
      >
        {snippets.map((snippet) => {
          const isSelected = snippet.id === selectedId;
          const tabId = `${instanceId}-tab-${snippet.id}`;
          const panelId = `${instanceId}-panel-${snippet.id}`;
          return (
            <button
              key={snippet.id}
              ref={(el) => {
                tabRefs.current[snippet.id] = el;
              }}
              type="button"
              role="tab"
              id={tabId}
              aria-controls={panelId}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setSelectedId(snippet.id)}
              className={`min-h-[44px] shrink-0 border-b-2 px-2.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 sm:px-4 sm:text-sm ${
                isSelected
                  ? "border-b-emerald-400 text-emerald-300"
                  : "border-b-transparent text-zinc-400 hover:text-white"
              }`}
            >
              {snippet.label}
            </button>
          );
        })}
      </div>

      <div aria-live="polite" className="sr-only">
        {copiedId ? `Copied ${copiedId} configuration to clipboard` : ""}
      </div>

      {snippets.map((snippet) => {
        const isSelected = snippet.id === selectedId;
        const tabId = `${instanceId}-tab-${snippet.id}`;
        const panelId = `${instanceId}-panel-${snippet.id}`;
        return (
          <div
            key={snippet.id}
            role="tabpanel"
            id={panelId}
            aria-labelledby={tabId}
            hidden={!isSelected}
            tabIndex={isSelected ? 0 : undefined}
            className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 sm:p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs text-emerald-300">{snippet.fileHint}</p>
                <p className="mt-0.5 text-xs text-zinc-400">{snippet.verifyStep}</p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopy(snippet)}
              >
                {copiedId === snippet.id ? (
                  <>
                    <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
            </div>

            <pre className="overflow-x-auto rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 sm:text-xs">
              <code>{snippet.code}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
}
