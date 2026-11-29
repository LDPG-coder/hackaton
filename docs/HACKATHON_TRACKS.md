# Ven&Pay — Dev3Pack Hackathon Track Selection & Rationale

**Ven&Pay qualifies for 8 tracks in the Dev3Pack Global Hackathon (Nov 27–29, 2026 · Build Station Caracas), with every track backed by working code on Solana Devnet, live Vercel endpoints, and real partner SDKs — zero silent mocks.**

| Resource | Verified Value |
|---|---|
| **GitHub Repository (Public)** | `https://github.com/LDPG-coder/hackaton` |
| **Live Web App (Vercel)** | `https://hackaton-mu-gules.vercel.app` |
| **Solana Program ID (`venpay`, Devnet)** | [`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`](https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet) |
| **`ProtocolConfig` PDA (500 bps / 5% fee)** | `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn` |
| **Funded Demo `AgentVault` PDA** | [`C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`](https://explorer.solana.com/address/C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn?cluster=devnet) |
| **Verified `settle_call` TX** | [`QCrwRd...yyx8`](https://explorer.solana.com/tx/QCrwRdA7cHQPLBdu6cvvEEZ4p8ZSE611r8rtYUfLxmgWjALScH1QySfwqpYm8na6TaFmE9ytt7z4sNDveyyx8?cluster=devnet) |

---

## 8-Track Summary Matrix

| # | Track | Core Requirement | Why Ven&Pay Was Selected | Primary Repo & Live Evidence |
|---:|---|---|---|---|
| 1 | **Solana — Best App Overall** | Unique Rust/Anchor program on Devnet + public repo + live app + `< 3:00` product video | Custom Anchor `ToolRegistry`, `ProtocolConfig`, and `AgentVault` program powering atomic 95/5 settlements | [`programs/venpay/src/lib.rs`](../programs/venpay/src/lib.rs) · [`packages/shared/idl/venpay.json`](../packages/shared/idl/venpay.json) |
| 2 | **Solana — Best Agentic App** | Autonomous agent execution + on-chain financial guardrails | AI coding agents negotiate `HTTP 402` (`x402`) autonomously via a scoped `delegate` key capped by `max_per_call` | [`packages/mcp-plugin/src/`](../packages/mcp-plugin/src) · [`apps/web/src/lib/x402/pipeline.ts`](../apps/web/src/lib/x402/pipeline.ts) |
| 3 | **Dev3Pack Venezuela (Local)** | Solves a real Venezuelan / LATAM developer problem | Eliminates international credit card blocks and `$90+/mo` idle AI SaaS plans via `$1–$5` pay-per-call execution | [`README.md`](../README.md) · [`SavingsCalculator.tsx`](../apps/web/src/components/marketplace/SavingsCalculator.tsx) |
| 4 | **Coco Wallet (Venezuela Local)** | Companion Mini App using `@cocowallet/miniapp-sdk` without replacing Solana core | Mobile Bs (Pago Móvil) & Polygon USDC top-up + spend-alert companion adhering to Coco's dark UI kit | [`apps/coco-miniapp/`](../apps/coco-miniapp) · [`coco-bridge.ts`](../apps/coco-miniapp/src/lib/coco-bridge.ts) |
| 5 | **Pollar (Payments)** | `@pollar/react` / `@pollar/core` payments & onboarding + `<= 2:00` video | Social login, non-custodial Solana wallet provisioning, and live `/sandbox` `x402` signing via Pollar App `cmx0geg83002b0inu4p8qc8mw` | [`VenPayPollarProvider.tsx`](../apps/web/src/components/pollar/VenPayPollarProvider.tsx) · [`pollar-wallet.ts`](../apps/web/src/lib/adapters/pollar-wallet.ts) |
| 6 | **Firecrawl (AI)** | Real integration of Firecrawl API | Live pay-per-call `venpay_firecrawl_scrape` (`0.002 SOL` vs `$19/mo`) with SSRF protection & Supabase caching | [`firecrawl.ts`](../apps/web/src/lib/providers/firecrawl.ts) · [`ssrf.ts`](../apps/web/src/lib/providers/ssrf.ts) |
| 7 | **ElevenLabs (AI)** | Real integration of ElevenLabs API | Live pay-per-call `venpay_elevenlabs_tts` (`0.005 SOL` vs `$22/mo`) returning playable `audio/mpeg` MP3s | [`elevenlabs.ts`](../apps/web/src/lib/providers/elevenlabs.ts) · [`SandboxWorkspace.tsx`](../apps/web/src/components/sandbox/SandboxWorkspace.tsx) |
| 8 | **Supabase** | Live PostgreSQL + RLS backend powering core product state | Persists single-use `x402_nonces` anti-replay locks, verifiable `call_receipts`, `coco_topups`, and `tool_cache` | [`supabase/schema.sql`](../supabase/schema.sql) · [`apps/web/src/lib/repositories/`](../apps/web/src/lib/repositories) |

---

## Detailed Rationale Per Selected Track

### 1. Solana — Best App Overall
- **Why selected:** Ven&Pay's core trust, pricing, and settlement layer is a custom Rust/Anchor smart contract deployed on Solana Devnet (`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`), not an off-chain database wrapper.
- **How it satisfies the track:**
  - `ProtocolConfig` (`GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn`) enforces global fee accounting (`500` bps / `5%` protocol fee, `MAX_FEE_BPS = 2_000`).
  - `ToolRegistry` PDAs (`seeds = [b"tool", slug.as_bytes()]`) store verifiable pricing (`price_lamports`), schema hashes, verification flags, and on-chain call counters.
  - `AgentVault` PDAs (`seeds = [b"vault", owner.key().as_ref()]`) isolate prepaid funds per user with `deposit_vault`, `update_vault`, and owner-only `withdraw_vault`.
  - `settle_call` atomically splits `95%` to `tool.provider` and `5%` to `config.treasury` and emits `CallSettledEvent`.
- **Evidence:** [`programs/venpay/src/lib.rs`](../programs/venpay/src/lib.rs), [`programs/venpay/Anchor.toml`](../programs/venpay/Anchor.toml), [`packages/shared/idl/venpay.json`](../packages/shared/idl/venpay.json), live deployment on [Vercel](https://hackaton-mu-gules.vercel.app) (`/`, `/vault`, `/sandbox`, `/analytics`).

### 2. Solana — Best Agentic App
- **Why selected:** Ven&Pay turns AI coding agents (**Antigravity**, **OpenCode**, **Cursor**, **Claude Code**) into autonomous economic actors that discover tools, negotiate `HTTP 402 Payment Required`, sign Solana settlements, and stay bounded by on-chain spending guardrails.
- **How it satisfies the track:**
  - **Least-privilege delegation:** The local MCP proxy (`packages/mcp-plugin`) signs `settle_call` using a disposable `delegate` keypair constrained on-chain by `AgentVault.max_per_call`. Even if a prompt injection or runaway agent loops, it can never exceed `max_per_call` or call `withdraw_vault`.
  - **Universal `stdio` MCP Proxy + Embedded Wallet MCP App:** Exposes `venpay_vault_status` (rendering an interactive Wallet UI via `@modelcontextprotocol/ext-apps` at `ui://venpay/wallet.html`), `venpay_discover_tools`, `venpay_firecrawl_scrape`, `venpay_elevenlabs_tts`, and `venpay_solana_audit`.
  - **Strict `x402` Gateway Pipeline:** `X402GatewayPipeline` validates inputs (including SSRF checks) *before* issuing a `402` challenge, verifies confirmed Devnet transactions in `solana-verifier.ts`, and locks single-use nonces + `UNIQUE(tx_signature)` against replay attacks.
- **Evidence:** [`packages/mcp-plugin/src/server.ts`](../packages/mcp-plugin/src/server.ts), [`packages/mcp-plugin/src/x402-client.ts`](../packages/mcp-plugin/src/x402-client.ts), [`packages/mcp-plugin/src/solana-vault.ts`](../packages/mcp-plugin/src/solana-vault.ts), [`packages/mcp-plugin/ui/wallet-app.ts`](../packages/mcp-plugin/ui/wallet-app.ts), [`plugins/`](../plugins), [`apps/web/src/lib/x402/pipeline.ts`](../apps/web/src/lib/x402/pipeline.ts).

### 3. Dev3Pack Venezuela (Local Track)
- **Why selected:** Built at **Build Station Caracas** directly around a daily pain point for Venezuelan and LATAM builders: international credit card restrictions and `$90+/month` across stacked SaaS subscriptions (`$19/mo` Firecrawl + `$22/mo` ElevenLabs + `$49/mo` RPC/Dev tooling) just to test or run occasional MCP calls.
- **How it satisfies the track:**
  - Lets builders fund a small prepaid balance (`$1–$5`) and pay fractions of a cent per call (`0.001–0.005 SOL`) instead of locking into recurring USD card billing.
  - Provides live official BCV USD/VES exchange-rate quoting (`/api/ves-rate` in `apps/coco-miniapp`, reading `ve.dolarapi.com` with `open.er-api.com` fallback) and transparent local payment paths (`Pago Móvil Bs` and Polygon `USDC`).
  - Explicitly documents v1 Demo vs. Phase 2 Mainnet boundaries in [`docs/USER_FLOW.md`](./USER_FLOW.md) so there are no exaggerated claims.
- **Evidence:** [`README.md`](../README.md), [`docs/USER_FLOW.md`](./USER_FLOW.md), [`SavingsCalculator.tsx`](../apps/web/src/components/marketplace/SavingsCalculator.tsx), [`apps/coco-miniapp/src/app/api/ves-rate/route.ts`](../apps/coco-miniapp/src/app/api/ves-rate/route.ts).

### 4. Coco Wallet (Venezuela Local Track)
- **Why selected:** `apps/coco-miniapp` is a dedicated companion Mini App built with `@cocowallet/miniapp-sdk` specifically for Venezuelan mobile users inside Coco Wallet, while strictly respecting the boundary that Coco is the **top-up & spend-alert companion** (never replacing the Solana smart contract).
- **How it satisfies the track:**
  - Uses `MiniApp.getAddress()`, `MiniApp.getUserInfo()`, `MiniApp.requestAmount()`, `MiniApp.sendTransaction()` (Polygon `chainId 137` USDC), `MiniApp.recordTransaction()`, `MiniApp.requestPagoMovilPayout()`, and `MiniApp.notifications.enable()`.
  - Guards every bridge call with `window.flutter_inappwebview` checks (`isInCocoWebView`) so the app also renders cleanly in browser preview mode without crashing.
  - Adheres to Coco's dark UI design system (`#181818` background, `#00AF71` green accent, Poppins font, Spanish UI copy, `>= 44px` touch targets) and connects to `POST /api/coco/topup` with per-wallet cooldowns and `coco_topups` persistence.
- **Evidence:** [`apps/coco-miniapp/src/lib/coco-bridge.ts`](../apps/coco-miniapp/src/lib/coco-bridge.ts), [`apps/coco-miniapp/src/components/CocoTopUpApp.tsx`](../apps/coco-miniapp/src/components/CocoTopUpApp.tsx), [`apps/web/src/app/api/coco/topup/route.ts`](../apps/web/src/app/api/coco/topup/route.ts).

### 5. Pollar (Payments)
- **Why selected:** Ven&Pay integrates `@pollar/react` and `@pollar/core` (`VenPayPollarProvider`, `WalletButton`, and `PollarWalletAdapter`) so developers without a browser Solana extension can authenticate socially, provision a non-custodial Solana wallet, and execute live `x402` calls on `/sandbox`.
- **How it satisfies the track:**
  - Registered Pollar Sandbox App `Ven&Pay` (`cmx0geg83002b0inu4p8qc8mw`, `NEXT_PUBLIC_POLLAR_ENV=sandbox`).
  - Supports both Pollar **External SIWS** wallets and **Embedded** wallets cleanly on `/sandbox` via `PollarWalletAdapter` (`apps/web/src/lib/adapters/pollar-wallet.ts`).
  - Strictly enforces Pollar's **`<= 2:00` live-product-only demo video** guardrail (scripted at `01:50` in [`docs/DEMO_SCRIPT.md`](./DEMO_SCRIPT.md)).
- **Evidence:** [`VenPayPollarProvider.tsx`](../apps/web/src/components/pollar/VenPayPollarProvider.tsx), [`pollar-wallet.ts`](../apps/web/src/lib/adapters/pollar-wallet.ts), [`SandboxWorkspace.tsx`](../apps/web/src/components/sandbox/SandboxWorkspace.tsx).

### 6. Firecrawl (AI)
- **Why selected:** `firecrawl_scrape` (`venpay_firecrawl_scrape`) wraps the real Firecrawl v1 `/scrape` API (`https://api.firecrawl.dev/v1/scrape`) as a paid MCP tool (`0.002 SOL` per call vs `$19/mo` Hobby subscription) callable from both AI harnesses and `/sandbox`.
- **How it satisfies the track:**
  - Extracts clean Markdown, HTML, links, and metadata using a server-side `FIRECRAWL_API_KEY` (never exposed to end users).
  - Runs pre-charge SSRF validation (`ssrf.ts`, blocking `localhost` and private IP ranges), a `15s` strict timeout, and `300s` Supabase scrape caching (`tool_cache`).
  - Honest error handling: returns `HTTP 503 CONFIG_MISSING` if the server key is omitted — zero mocked scrape output.
- **Evidence:** [`firecrawl.ts`](../apps/web/src/lib/providers/firecrawl.ts), [`ssrf.ts`](../apps/web/src/lib/providers/ssrf.ts).

### 7. ElevenLabs (AI)
- **Why selected:** `elevenlabs_tts` (`venpay_elevenlabs_tts`) wraps the real ElevenLabs v1 text-to-speech API (`eleven_multilingual_v2`) as a pay-per-call MCP tool (`0.005 SOL` per call vs `$22/mo` Creator plan) with immediate audio playback.
- **How it satisfies the track:**
  - Synthesizes real `audio/mpeg` MP3 audio from text inputs using a server-side `ELEVENLABS_API_KEY`, enforcing a `300`-character demo guardrail (`ELEVENLABS_MAX_CHARS = 300`).
  - Returns base64 MP3 payloads rendered directly in an HTML5 `<audio>` player inside `/sandbox` and structured MCP outputs inside AI coding harnesses.
  - Honest error handling: returns `HTTP 503 CONFIG_MISSING` if unconfigured — zero synthetic audio placeholders.
- **Evidence:** [`elevenlabs.ts`](../apps/web/src/lib/providers/elevenlabs.ts), [`SandboxWorkspace.tsx`](../apps/web/src/components/sandbox/SandboxWorkspace.tsx).

### 8. Supabase
- **Why selected:** Supabase PostgreSQL + Row Level Security backs Ven&Pay's live production state (`"backend": "supabase"` verified on `https://hackaton-mu-gules.vercel.app/api/analytics`), providing atomic anti-replay protection and auditable telemetry.
- **How it satisfies the track:**
  - **`x402_nonces`:** Stores single-use `402` payment challenges with expiration (`expires_at`), consumption timestamp (`used_at`), and `tx_signature UNIQUE` so replaying a transaction immediately returns `HTTP 409`.
  - **`call_receipts`:** Persists every tool execution (`wallet_address`, `harness`, `payment_mode`, `tool_slug`, `amount_lamports`, `estimated_usd`, `retail_monthly_usd`, `tx_signature UNIQUE`, `explorer_url`).
  - **`coco_topups` & `tool_cache`:** Persists idempotent Coco Mini App credit bridges (`coco_tx_hash UNIQUE`) and short-lived scrape caches.
  - **Privacy & Security:** `analytics-privacy.ts` redacts `input_summary` globally and masks `cocoWalletAddress` (`0x...`) across public APIs while supporting wallet-scoped filtering (`/analytics?wallet=<pubkey>`).
- **Evidence:** [`supabase/schema.sql`](../supabase/schema.sql), [`apps/web/src/lib/repositories/`](../apps/web/src/lib/repositories), [`analytics-privacy.ts`](../apps/web/src/lib/analytics-privacy.ts), [`/analytics`](https://hackaton-mu-gules.vercel.app/analytics).

---

## Pre-Submission Compliance Checklist

- [x] **100% Built During Hackathon (Nov 27–29, 2026):** All contracts, gateway pipelines, MCP plugin/UI, web pages, and Coco Mini App authored within the hackathon window using standard SDKs.
- [x] **Public GitHub Repo & Program ID Visibility:** `https://github.com/LDPG-coder/hackaton` is Public and displays `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9` at the top of `README.md`.
- [x] **Zero Secrets Committed:** `.env.local`, `.venpay/`, API keys, and keypair JSON files remain gitignored; verified clean `git ls-files`.
- [x] **Honest v1 Scope:** Unkeyed upstream APIs fail cleanly (`503 CONFIG_MISSING`), Phase 2 SaaS tools (`Figma`, `Framer`, `Recraft`, `Spline`, `Linear`, `GitHub Pro`) remain `Coming Soon`, and Coco operates transparently as a Devnet credit bridge.
- [ ] **Final Demo Video (`<= 1:55` min):** Complete live-product recording following [`docs/DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) and attach link to `README.md` + Dev3Pack portal.
