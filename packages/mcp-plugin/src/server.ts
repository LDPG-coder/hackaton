import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { loadPluginConfig, type VenPayPluginConfig } from "./config.js";
import { logError } from "./logger.js";
import { SolanaVaultClient, type VaultSettler } from "./solana-vault.js";
import { VenPayX402Client, type CuratedToolSlug, type FetchLike } from "./x402-client.js";

function okJson(payload: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorText(toolName: string, err: unknown): CallToolResult {
  const message = err instanceof Error ? err.message : String(err);
  logError("MCP tool execution failed", { toolName, message });
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            error: true,
            tool: toolName,
            message,
          },
          null,
          2
        ),
      },
    ],
  };
}

export interface CreateVenPayServerOptions {
  config?: VenPayPluginConfig;
  settler?: VaultSettler;
  fetchImpl?: FetchLike;
}

export function createVenPayMcpServer(options: CreateVenPayServerOptions = {}): McpServer {
  const config = options.config ?? loadPluginConfig();
  const settler = options.settler ?? new SolanaVaultClient(config.solanaRpcUrl);
  const client = new VenPayX402Client({
    config,
    settler,
    fetchImpl: options.fetchImpl,
  });

  const server = new McpServer({
    name: "venpay-wallet",
    version: "0.1.0",
  });

  server.registerTool(
    "venpay_vault_status",
    {
      title: "Ven&Pay AgentVault Status",
      description:
        "Inspect the Solana Devnet AgentVault PDA balance, max_per_call guardrail, and scoped delegate status.",
      inputSchema: {
        vaultOwner: z
          .string()
          .min(32)
          .max(44)
          .optional()
          .describe("Optional Solana vault owner address; defaults to VENPAY_VAULT_OWNER."),
      },
    },
    async (args) => {
      try {
        const status = await client.getVaultStatus(args.vaultOwner);
        return okJson(status);
      } catch (err) {
        return errorText("venpay_vault_status", err);
      }
    }
  );

  server.registerTool(
    "venpay_discover_tools",
    {
      title: "Discover Verified Ven&Pay MCP Tools",
      description:
        "List verified pay-per-call MCP tools with Solana Devnet pricing, monthly SaaS savings comparison, and Coming Soon integrations.",
    },
    async () => {
      try {
        const discovery = await client.discoverTools();
        return okJson(discovery);
      } catch (err) {
        return errorText("venpay_discover_tools", err);
      }
    }
  );

  const runPaid = async (
    mcpToolName: string,
    slug: CuratedToolSlug,
    payload: Record<string, unknown>
  ): Promise<CallToolResult> => {
    try {
      const result = await client.callPaidTool(slug, payload);
      return okJson({
        toolSlug: result.toolSlug,
        settled: result.payment !== null,
        payment: result.payment,
        result: result.data,
      });
    } catch (err) {
      return errorText(mcpToolName, err);
    }
  };

  server.registerTool(
    "venpay_firecrawl_scrape",
    {
      title: "Firecrawl Web Scrape (Pay-Per-Call)",
      description:
        "Scrape a public http/https URL into clean markdown/HTML/links via Firecrawl, settled automatically via HTTP 402 on Solana Devnet.",
      inputSchema: {
        url: z.string().url().describe("Public http:// or https:// URL to scrape."),
        formats: z
          .array(z.enum(["markdown", "html", "links"]))
          .optional()
          .describe("Optional output formats requested from Firecrawl."),
      },
    },
    async (args) =>
      runPaid("venpay_firecrawl_scrape", "firecrawl_scrape", {
        url: args.url,
        ...(args.formats ? { formats: args.formats } : {}),
      })
  );

  server.registerTool(
    "venpay_elevenlabs_tts",
    {
      title: "ElevenLabs Voice Synthesis (Pay-Per-Call)",
      description:
        "Generate natural speech MP3 audio (base64, max 300 chars) via ElevenLabs, settled automatically via HTTP 402 on Solana Devnet.",
      inputSchema: {
        text: z
          .string()
          .min(1)
          .max(300)
          .describe("Text to synthesize (maximum 300 characters in demo mode)."),
        voiceId: z.string().min(1).optional().describe("Optional ElevenLabs voice ID override."),
      },
    },
    async (args) =>
      runPaid("venpay_elevenlabs_tts", "elevenlabs_tts", {
        text: args.text,
        ...(args.voiceId ? { voiceId: args.voiceId } : {}),
      })
  );

  server.registerTool(
    "venpay_solana_audit",
    {
      title: "Solana Account & Token Audit (Pay-Per-Call)",
      description:
        "Run a read-only Solana account, SPL token holdings, and recent signature audit on Devnet or Mainnet via x402 micropayment.",
      inputSchema: {
        address: z.string().min(32).max(44).describe("Base58 Solana wallet or account address."),
        network: z
          .enum(["devnet", "mainnet-beta"])
          .default("devnet")
          .describe("Solana cluster to inspect."),
      },
    },
    async (args) =>
      runPaid("venpay_solana_audit", "solana_audit", {
        address: args.address,
        network: args.network,
      })
  );

  return server;
}
