# Ven&Pay Config for OpenCode (Desktop & CLI)

This config registers `venpay-wallet` as a local `stdio` MCP server inside **OpenCode Desktop** or **OpenCode CLI** while keeping your scoped Solana `delegate` keypair strictly on your machine.

## Setup (macOS & Windows)

1. Build `mcp-plugin` from the repository root:
   ```bash
   pnpm install
   pnpm --filter mcp-plugin build
   ```
2. Export the required environment variables in your shell (or replace `{env:...}` placeholders in your local copy — never commit secrets):
   - `VENPAY_GATEWAY_URL` (e.g. `http://127.0.0.1:3000` or your Vercel deployment)
   - `VENPAY_PROGRAM_ID` (deployed Ven&Pay Solana Devnet Program ID)
   - `VENPAY_VAULT_OWNER` (owner public key of your `AgentVault` PDA)
   - `VENPAY_DELEGATE_KEYPAIR_PATH` (path to the scoped delegate keypair JSON)
3. Copy `plugins/opencode/opencode.json` to your repository root (or merge the `"mcp"` block into `~/.config/opencode/opencode.json`).
4. Inside OpenCode, run `/mcps` to verify `venpay-wallet` is connected and exposes the 5 `venpay_*` tools.

## OpenCode v1 vs v2 Schema Note

- **OpenCode v1 (current):** Uses top-level `"mcp": { "venpay-wallet": { "type": "local", "command": [...], "environment": { ... } } }` as shipped in [`opencode.json`](./opencode.json).
- **OpenCode v2 preview:** Some builds nest servers under `"mcp": { "servers": { "venpay-wallet": { ... } } }`. If your OpenCode build expects `mcp.servers`, wrap the `"venpay-wallet"` entry inside `"servers": { ... }`.
- **Remote HTTP option:** To connect to the hosted Streamable HTTP endpoint instead of local `stdio`, switch `"type"` to `"remote"` and set `"url": "https://<your-vercel-app>/api/mcp"`.
