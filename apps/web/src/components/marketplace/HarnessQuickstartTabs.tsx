"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircleIcon, CopyIcon } from "./ui/icons";
import { Button } from "./ui/primitives";

export type HarnessTabId = "antigravity" | "opencode" | "claude-cursor";
export type QuickstartViewMode = "prompt" | "config";

interface HarnessSnippet {
  id: HarnessTabId;
  label: string;
  fileHint: string;
  verifyStep: string;
  code: string;
  setupPrompt: string;
}

const LOCAL_FALLBACK_GATEWAY_URL = "http://127.0.0.1:3000";
const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i;
const VENPAY_PROGRAM_ID = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";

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

interface HarnessPromptMeta {
  harnessName: string;
  configPath: string;
  harnessEnvValue: string;
  verifyAction: string;
}

const HARNESS_PROMPT_META: Record<HarnessTabId, HarnessPromptMeta> = {
  antigravity: {
    harnessName: "Antigravity",
    configPath:
      "~/.gemini/config/plugins/venpay/mcp_config.json (macOS/Linux) or %USERPROFILE%\\.gemini\\config\\plugins\\venpay\\mcp_config.json (Windows)",
    harnessEnvValue: "antigravity",
    verifyAction: "Enable Ven&Pay in Customizations -> Plugins or refresh MCP Servers.",
  },
  opencode: {
    harnessName: "OpenCode",
    configPath: "~/.config/opencode/opencode.json (under \"mcp.venpay-wallet\") or repo opencode.json",
    harnessEnvValue: "opencode",
    verifyAction: "Run /mcps in OpenCode to confirm venpay-wallet shows as connected.",
  },
  "claude-cursor": {
    harnessName: "Claude Code / Cursor",
    configPath: ".mcp.json (Claude Code) or ~/.cursor/mcp.json (Cursor)",
    harnessEnvValue: "claude (or \"cursor\" inside Cursor)",
    verifyAction: "Reload MCP servers in your IDE so venpay-wallet tools appear.",
  },
};

export function buildHarnessSetupPrompt(harnessId: HarnessTabId, gatewayUrl: string): string {
  const normalizedUrl = gatewayUrl.trim().replace(/\/+$/, "") || LOCAL_FALLBACK_GATEWAY_URL;
  const meta = HARNESS_PROMPT_META[harnessId];

  return [
    `Set up my local Ven&Pay x402 MCP wallet plugin for ${meta.harnessName} and run initial Solana Devnet verification checks.`,
    "",
    "1. Build & Configure MCP (Never commit secrets or local paths):",
    "- From the Ven&Pay repo root, run: pnpm install && pnpm --filter mcp-plugin build",
    `- Configure "venpay-wallet" in ${meta.configPath} pointing to packages/mcp-plugin/dist/cli.js with:`,
    `  * VENPAY_GATEWAY_URL="${normalizedUrl}"`,
    `  * VENPAY_SOLANA_RPC_URL="https://api.devnet.solana.com"`,
    `  * VENPAY_PROGRAM_ID="${VENPAY_PROGRAM_ID}"`,
    `  * VENPAY_VAULT_OWNER="<MY_SOLANA_VAULT_OWNER>" (create/inspect at ${normalizedUrl}/vault)`,
    `  * VENPAY_DELEGATE_KEYPAIR_PATH="<LOCAL_PATH_TO_SCOPED_DELEGATE_JSON>"`,
    `  * VENPAY_MAX_PER_CALL_LAMPORTS="10000000"`,
    `  * VENPAY_HARNESS="${meta.harnessEnvValue}"`,
    `- Security rules: NEVER ask me for Firecrawl/ElevenLabs API keys or main wallet private keys, and NEVER override max_per_call.`,
    `- Activate: ${meta.verifyAction}`,
    "",
    "2. Current Demo Scope (Solana Devnet v1):",
    "- Available now (5 MCP tools total):",
    "  * Free utilities (2): venpay_vault_status, venpay_discover_tools",
    "  * Live pay-per-call tools (3): venpay_solana_audit (0.001 SOL), venpay_firecrawl_scrape (0.002 SOL), venpay_elevenlabs_tts (0.005 SOL, max 300 chars)",
    "- Gated in v1: Commercial design & dev connectors (Figma, Framer, Recraft, Spline, Linear, GitHub Pro) are Coming Soon (Phase 2 Mainnet USDC) and are not callable yet.",
    "",
    "3. First Verification Tests to Run:",
    `a) Call venpay_vault_status and venpay_discover_tools to verify my vault balance and live prices. (If balance is 0, guide me to test at ${normalizedUrl}/sandbox or fund my vault at ${normalizedUrl}/vault.)`,
    `b) Run a read-only Devnet audit via venpay_solana_audit (0.001 SOL) on Program ID ${VENPAY_PROGRAM_ID} and report the Solana Explorer TX link (?cluster=devnet).`,
    `c) Optionally run one live paid API call (venpay_firecrawl_scrape on https://solana.com or venpay_elevenlabs_tts <= 300 chars) and verify the receipt at ${normalizedUrl}/analytics.`,
  ].join("\n");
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
      setupPrompt: buildHarnessSetupPrompt("antigravity", normalizedUrl),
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
      setupPrompt: buildHarnessSetupPrompt("opencode", normalizedUrl),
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
      setupPrompt: buildHarnessSetupPrompt("claude-cursor", normalizedUrl),
    },
  ] as const;
}

