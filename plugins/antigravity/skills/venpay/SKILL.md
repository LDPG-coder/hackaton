---
name: venpay
description: Use Ven&Pay pay-per-call MCP tools settled via HTTP 402 (x402) and scoped Solana Devnet AgentVault payments instead of asking users for SaaS API keys.
---

# Ven&Pay MCP Wallet Workflow

When using Ven&Pay tools (`venpay_*`):

1. **Discover & Check Guardrails First:** Call `venpay_vault_status` to verify the user's `AgentVault` balance and `max_per_call` limit on Solana Devnet, or `venpay_discover_tools` to confirm current on-chain tool pricing.
2. **Never Ask for SaaS API Keys or Main Wallet Private Keys:** The local MCP proxy signs `settle_call` using only the scoped `delegate` session keypair. Upstream provider keys (`Firecrawl`, `ElevenLabs`) remain server-side on the `x402` gateway.
3. **Respect Per-Call Caps:** Never override or bypass `VENPAY_MAX_PER_CALL_LAMPORTS` or the on-chain `AgentVault.max_per_call` ceiling. If a tool fails due to insufficient vault balance or exceeding `max_per_call`, inform the user clearly so they can deposit Devnet SOL or top up via Coco Wallet.
4. **Surface Verifiable Receipts:** After any paid call succeeds (`venpay_firecrawl_scrape`, `venpay_elevenlabs_tts`, `venpay_solana_audit`), report the confirmed Solana transaction signature, lamports spent, and clickable Solana Explorer link (`?cluster=devnet`).
