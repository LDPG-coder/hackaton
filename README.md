# Ven&Pay — Pay-Per-Call MCP Wallet & Verified Marketplace on Solana

> **Stop paying \$20–\$99/month × 10 SaaS subscriptions just to let your AI agent call external tools.**  
> **Ven&Pay** (*Venezuela & Pay* / *"Ven y Paga"*) brings **`x402` Solana micropayments**, **on-chain spending guardrails**, and **verified MCP tools** directly into **Antigravity, OpenCode, Cursor, and Claude Code** — with Venezuelan top-up rails via **Coco Wallet** and **Pollar**.

Built for the **Dev3Pack Global Hackathon (Nov 27–29, 2026)** · Hub: **Build Station Caracas 🇻🇪**

---

## Solana Deployment (Devnet)

**Anchor Program ID (`venpay`):** [`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`](https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet)

| Artifact | Value |
|---|---|
| **Network** | Solana Devnet |
| **Program ID (`venpay`)** | `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9` |
| **Explorer** | https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet |
| **ProtocolConfig PDA** | `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn` (5% fee = 500 bps) |
| **Verified `settle_call` TX** | https://explorer.solana.com/tx/QCrwRdA7cHQPLBdu6cvvEEZ4p8ZSE611r8rtYUfLxmgWjALScH1QySfwqpYm8na6TaFmE9ytt7z4sNDveyyx8?cluster=devnet |
| **Funded Demo `AgentVault` PDA** | [`C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`](https://explorer.solana.com/address/C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn?cluster=devnet) |
| **Live Web App (Vercel)** | [`https://hackaton-mu-gules.vercel.app`](https://hackaton-mu-gules.vercel.app) |
| **Live Coco Mini App (Vercel)** | [`https://venpay-coco.vercel.app`](https://venpay-coco.vercel.app) |
| **Demo Video (≤ 2 min)** | [`https://youtu.be/qsp2LH6BAxs`](https://youtu.be/qsp2LH6BAxs) (`01:58` live product demo) |

> **Transparency Note (Hackathon Rule & v1 Boundaries):**  
> 100% of Ven&Pay (Rust/Anchor Solana program, Next.js `x402` gateway, universal `stdio` MCP proxy, Marketplace/Sandbox/Vault/Analytics UI, and Coco Wallet Mini App) is built from scratch during the **Dev3Pack Global Hackathon (Nov 27–29, 2026)** using standard open-source SDKs and provider APIs (`@solana/web3.js`, `@modelcontextprotocol/sdk`, `@supabase/supabase-js`, `@pollar/react`, `@cocowallet/miniapp-sdk`, Firecrawl, ElevenLabs).  
> **v1 Hackathon Boundaries:**
> - **Hackathon Demo Billing & Paid SaaS Subscriptions (No Silent Mocks):** `v1` settles `x402` calls on **Solana Devnet** so anyone can test real `HTTP 402` negotiation, `AgentVault` spend caps, and `settle_call` receipts without financial risk. Because Devnet tokens carry zero fiat value, the gateway does **not** make unbilled calls against third-party paid SaaS plans (`Figma`, `Framer`, `Recraft`, `Spline`, `Linear`, `GitHub Pro` showcase connectors remain non-executable `Coming Soon`), and only runs real **Firecrawl** / **ElevenLabs** calls when server-side hackathon API keys are configured (cleanly returning `HTTP 503 CONFIG_MISSING` otherwise). See [docs/USER_FLOW.md](./docs/USER_FLOW.md) for the full 3-tier execution and economic rationale.
> - **Open Community MCP Publishing ("Coming Soon"):** Intentionally gated in v1 until automated security sandboxing, schema verification, and stake-slashing audits are complete, ensuring only curated verified tools (`firecrawl_scrape`, `elevenlabs_tts`, `solana_audit`) are exposed.
> - **Coco Polygon-to-Solana Devnet Credit Bridge:** In v1, `apps/coco-miniapp` uses `@cocowallet/miniapp-sdk` to quote live BCV USD/VES rates (`/api/ves-rate`), record Polygon USDC and Pago Móvil (Bs) top-up intents in Supabase (`coco_topups`), and bridge bounded Devnet demo credits (up to `0.1 SOL` per top-up) to your `AgentVault` via `/api/coco/topup`; Mainnet SPL USDC auto-routing is scheduled for Phase 2.
> - **`Analytics` Public Devnet Explorer vs. Production Privacy:** In v1, global `/analytics` acts as an auditable **Public Devnet Explorer** (`USING (true)` read policies in Supabase + zero sign-up wall) while **redacting `input_summary` globally and masking `cocoWalletAddress` (`0x...`) across public APIs**. Wallet-scoped `/analytics?wallet=<pubkey>` (used by detected local wallets in UI and IDE `venpay_vault_status`) displays full Devnet receipts including `input_summary`; `GET /api/coco/topup` requires `?solanaVaultOwner=<pubkey>`, `POST /api/coco/topup` enforces a per-wallet relayer cooldown, `vault_settle` verifies on-chain `AgentVault` PDA ownership, and `sandbox_demo` verifies the on-chain fee payer. Production/Mainnet upgrades user analytics to **Sign-In With Solana (SIWS)** (`HttpOnly` sessions), wallet-scoped Supabase RLS, and anonymized public aggregates only.

---

## Why Ven&Pay?

1. **The Problem (Especially Acute in Venezuela & LATAM):**  
   AI coding harnesses (**Antigravity**, **OpenCode**, **Cursor**, **Claude Code**) become dramatically more powerful with external MCP tools (web scraping, voice synthesis, design, on-chain data). Today, every provider demands a separate monthly subscription and an international credit card — or forces devs to trust unverified third-party MCP servers.
2. **The Solution:**  
   - **On-Chain Verified MCP Registry & Agent Vault (Solana Rust/Anchor):** Tools are registered on-chain with verifiable pricing and call/reliability counters. Users fund a non-custodial **Agent Vault PDA** with strict `max_per_call` limits and 1-click withdrawal — an agent can never drain your main wallet.
   - **Universal Harness Plugin (`packages/mcp-plugin`):** One lightweight `stdio` MCP bridge for **Antigravity**, **OpenCode**, **Cursor**, and **Claude Code** that transparently negotiates `HTTP 402 Payment Required` (`x402`), settles micropayments on Solana Devnet, and returns real tool results with **zero SaaS API keys required from the end user**.
   - **Curated Real Tools Live Today:** Powered by real APIs (**Firecrawl** web extraction, **ElevenLabs** voice synthesis, and **Solana On-Chain Audit**).
   - **Local Venezuelan Rails:** Onboarding & wallet management via **Pollar**, plus a companion **Coco Wallet Mini App** (`@cocowallet/miniapp-sdk`) to top up credits in **USDC / Pago Móvil (Bs)** and receive push spend alerts.

---

## End-to-End User Flow

From needing a one-off paid tool call to settling over `x402` on Solana Devnet and reclaiming unused balance — full walkthrough and billing boundaries in [docs/USER_FLOW.md](./docs/USER_FLOW.md):

```mermaid
flowchart TD
    S1["1. Triggering Problem - Need 1 to 10 tool calls without paying monthly SaaS plans"]
    S2["2. Fund and Identity - Pollar Wallet or Coco Mini App at live BCV VES rate"]
    S3["3. Scoped AgentVault PDA - Deposit SOL, set max_per_call, authorize delegate"]
    S4["4. AI Harness or Sandbox - Call MCP tool via local plugin or /sandbox"]
    S5["5. HTTP 402 and settle_call - Verify Devnet TX, nonce, and unique signature"]
    T1["Live and Keyed Tiers - solana_audit live; Firecrawl/ElevenLabs keyed (503 if unset)"]
    T3["Coming Soon Tier - Paid design/SaaS showcase non-executable until Mainnet USDC"]
    S6["6. Receipt and Withdraw - Log Supabase receipt + withdraw unspent SOL anytime"]

    S1 --> S2 --> S3 --> S4 --> S5 --> T1 --> S6
    S4 -.->|"Marketplace catalog only"| T3
```

1. **Need:** A developer wants to test or complete a one-off task without locking into `$15-$49/mo` SaaS subscriptions.
2. **Top Up & Vault:** Onboard via Pollar or Coco Wallet Mini App (`USDC` / `Pago Móvil Bs` at live BCV rates), fund a non-custodial `AgentVault` PDA, and cap `max_per_call`.
3. **Call & Settle:** Trigger a tool from Antigravity, OpenCode, Cursor, Claude Code, or `/sandbox`; `packages/mcp-plugin` negotiates `HTTP 402` and signs an atomic `95%/5%` `settle_call` on Solana Devnet.
4. **Execute Honestly & Reclaim:** Live on-chain RPC runs immediately, Firecrawl/ElevenLabs call real upstream APIs only when server hackathon keys exist (returning `503 CONFIG_MISSING` otherwise), Phase 2 SaaS tools stay gated as `Coming Soon`, and unused SOL remains owner-withdrawable anytime.

---

## Architecture Overview

```text
Antigravity / OpenCode / Cursor / Claude Code
          │  (MCP stdio / HTTP)
          ▼
 packages/mcp-plugin  ───────►  Solana Devnet (Anchor Program: venpay)
 (x402 Wallet Proxy)              ├── ToolRegistry PDA (Verified Tools + Reputation)
          │                       ├── AgentVault PDA   (Prepaid Cap + max_per_call)
          │ (HTTP 402 / X-PAYMENT)└── settle_call      (Atomic 95/5 Split + Event)
          ▼
   apps/web (Next.js) ───────►  Real Upstream Tool Providers
   ├── x402 MCP Gateway           ├── Firecrawl (Web Scraping & Extraction)
   ├── Marketplace & Analytics    ├── ElevenLabs (Voice Synthesis TTS)
   ├── Pollar Wallet Onboarding   └── Solana RPC (On-Chain Account Audit)
   └── 1-Click Live Sandbox
          ▲
          │ (Receipts, Analytics, Anti-Replay Nonces, Top-Up Ledger)
       Supabase  ◄───────────  apps/coco-miniapp (Coco Wallet WebView: USDC / Pago Móvil Bs)
```

For full technical architecture, PDA schemas, design patterns, and the `x402` wire contract, see [PROJECT.md](./PROJECT.md).

---

## Monorepo Structure

```text
hackaton/
├── README.md                 # Project overview, deployment addresses, and quickstart
├── PROJECT.md                # Full technical spec, design patterns, schemas & stages
├── AGENTS.md                 # Fast-cycle engineering rules for Antigravity & OpenCode
├── docs/
│   ├── HACKATHON_TRACKS.md   # Submitted track rationale (4 portal tracks + Caracas local hub) & proof
│   ├── USER_FLOW.md          # End-to-end user flow diagram & hackathon billing boundaries
│   ├── DEMO_SCRIPT.md        # Timed <= 2:00 demo video execution script
│   └── DEV3PACK_CHECKLIST.md # 5-step Dev3Pack submission checklist & track mapping
├── programs/
│   └── venpay/               # Rust/Anchor Solana program (ToolRegistry + AgentVault)
├── packages/
│   ├── shared/               # Shared types, Zod schemas, Anchor IDL, PaymentRail interfaces
│   └── mcp-plugin/           # Universal stdio MCP + x402 wallet bridge
├── plugins/
│   ├── antigravity/          # Native Antigravity plugin bundle (plugin.json + mcp_config.json + SKILL.md)
│   ├── opencode/             # Ready-to-use opencode.json (Desktop & CLI)
│   └── claude-cursor/        # Standard .mcp.json for Claude Code & Cursor
└── apps/
    ├── web/                  # Next.js Marketplace, x402 Gateway, Analytics, Pollar & Live Sandbox
    └── coco-miniapp/         # Coco Wallet Mini App (Bs/USDC top-up & push notifications)
```

---

## Dev3Pack Hackathon Tracks (4 Portal Tracks + Caracas Local Hub)

Full track-by-track justification, hackathon requirement mapping, and verifiable proof are documented in **[docs/HACKATHON_TRACKS.md](./docs/HACKATHON_TRACKS.md)**.

| # | Track | Why Selected & Verifiable Proof |
|---:|---|---|
| 1 | **Best App Overall on Solana** | Custom Rust/Anchor program (`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`) on Devnet (`ToolRegistry`, `ProtocolConfig`, `AgentVault`, atomic 95/5 `settle_call`). |
| 2 | **Best Agentic App on Solana** | Autonomous `HTTP 402` (`x402`) settlement inside AI harnesses via `packages/mcp-plugin` + embedded Wallet MCP App UI + on-chain `max_per_call` & scoped `delegate` guardrails. |
| 3 | **Best Solana app powered by Pollar** | `@pollar/react` / `@pollar/core` social login, non-custodial Solana onboarding, and live `/sandbox` `x402` signing (App `cmx0geg83002b0inu4p8qc8mw`, `01:58` video `<= 2:00`). |
| 4 | **Best Solana app using Supabase** | Production PostgreSQL + RLS backing single-use `x402_nonces` anti-replay, verifiable `call_receipts`, `coco_topups`, `tool_cache`, and `/analytics`. |
| — | **Local Hub: Build Station Caracas & Coco Wallet** | Eliminates international card blocks and `$20+/mo` per-tool SaaS plans for Venezuelan/LATAM builders via flexible single-balance execution, live BCV VES quoting, and `@cocowallet/miniapp-sdk` companion top-ups (`apps/coco-miniapp`). |

> *Note:* `firecrawl_scrape` and `elevenlabs_tts` are optional catalog example providers demonstrated in `/sandbox` and `packages/mcp-plugin`, not core dependencies of Ven&Pay's protocol—so the optional Firecrawl and ElevenLabs partner tracks were intentionally left unselected on the Dev3Pack portal.

---

## Quickstart & Setup

> **Prerequisites:** Node.js 20+ (LTS), `pnpm` (`12+`), Git (macOS, Linux & Windows non-admin compatible; always bind local dev servers strictly to `127.0.0.1`).

### 1. Local Web Gateway (`http://127.0.0.1:3000`)

```bash
# 1. Clone repository & install dependencies
git clone https://github.com/LDPG-coder/hackaton.git
cd hackaton
pnpm install && pnpm build

# 2. Configure environment variables (NEVER commit .env.local!)
cp apps/web/.env.example apps/web/.env.local
# Fill Supabase, Pollar, Firecrawl, ElevenLabs, and Solana Devnet keys in apps/web/.env.local

# 3. Run Next.js Marketplace, x402 Gateway, Sandbox, Vault & Analytics on 127.0.0.1:3000
pnpm dev:web
```

Open `http://127.0.0.1:3000` (Marketplace `/`, 1-Click Live Sandbox `/sandbox`, AgentVault `/vault`, Analytics `/analytics`).

---

### 2. AI Coding Harness Setup (`packages/mcp-plugin`)

First ensure `packages/mcp-plugin/dist/cli.js` is built (`pnpm build`), and generate/fund an on-chain `AgentVault` + scoped local delegate keypair (via `/vault` or `pnpm e2e`). Your delegate keypair stays strictly on your machine.

#### Antigravity Desktop
- **Repo bundle:** `plugins/antigravity/plugin.json`, `plugins/antigravity/mcp_config.json`, and `plugins/antigravity/skills/venpay/SKILL.md`
- **User-local install path (Windows):** `%USERPROFILE%\.gemini\config\plugins\venpay\` *(macOS/Linux: `~/.gemini/config/plugins/venpay/`)*
  1. Copy `plugins/antigravity/` contents into `%USERPROFILE%\.gemini\config\plugins\venpay\`.
  2. In `mcp_config.json`, point `args` to `<REPO_ROOT>/packages/mcp-plugin/dist/cli.js`, set `VENPAY_GATEWAY_URL` (`http://127.0.0.1:3000` or your live Vercel URL), `VENPAY_PROGRAM_ID=HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`, `VENPAY_VAULT_OWNER`, and `VENPAY_DELEGATE_KEYPAIR_PATH`.
  3. Enable **Ven&Pay MCP Wallet** in Antigravity Customizations and run `venpay_vault_status`.

#### OpenCode Desktop & CLI
- **Repo config:** `plugins/opencode/opencode.json`
- **User-local install path (Windows):** `%USERPROFILE%\.config\opencode\opencode.json` *(macOS/Linux: `~/.config/opencode/opencode.json`)*
  1. Copy `plugins/opencode/opencode.json` to `%USERPROFILE%\.config\opencode\opencode.json` (updating the command path to `<REPO_ROOT>/packages/mcp-plugin/dist/cli.js`).
  2. Export `VENPAY_GATEWAY_URL`, `VENPAY_PROGRAM_ID`, `VENPAY_VAULT_OWNER`, and `VENPAY_DELEGATE_KEYPAIR_PATH` in your shell/environment (referenced via `{env:...}`).
  3. Launch OpenCode Desktop/CLI and run **`/mcps`** to confirm `venpay-wallet` is connected.

#### Claude Code / Cursor
- **Repo config:** `plugins/claude-cursor/.mcp.json`
  1. Copy `plugins/claude-cursor/.mcp.json` into your project `.mcp.json` (Claude Code) or `~/.cursor/mcp.json` (Cursor).
  2. Set `VENPAY_HARNESS` to `"claude"` or `"cursor"`, point `args` to `packages/mcp-plugin/dist/cli.js`, fill your Devnet vault env values, and reload MCP servers.

---

### 3. Coco Wallet Mini App (`http://127.0.0.1:3001`)

Runs the companion Venezuelan **USDC (Polygon)** & **Pago Móvil (Bs)** top-up + spend-alert WebView built with `@cocowallet/miniapp-sdk`:

```bash
pnpm dev:coco
```

Open `http://127.0.0.1:3001` (recommended mobile viewport `412x880`).

Public production URL: [`https://venpay-coco.vercel.app`](https://venpay-coco.vercel.app). Production builds send top-up receipts to `https://hackaton-mu-gules.vercel.app` unless `NEXT_PUBLIC_VENPAY_API_URL` is set. Wallet signing, Pago Móvil, and push alerts still require opening the Mini App inside Coco Wallet.

---

### 4. E2E & Harness Verification

```bash
# Full live x402 flow: 402 -> settle_call on Solana Devnet -> 200 OK (Firecrawl, ElevenLabs, Solana Audit) -> 409 replay -> Supabase receipt
pnpm e2e

# Verify zero wildcard bindings, validate all 3 harness manifests, and run live stdio JSON-RPC against mcp-plugin
pnpm verify:harnesses

# Workspace typecheck, unit tests & clean build
pnpm typecheck && pnpm test && pnpm build
```

---

## Roadmap & Coming Soon

Ven&Pay's long-term goal is simple: **let developers allocate a small budget so their AI agents pay strictly per tool call**—building real prototypes beyond free-tier caps before ever deciding whether to pay for a full monthly subscription (see [docs/USER_FLOW.md](./docs/USER_FLOW.md)).

- **Phase 1 (Hackathon MVP — Live):** Solana Devnet Anchor Vault & Registry, x402 Gateway with Firecrawl + ElevenLabs + Solana Audit, Antigravity & OpenCode plugin (with embedded wallet UI), Pollar onboarding, Supabase analytics, Live Judge Sandbox, and Coco Wallet Top-Up Mini App.
- **Phase 2 & Beyond (Post-Hackathon Projection):**
  - **Per-Tool Pricing Inside Each MCP Server:** Independent on-chain `ToolRegistry` pricing per individual MCP tool so lightweight reads and heavy generation actions inside the same server are billed fairly.
  - **Open Community MCP Publishing ("Publish Your MCP"):** Self-serve onboarding for many more MCP servers across design, data, and dev tooling, gated by automated SSRF/schema sandboxing and stake-slashing audits.
  - **Mainnet USDC Settlement & Cross-Chain Auto-Bridging:** Production SPL USDC settlement with automatic Polygon/Coco -> Solana liquidity routing.
  - **Expanded SaaS Catalog:** Live metered execution for `Figma`, `Framer`, `Recraft`, `Spline`, `Linear`, and `GitHub Pro` connectors funded by Mainnet USDC settlement.
  - **Deeper, Private Wallet-Scoped Analytics (SIWS + Scoped RLS) & Polished Setup UX:** Require **Sign-In With Solana (SIWS)** (`HttpOnly` wallet-bound sessions, zero email/password) backed by wallet-scoped Supabase RLS, keep public telemetry strictly to anonymized aggregate totals (excluding `input_summary` and personal top-up metadata), add granular telemetry **per call, per chat session, and per harness**, and pair it with cleaner 1-click IDE setup and embedded wallet controls.

---

## License

MIT