function legacyCopyText(text: string): boolean {
  if (typeof document === "undefined") return false;
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export function HarnessQuickstartTabs() {
  const instanceId = React.useId();
  const [selectedId, setSelectedId] = useState<HarnessTabId>("antigravity");
  const [viewMode, setViewMode] = useState<QuickstartViewMode>("prompt");
  const [copyStatus, setCopyStatus] = useState<{
    key: string | null;
    ok: boolean;
    message: string;
  }>({ key: null, ok: true, message: "" });
  const [gatewayUrl, setGatewayUrl] = useState<string>(() =>
    resolveQuickstartGatewayUrl(process.env.NEXT_PUBLIC_APP_URL)
  );
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAnnouncementRef = useRef<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const nextUrl = resolveQuickstartGatewayUrl(
        process.env.NEXT_PUBLIC_APP_URL,
        window.location.origin
      );
      setGatewayUrl(nextUrl);
    }
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const snippets = useMemo(() => buildHarnessSnippets(gatewayUrl), [gatewayUrl]);

  const selectAndFocus = (id: HarnessTabId) => {
    setSelectedId(id);
    const tabEl = tabRefs.current[id];
    if (tabEl) {
      tabEl.focus();
      tabEl.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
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

  const handleCopy = async (snippet: HarnessSnippet, mode: QuickstartViewMode) => {
    const key = `${snippet.id}:${mode}`;
    const textToCopy = mode === "prompt" ? snippet.setupPrompt : snippet.code;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);

    let ok = false;
    try {
      await navigator.clipboard.writeText(textToCopy);
      ok = true;
    } catch {
      ok = legacyCopyText(textToCopy);
    }

    let message = ok ? "Copied" : "Copy failed";
    if (message === lastAnnouncementRef.current) {
      message += "\u00A0";
    }
    lastAnnouncementRef.current = message;
    setCopyStatus({ key, ok, message });

    copyTimerRef.current = setTimeout(() => {
      setCopyStatus({ key: null, ok: true, message: "" });
    }, 2500);
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label="Supported AI harnesses"
        onKeyDown={handleKeyDown}
        className="flex flex-nowrap gap-1 overflow-x-auto border-b border-zinc-800"
      >
        {snippets.map((snippet) => {
          const isSelected = snippet.id === selectedId;
          const tabId = `${instanceId}-tab-${snippet.id}`;
          return (
            <button
              key={snippet.id}
              ref={(el) => {
                tabRefs.current[snippet.id] = el;
              }}
              type="button"
              role="tab"
              id={tabId}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectAndFocus(snippet.id)}
              className={`min-h-[44px] shrink-0 border-b-2 px-3 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 sm:px-4 sm:text-sm ${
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

      {snippets.map((snippet) => {
        const isSelected = snippet.id === selectedId;
        const tabId = `${instanceId}-tab-${snippet.id}`;
        const panelId = `${instanceId}-panel-${snippet.id}`;
        const activeKey = `${snippet.id}:${viewMode}`;
        const isFeedbackForCurrent = copyStatus.key === activeKey;
        const displayedContent = viewMode === "prompt" ? snippet.setupPrompt : snippet.code;

        return (
          <div
            key={snippet.id}
            role="tabpanel"
            id={panelId}
            aria-labelledby={tabId}
            hidden={!isSelected}
          >
            <div className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-emerald-300">{snippet.fileHint}</p>
                  <p className="mt-0.5 text-xs text-zinc-400">{snippet.verifyStep}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
                    <button
                      type="button"
                      aria-pressed={viewMode === "prompt"}
                      onClick={() => setViewMode("prompt")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                        viewMode === "prompt"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Agent Prompt
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === "config"}
                      onClick={() => setViewMode("config")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                        viewMode === "config"
                          ? "bg-zinc-800 text-white"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      JSON Config
                    </button>
                  </div>

                  <span className="inline-flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopy(snippet, viewMode)}
                    >
                      {isFeedbackForCurrent && copyStatus.ok ? (
                        <>
                          <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <CopyIcon className="h-3.5 w-3.5" />
                          <span>{viewMode === "prompt" ? "Copy Prompt" : "Copy JSON"}</span>
                        </>
                      )}
                    </Button>
                    <span
                      role="status"
                      className={`text-xs transition-opacity duration-150 ${
                        isFeedbackForCurrent
                          ? copyStatus.ok
                            ? "text-emerald-300 opacity-100"
                            : "text-red-400 opacity-100"
                          : "pointer-events-none sr-only opacity-0"
                      }`}
                    >
                      {isFeedbackForCurrent ? copyStatus.message : ""}
                    </span>
                  </span>
                </div>
              </div>

              {viewMode === "prompt" && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] text-zinc-300">
                  <span>
                    Demo scope: <strong className="text-emerald-300">5 MCP tools active</strong>{" "}
                    (2 vault utils + 3 Devnet paid tools). Commercial design SaaS stay{" "}
                    <span className="text-zinc-400">Coming Soon</span>.
                  </span>
                </div>
              )}

              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 sm:text-xs">
                <code>{displayedContent}</code>
              </pre>
            </div>
          </div>
        );
      })}
    </div>
  );
}
