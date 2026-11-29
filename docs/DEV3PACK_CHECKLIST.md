# Ven&Pay — Dev3Pack 5-Step Submission Checklist

**Submission Portal:** `https://app.dev3pack.xyz/hackathon/member/dashboard/project`
**Hard Deadline:** Sunday, Nov 29, 2026 (~01:00–03:00 AM America/Caracas)

> **Important:** Fill the final Demo Video placeholder marked `[FILL AFTER RECORDING]` once the `<= 1:55` pitch video link is finalized. Final confirmation and submission click belong strictly to the user.

---

## Step 1 — Project Identity & Core Links
- **Project Name:** `Ven&Pay`
- **Tagline (Short Description):**
  `Pay-per-call MCP wallet & verified tool marketplace on Solana x402 for Antigravity, OpenCode, Cursor & Claude Code — with Coco Wallet & Pollar onboarding.`
- **GitHub Repository URL (Public):**
  `https://github.com/LDPG-coder/hackaton`
- **Live Demo / Deployed Web App URL:**
  `https://hackaton-mu-gules.vercel.app`
- **Demo Video URL (`<= 1:55` min — satisfies Pollar `<= 2:00` & Solana `< 3:00`):**
  `[FILL AFTER RECORDING: https://youtu.be/... or https://www.loom.com/share/...]`
- **Solana Network:** `Solana Devnet`
- **Solana Program ID (`venpay` Anchor Program):**
  `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`
- **Solana Explorer Link (Program ID):**
  `https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet`
- **ProtocolConfig PDA (5% / 500 bps fee):**
  `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn`
- **Verified `settle_call` TX (Example):**
  `https://explorer.solana.com/tx/QCrwRdA7cHQPLBdu6cvvEEZ4p8ZSE611r8rtYUfLxmgWjALScH1QySfwqpYm8na6TaFmE9ytt7z4sNDveyyx8?cluster=devnet`
- **Funded Demo AgentVault PDA:**
  `C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`

---

## Step 2 — Full Project Description & Architecture Summary
Copy-ready summary for the submission form:

> **The Problem:** AI coding harnesses (Antigravity, OpenCode, Cursor, Claude Code) rely on external MCP tools for web extraction, voice synthesis, and blockchain inspection—forcing developers (especially in Venezuela and LATAM) into multiple $19–$49/month SaaS subscriptions ($90/mo combined for just 3 tools) requiring international credit cards, while exposing wallets to unconstrained agent spend.
>
> **The Solution (Ven&Pay):**
> 1. **Solana Devnet Anchor Program (`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`):** Implements `ToolRegistry` PDAs (verified pricing & call counters), `ProtocolConfig` (`GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn`), and non-custodial `AgentVault` PDAs with owner-only `withdraw_vault`, hard `max_per_call` limits, and scoped `delegate` session keys that can only invoke atomic 95%/5% `settle_call`.
> 2. **Universal `stdio` MCP Wallet Proxy (`packages/mcp-plugin`) + Harnesses (`plugins/`):** Plug-and-play configs for Antigravity Desktop/CLI, OpenCode Desktop/CLI, Cursor, and Claude Code, plus an embedded Wallet MCP App UI (`ui://venpay/wallet.html`). Automatically negotiates `HTTP 402 Payment Required` (`x402`), signs `settle_call` locally with the scoped delegate, and returns real tool results with zero SaaS API keys on the client.
> 3. **Next.js x402 Gateway, Marketplace, Live Sandbox & Analytics (`apps/web`):** Wraps real **Firecrawl** (`firecrawl_scrape`), **ElevenLabs** (`elevenlabs_tts`), and **Solana RPC Audit** (`solana_audit`) providers behind strict SSRF + single-use nonce + `UNIQUE(tx_signature)` anti-replay protection in **Supabase**, plus **Pollar** (`@pollar/react`) wallet onboarding and a 1-Click Live Devnet Sandbox.
> 4. **Coco Wallet Mini App (`apps/coco-miniapp`):** Companion WebView app built with `@cocowallet/miniapp-sdk` for Venezuelan developers to top up credits via Polygon USDC or Pago Móvil (Bs) and receive low-balance push notifications.

