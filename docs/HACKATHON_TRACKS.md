# Ven&Pay — Dev3Pack Hackathon Track Selection & Rationale

**Ven&Pay is submitted to 4 core & infrastructure tracks on the Dev3Pack portal (`Best App Overall on Solana`, `Best Agentic App on Solana`, `Best Solana app powered by Pollar`, and `Best Solana app using Supabase`), paired with regional Build Station Caracas / Coco Wallet alignment.**

| Resource | Verified Value |
|---|---|
| **GitHub Repository (Public)** | `https://github.com/LDPG-coder/hackaton` |
| **Live Web App (Vercel)** | `https://hackaton-mu-gules.vercel.app` |
| **Demo Video (`01:58`, `<= 2:00`)** | [`https://youtu.be/qsp2LH6BAxs`](https://youtu.be/qsp2LH6BAxs) |
| **Solana Program ID (`venpay`, Devnet)** | [`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`](https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet) |
| **`ProtocolConfig` PDA (500 bps / 5% fee)** | `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn` |
| **Funded Demo `AgentVault` PDA** | [`C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`](https://explorer.solana.com/address/C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn?cluster=devnet) |
| **Verified `settle_call` TX** | [`5kbTtM...tYXQof`](https://explorer.solana.com/tx/5kbTtM3L32rAritM9GsoKCFjEBGdcDKoQZrRnWthUttJx3DetESyzUvaMYbLF41TyrRSNU8Pn5sQFHjDuYtYXQof?cluster=devnet) |

---

## Selected Dev3Pack Portal Tracks (4)

| # | Track (Exact Portal Label) | Core Requirement | Why Ven&Pay Qualifies | Primary Repo & Live Evidence |
|---:|---|---|---|---|
| 1 | **Best App Overall on Solana** | Custom Rust/Anchor program on Devnet + public repo + live app + `< 3:00` product video | Custom Anchor `ToolRegistry`, `ProtocolConfig`, and `AgentVault` program powering atomic 95/5 settlements | [`programs/venpay/src/lib.rs`](../programs/venpay/src/lib.rs) · [`packages/shared/idl/venpay.json`](../packages/shared/idl/venpay.json) |
| 2 | **Best Agentic App on Solana** | Autonomous agent execution + on-chain financial guardrails | AI coding agents negotiate `HTTP 402` (`x402`) autonomously via a scoped `delegate` key capped by `max_per_call` | [`packages/mcp-plugin/src/`](../packages/mcp-plugin/src) · [`apps/web/src/lib/x402/pipeline.ts`](../apps/web/src/lib/x402/pipeline.ts) |
| 3 | **Best Solana app powered by Pollar** | `@pollar/react` / `@pollar/core` payments & onboarding + `<= 2:00` video | Social login, non-custodial Solana wallet provisioning, and live `/sandbox` `x402` signing via Pollar App `cmx0geg83002b0inu4p8qc8mw` | [`VenPayPollarProvider.tsx`](../apps/web/src/components/pollar/VenPayPollarProvider.tsx) · [`pollar-wallet.ts`](../apps/web/src/lib/adapters/pollar-wallet.ts) |
| 4 | **Best Solana app using Supabase** | Live PostgreSQL + RLS backend powering core product state | Persists single-use `x402_nonces` anti-replay locks, verifiable `call_receipts`, `coco_topups`, and `tool_cache` | [`supabase/schema.sql`](../supabase/schema.sql) · [`apps/web/src/lib/repositories/`](../apps/web/src/lib/repositories) |

---

## Local Hub & Regional Alignment (Venezuela)

- **Local Hub (`Dev3pack Build Station (Caracas) — Caracas, Venezuela`):** Solves international card restrictions and `$20+/mo` stacked SaaS subscriptions for Venezuelan and LATAM creators by letting them fund one small balance and spend it freely across paid MCP tools.
- **Coco Wallet Companion (`apps/coco-miniapp`):** Built with `@cocowallet/miniapp-sdk` as a Venezuelan mobile top-up and spend-alert companion (`USDC` on Polygon + `Pago Móvil (Bs)` at live BCV rates), strictly complementing—never replacing—the Solana Devnet smart contract.

---

## Intentionally Out of Track Scope (Optional Catalog Examples)

Ven&Pay is a universal pay-per-call MCP wallet and marketplace, not tied to any single upstream AI SaaS vendor. Although `firecrawl_scrape` and `elevenlabs_tts` are implemented as optional catalog examples in `/sandbox` and `packages/mcp-plugin` to demonstrate real `HTTP 402` settlement alongside `solana_audit`, they are **optional pluggable providers** rather than core dependencies of our solution—so **Best Solana app using Firecrawl** and **Best Solana app built with ElevenLabs** were intentionally left unselected on the Dev3Pack portal.

---

## Detailed Rationale Per Submitted Track & Regional Alignment

### 1. Best App Overall on Solana
- **Why selected:** Ven&Pay's core trust, pricing, and settlement layer is a custom Rust/Anchor smart contract deployed on Solana Devnet (`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`), not an off-chain database wrapper.
- **How it satisfies the track:**
  - `ProtocolConfig` (`GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn`) enforces global fee accounting (`500` bps / `5%` protocol fee, `MAX_FEE_BPS = 2_000`).
  - `ToolRegistry` PDAs (`seeds = [b"tool", slug.as_bytes()]`) store verifiable pricing (`price_lamports`), schema hashes, verification flags, and on-chain call counters.
  - `AgentVault` PDAs (`seeds = [b"vault", owner.key().as_ref()]`) isolate prepaid funds per user with `deposit_vault`, `update_vault`, and owner-only `withdraw_vault`.
  - `settle_call` atomically splits `95%` to `tool.provider` and `5%` to `config.treasury` and emits `CallSettledEvent`.
- **Evidence:** [`programs/venpay/src/lib.rs`](../programs/venpay/src/lib.rs), [`programs/venpay/Anchor.toml`](../programs/venpay/Anchor.toml), [`packages/shared/idl/venpay.json`](../packages/shared/idl/venpay.json), live deployment on [Vercel](https://hackaton-mu-gules.vercel.app) (`/`, `/vault`, `/sandbox`, `/analytics`).

### 2. Best Agentic App on Solana
- **Why selected:** Ven&Pay turns AI coding agents (**Antigravity**, **OpenCode**, **Cursor**, **Claude Code**) into autonomous economic actors that discover tools, negotiate `HTTP 402 Payment Required`, sign Solana settlements, and stay bounded by on-chain spending guardrails.
- **How it satisfies the track:**
  - **Least-privilege delegation:** The local MCP proxy (`packages/mcp-plugin`) signs `settle_call` using a disposable `delegate` keypair constrained on-chain by `AgentVault.max_per_call`. Even if a prompt injection or runaway agent loops, it can never exceed `max_per_call` or call `withdraw_vault`.
  - **Universal `stdio` MCP Proxy + Embedded Wallet MCP App:** Exposes `venpay_vault_status` (rendering an interactive Wallet UI via `@modelcontextprotocol/ext-apps` at `ui://venpay/wallet.html`), `venpay_discover_tools`, and pay-per-call tool execution (`venpay_solana_audit` plus optional catalog providers).
  - **Strict `x402` Gateway Pipeline:** `X402GatewayPipeline` validates inputs (including SSRF checks) *before* issuing a `402` challenge, verifies confirmed Devnet transactions in `solana-verifier.ts`, and locks single-use nonces + `UNIQUE(tx_signature)` against replay attacks.
- **Evidence:** [`packages/mcp-plugin/src/server.ts`](../packages/mcp-plugin/src/server.ts), [`packages/mcp-plugin/src/x402-client.ts`](../packages/mcp-plugin/src/x402-client.ts), [`packages/mcp-plugin/src/solana-vault.ts`](../packages/mcp-plugin/src/solana-vault.ts), [`packages/mcp-plugin/ui/wallet-app.ts`](../packages/mcp-plugin/ui/wallet-app.ts), [`plugins/`](../plugins), [`apps/web/src/lib/x402/pipeline.ts`](../apps/web/src/lib/x402/pipeline.ts).

### 3. Best Solana app powered by Pollar
- **Why selected:** Ven&Pay integrates `@pollar/react` and `@pollar/core` (`VenPayPollarProvider`, `WalletButton`, and `PollarWalletAdapter`) so developers without a browser Solana extension can authenticate socially, provision a non-custodial Solana wallet, and execute live `x402` calls on `/sandbox`.
- **How it satisfies the track:**
  - Registered Pollar Sandbox App `Ven&Pay` (`cmx0geg83002b0inu4p8qc8mw`, `NEXT_PUBLIC_POLLAR_ENV=sandbox`).
  - Supports both Pollar **External SIWS** wallets and **Embedded** wallets cleanly on `/sandbox` via `PollarWalletAdapter` (`apps/web/src/lib/adapters/pollar-wallet.ts`).
  - Strictly satisfies Pollar's **`<= 2:00` live-product-only demo video** rule (`01:58` live demo at [`https://youtu.be/qsp2LH6BAxs`](https://youtu.be/qsp2LH6BAxs)).
- **Evidence:** [`VenPayPollarProvider.tsx`](../apps/web/src/components/pollar/VenPayPollarProvider.tsx), [`pollar-wallet.ts`](../apps/web/src/lib/adapters/pollar-wallet.ts), [`SandboxWorkspace.tsx`](../apps/web/src/components/sandbox/SandboxWorkspace.tsx).

### 4. Best Solana app using Supabase
- **Why selected:** Supabase PostgreSQL + Row Level Security backs Ven&Pay's live production state (`"backend": "supabase"` verified on `https://hackaton-mu-gules.vercel.app/api/analytics`), providing atomic anti-replay protection and auditable telemetry.
- **How it satisfies the track:**
  - **`x402_nonces`:** Stores single-use `402` payment challenges with expiration (`expires_at`), consumption timestamp (`used_at`), and `tx_signature UNIQUE` so replaying a transaction immediately returns `HTTP 409`.
  - **`call_receipts`:** Persists every tool execution (`wallet_address`, `harness`, `payment_mode`, `tool_slug`, `amount_lamports`, `estimated_usd`, `retail_monthly_usd`, `tx_signature UNIQUE`, `explorer_url`).
  - **`coco_topups` & `tool_cache`:** Persists idempotent Coco Mini App credit bridges (`coco_tx_hash UNIQUE`) and short-lived tool caches.
  - **Privacy & Security:** `analytics-privacy.ts` redacts `input_summary` globally and masks `cocoWalletAddress` (`0x...`) across public APIs while supporting wallet-scoped filtering (`/analytics?wallet=<pubkey>`).
- **Evidence:** [`supabase/schema.sql`](../supabase/schema.sql), [`apps/web/src/lib/repositories/`](../apps/web/src/lib/repositories), [`analytics-privacy.ts`](../apps/web/src/lib/analytics-privacy.ts), [`/analytics`](https://hackaton-mu-gules.vercel.app/analytics).

### Venezuela Local Hub & Coco Wallet Companion
- **Why included:** Built at **Dev3pack Build Station (Caracas)** directly for Venezuelan and LATAM creators facing international card blocks and `$20+/mo` per-tool subscriptions.
- **How it works:**
  - `apps/coco-miniapp` uses `@cocowallet/miniapp-sdk` (`MiniApp.getAddress()`, `requestAmount()`, `sendTransaction()`, `recordTransaction()`, `requestPagoMovilPayout()`, `notifications.enable()`) with `window.flutter_inappwebview` guards, live official BCV USD/VES quoting (`/api/ves-rate`), and Coco's dark UI kit (`#181818`, `#00AF71`, Poppins, Spanish copy).
  - Bridges credit intents to `POST /api/coco/topup` with per-wallet cooldowns and `coco_topups` persistence.
- **Evidence:** [`apps/coco-miniapp/src/lib/coco-bridge.ts`](../apps/coco-miniapp/src/lib/coco-bridge.ts), [`apps/coco-miniapp/src/components/CocoTopUpApp.tsx`](../apps/coco-miniapp/src/components/CocoTopUpApp.tsx), [`apps/web/src/app/api/coco/topup/route.ts`](../apps/web/src/app/api/coco/topup/route.ts).

---

## Pre-Submission Compliance Checklist

- [x] **100% Built During Hackathon (Nov 27–29, 2026):** All contracts, gateway pipelines, MCP plugin/UI, web pages, and Coco Mini App authored within the hackathon window using standard SDKs.
- [x] **Public GitHub Repo & Program ID Visibility:** `https://github.com/LDPG-coder/hackaton` is Public and displays `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9` at the top of `README.md`.
- [x] **Zero Secrets Committed:** `.env.local`, `.venpay/`, API keys, and keypair JSON files remain gitignored; verified clean `git ls-files`.
- [x] **Honest v1 Scope:** Unkeyed upstream APIs fail cleanly (`503 CONFIG_MISSING`), Phase 2 SaaS tools (`Figma`, `Framer`, `Recraft`, `Spline`, `Linear`, `GitHub Pro`) remain `Coming Soon`, and Coco operates transparently as a Devnet credit bridge.
- [x] **Final Demo Video (`01:58`, `<= 2:00`):** Live-product video published (Unlisted) at [`https://youtu.be/qsp2LH6BAxs`](https://youtu.be/qsp2LH6BAxs) and attached to `README.md` + Dev3Pack portal.
