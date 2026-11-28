# Ven&Pay MCP Config for Claude Code & Cursor

Standard `.mcp.json` configuration for connecting **Claude Code** or **Cursor** to the Ven&Pay local `stdio` MCP wallet proxy.

## Setup

1. Build `mcp-plugin` from the repository root:
   ```bash
   pnpm install
   pnpm --filter mcp-plugin build
   ```
2. Copy `plugins/claude-cursor/.mcp.json` to your project root (or Cursor `~/.cursor/mcp.json`) and set `VENPAY_PROGRAM_ID`, `VENPAY_VAULT_OWNER`, and `VENPAY_DELEGATE_KEYPAIR_PATH` (never commit real keypair paths or secrets).
3. For Cursor, set `"VENPAY_HARNESS": "cursor"` (defaults to `"claude"` for Claude Code) so Analytics attributes receipts accurately.
4. Restart or reload MCP servers in Claude Code / Cursor and call `venpay_vault_status` to confirm connectivity.
