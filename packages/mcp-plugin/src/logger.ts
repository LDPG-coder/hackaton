/**
 * Strictly stdio-clean logger for the Ven&Pay MCP proxy.
 * All diagnostics MUST go to stderr because stdout carries MCP JSON-RPC frames.
 */
function formatLine(level: "INFO" | "WARN" | "ERROR", message: string, meta?: Record<string, unknown>): string {
  const timestamp = new Date().toISOString();
  if (!meta || Object.keys(meta).length === 0) {
    return `[venpay-mcp] ${timestamp} ${level} ${message}\n`;
  }
  return `[venpay-mcp] ${timestamp} ${level} ${message} ${JSON.stringify(meta)}\n`;
}

export function logInfo(message: string, meta?: Record<string, unknown>): void {
  process.stderr.write(formatLine("INFO", message, meta));
}

export function logWarn(message: string, meta?: Record<string, unknown>): void {
  process.stderr.write(formatLine("WARN", message, meta));
}

export function logError(message: string, meta?: Record<string, unknown>): void {
  process.stderr.write(formatLine("ERROR", message, meta));
}
