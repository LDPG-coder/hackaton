# Ven&Pay

Ven&Pay lets a developer pay only for the AI tools they actually use, instead of buying a monthly plan for each one. It is for people who code with assistants such as Cursor, Claude Code, Antigravity, or OpenCode, including builders in Venezuela who often cannot pay those plans with an international card. For example, a Firecrawl plan is listed at \$19 a month, while reading one public page through Ven&Pay costs about \$0.004; a \$3 top-up is about **Bs. 2.851,94** at the official BCV rate of **Bs. 950,65 per dollar** on 30 December 2026. A plausible path from here is to start with those developers and with Coco Wallet users who can top up in bolívares or USDC, then move settlement to real USDC and add more tools once the first paid calls work reliably.

Built for the **Dev3Pack Global Hackathon (Nov 27–29, 2026)** · Hub: **Build Station Caracas**

**Try it:** [web app](https://hackaton-mu-gules.vercel.app) · [Coco mini app](https://venpay-coco.vercel.app) · [existing demo video](https://youtu.be/qsp2LH6BAxs)

## How it works

1. Load a small balance, from \$1 to \$5.
2. Use a real tool: scrape a page, make a short voice clip, or check a Solana wallet.
3. Pay only for that call. Unused balance stays yours, and a spending limit keeps an assistant from draining the wallet.

In Venezuela, the Coco Wallet mini app shows the bolívar equivalent at the live BCV rate and can take Pago Móvil or USDC. Outside Coco Wallet, the same link opens a labeled demonstration of that top-up. No money moves in the demonstration.

This hackathon version settles demo payments on Solana Devnet, so the flow can be tested without real funds. Firecrawl and ElevenLabs run only when the server has those API keys. Design tools such as Figma stay listed as coming soon.

## Live deployment

**Solana program ID (`venpay`):** [`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`](https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet)

| Artifact | Value |
|---|---|
| **Network** | Solana Devnet |
| **Program ID (`venpay`)** | `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9` |
| **ProtocolConfig PDA** | `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn` (5% fee = 500 bps) |
| **Verified `settle_call` TX** | https://explorer.solana.com/tx/QCrwRdA7cHQPLBdu6cvvEEZ4p8ZSE611r8rtYUfLxmgWjALScH1QySfwqpYm8na6TaFmE9ytt7z4sNDveyyx8?cluster=devnet |
| **Funded Demo `AgentVault` PDA** | [`C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`](https://explorer.solana.com/address/C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn?cluster=devnet) |
| **Live Web App** | [`https://hackaton-mu-gules.vercel.app`](https://hackaton-mu-gules.vercel.app) |
| **Live Coco Mini App** | [`https://venpay-coco.vercel.app`](https://venpay-coco.vercel.app) |

USDC top-ups stay disabled until `NEXT_PUBLIC_COCO_TREASURY_POLYGON_ADDRESS` is a real treasury address. The mini app refuses the burn/placeholder address `0x000000000000000000000000000000000000dEaD`.

A longer walkthrough of billing boundaries is in [docs/USER_FLOW.md](./docs/USER_FLOW.md).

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

Public production URL: [`https://venpay-coco.vercel.app`](https://venpay-coco.vercel.app). Production builds send top-up receipts to `https://hackaton-mu-gules.vercel.app` unless `NEXT_PUBLIC_VENPAY_API_URL` is set. Wallet signing, Pago Móvil, and push alerts still require opening the Mini App inside Coco Wallet. Set `NEXT_PUBLIC_COCO_TREASURY_POLYGON_ADDRESS` to a real treasury before enabling USDC top-ups; the burn/placeholder address is rejected.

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
