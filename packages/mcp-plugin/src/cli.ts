#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadPluginConfig } from "./config.js";
import { logError, logInfo } from "./logger.js";
import { createVenPayMcpServer } from "./server.js";

async function main(): Promise<void> {
  const config = loadPluginConfig();
  const server = createVenPayMcpServer({ config });
  const transport = new StdioServerTransport();

  const shutdown = async (signal: string) => {
    logInfo("Shutting down Ven&Pay MCP stdio server", { signal });
    try {
      await server.close();
    } finally {
      process.exit(0);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await server.connect(transport);
  logInfo("Ven&Pay MCP stdio server connected", {
    harness: config.harness,
    gatewayUrl: config.gatewayUrl,
    programConfigured: Boolean(config.programId),
    vaultConfigured: Boolean(config.vaultOwner),
  });
}

main().catch((err) => {
  logError("Fatal startup error", {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