---

## Step 3 — Hackathon Tracks Selection (8 Qualified Tracks)
Full track-by-track justification, requirement alignment, and code/live proof are documented in [`docs/HACKATHON_TRACKS.md`](./HACKATHON_TRACKS.md). Verify exact checkbox labels on `app.dev3pack.xyz` and select all 8:

- [x] **Solana — Best App Overall** *(Custom Rust/Anchor program on Devnet + public repo + live Vercel demo + `< 3:00` video)*
- [x] **Solana — Best Agentic App** *(Native `x402` machine micropayments + on-chain `AgentVault` caps & scoped `delegate` inside AI harnesses)*
- [x] **Dev3pack Venezuela (Local Track)** *(Solves SaaS card/subscription barriers for Venezuelan & LATAM devs; Build Station Caracas)*
- [x] **Coco Wallet (Venezuela Local Track)** *(`apps/coco-miniapp` using `@cocowallet/miniapp-sdk` for Bs/USDC top-up & push alerts)*
- [x] **Pollar (Payments)** *(`@pollar/react` / `@pollar/core` onboarding, App `Ven&Pay` `cmx0geg83002b0inu4p8qc8mw`, demo video `<= 2:00`)*
- [x] **Firecrawl (AI)** *(Real pay-per-call `firecrawl_scrape` MCP tool with SSRF protection & caching)*
- [x] **ElevenLabs (AI)** *(Real pay-per-call `elevenlabs_tts` MCP tool with playable MP3 output)*
- [x] **Supabase** *(Live PostgreSQL schema `x402_nonces`, `call_receipts`, `coco_topups`, `tool_cache` + `/analytics` dashboard)*

---

## Step 4 — Team, Hub & Transparency Attestation
- **Hub / City:** `Build Station Caracas, Venezuela`
- **Repository Visibility:** Confirm `https://github.com/LDPG-coder/hackaton` is **Public** and `README.md` displays the Program ID, Explorer link, Live Vercel URL, Track Selection rationale, and Demo Video status at the top.
- **Transparency Statement (Built From Scratch Rule):**
  > 100% of Ven&Pay (Solana Anchor smart contract, x402 Next.js gateway, universal MCP stdio proxy & embedded Wallet UI, web marketplace/sandbox/vault/analytics UI, and Coco Wallet Mini App) was designed and built from scratch during the Dev3Pack Global Hackathon (Nov 27–29, 2026). External SDKs/APIs used are standard dependencies (`@solana/web3.js`, `@modelcontextprotocol/sdk`, `@modelcontextprotocol/ext-apps`, `@supabase/supabase-js`, `@pollar/react`, `@cocowallet/miniapp-sdk`, Firecrawl API, ElevenLabs API). Any v1 boundaries (e.g., Community MCP Publishing "Coming Soon" security audit gate and Coco Polygon-to-Solana Devnet credit bridge) are explicitly documented in `README.md`, `PROJECT.md`, and `docs/USER_FLOW.md`.

---

## Step 5 — Final Pre-Submit Verification & Cleanup
- [x] Live Vercel URL (`https://hackaton-mu-gules.vercel.app`) serves `HTTP 200` across `/`, `/sandbox`, `/vault`, `/analytics`, `/api/x402/tools`, and `/api/analytics` (`backend: supabase`).
- [x] `README.md` and `docs/HACKATHON_TRACKS.md` document the Vercel URL, Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`, and the rationale for all 8 selected tracks.
- [x] `git status` is clean, lockfile is synced, and zero secrets exist in tracked files (`.env.local`, `.venpay/`, `pitch-assets/` remain gitignored).
- [ ] Record & upload Demo Video (`<= 1:55` / `< 2:00` with clean audio) and update the video link in `README.md` and Step 1 above.
- [ ] **User Action:** Review all 5 steps on `https://app.dev3pack.xyz/hackathon/member/dashboard/project` and click **Submit**.
- [ ] **Post-Hackathon Shared PC Cleanup (`FCMICROS-22`):** If working on a shared lab PC, run `gh auth logout` and sign out of browser sessions after submitting.
