# Ven&Pay Plugin for Antigravity (Desktop & CLI)

Universal `stdio` MCP + `x402` Solana Devnet Wallet Proxy for Antigravity.

## Setup (macOS & Windows)

1. Build the MCP proxy from the repository root:
   ```bash
   pnpm install
   pnpm --filter mcp-plugin build
   ```
2. Copy `plugins/antigravity/` into your Antigravity plugins directory (`~/.gemini/config/plugins/venpay/` on macOS or `%USERPROFILE%\.gemini\config\plugins\venpay\` on Windows) or reference `mcp_config.json` in your Antigravity MCP settings.
3. Update `args` to point to `packages/mcp-plugin/dist/cli.js` (relative to the repository root, or adjust to your local clone directory) and fill in:
   - `VENPAY_GATEWAY_URL`: Local (`http://127.0.0.1:3000`) or deployed Vercel URL.
   - `VENPAY_PROGRAM_ID`: Deployed `venpay` Solana Devnet Program ID.
   - `VENPAY_VAULT_OWNER`: Your Solana Devnet wallet address owning the `AgentVault` PDA.
   - `VENPAY_DELEGATE_KEYPAIR_PATH`: Path to the **scoped** delegate keypair JSON (never your main wallet keypair).
4. Enable the plugin in Antigravity Customizations and verify tools appear (`venpay_vault_status`, `venpay_discover_tools`, `venpay_firecrawl_scrape`, `venpay_elevenlabs_tts`, `venpay_solana_audit`).
