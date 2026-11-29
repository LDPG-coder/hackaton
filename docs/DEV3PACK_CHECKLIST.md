# Ven&Pay — Dev3Pack 5-Step Submission Checklist

**Submission Portal:** `https://app.dev3pack.xyz/hackathon/member/dashboard/project`
**Hard Deadline:** Sunday, Nov 29, 2026 (~01:00–03:00 AM America/Caracas)

> **Status:** Steps 1–4 are filled and validated on `app.dev3pack.xyz` and waiting on **Step 5 (`Review & submit`)** for final user confirmation and clicking **Submit project**.

---

## Step 1 — Project Identity & Core Links
- **Project Name:** `Ven&Pay`
- **Tagline / One-liner (117/120 chars):**
  `Pay-per-call MCP wallet & tool marketplace on Solana x402 for Antigravity, OpenCode, Cursor & Claude — Coco & Pollar.`
- **GitHub Repository URL (Public):**
  `https://github.com/LDPG-coder/hackaton`
- **Live Demo / Deployed Web App URL:**
  `https://hackaton-mu-gules.vercel.app`
- **Demo Video URL (`01:58` — strictly satisfies Pollar `<= 2:00` & Solana `< 3:00`):**
  `https://youtu.be/qsp2LH6BAxs`
- **Solana Network:** `Solana Devnet`
- **Solana Program ID (`venpay` Anchor Program):**
  `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`
- **Solana Explorer Link (Program ID):**
  `https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet`
- **ProtocolConfig PDA (5% / 500 bps fee):**
  `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn`
- **Verified `settle_call` TX:**
  `https://explorer.solana.com/tx/5kbTtM3L32rAritM9GsoKCFjEBGdcDKoQZrRnWthUttJx3DetESyzUvaMYbLF41TyrRSNU8Pn5sQFHjDuYtYXQof?cluster=devnet`
- **Funded Demo AgentVault PDA:**
  `C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`

---

## Step 2 — Full Project Description (Submitted on Dev3Pack)

> **The Problem**
> Creators and developers in Venezuela and LATAM constantly test new AI tools and MCPs, only to hit the same wall: paying $20+/month for each subscription just to use a tool on a one-off project—plus international card blocks and conversion fees.
>
> **The Solution: Ven&Pay**
> Ven&Pay is a pay-per-call MCP wallet and marketplace on Solana Devnet. Instead of juggling monthly plans, you load one balance and spend it freely across as many paid MCPs as you need, in whatever proportions you choose.
>
> **How It Works**
> • **Agent Plugin:** Integrates directly into Antigravity, OpenCode, Cursor, and Claude Code so your AI agent pays per call automatically via HTTP 402 (x402), with zero SaaS API keys on your machine.
> • **Safe On-Chain Vault:** Your Solana Devnet smart contract enforces a hard per-call spending cap and uses a scoped session key that can only pay for calls—never withdraw your funds.
> • **Easy Onboarding & Tracking:** Try tools from the web with Pollar, top up comfortably from Venezuela with Coco Wallet, and audit every call receipt in real time with Supabase and Solana Explorer.

---

## Step 3 — Hackathon Tracks Selection (4 Portal Tracks + Caracas Local Hub)
Full track-by-track justification, requirement alignment, and code/live proof are documented in [`docs/HACKATHON_TRACKS.md`](./HACKATHON_TRACKS.md). Exact portal tracks selected:

- [x] **Best App Overall on Solana** *(Custom Rust/Anchor program on Devnet + public repo + live Vercel demo + `01:58` video)*
- [x] **Best Agentic App on Solana** *(Autonomous `x402` machine micropayments + on-chain `AgentVault` caps & scoped `delegate` inside AI harnesses)*
- [x] **Best Solana app powered by Pollar** *(`@pollar/react` / `@pollar/core` onboarding, App `Ven&Pay` `cmx0geg83002b0inu4p8qc8mw`, `01:58` demo video `<= 2:00`)*
- [x] **Best Solana app using Supabase** *(Live PostgreSQL schema `x402_nonces`, `call_receipts`, `coco_topups`, `tool_cache` + `/analytics` dashboard)*
- [x] **Local Hub & Companion Alignment (Caracas / Coco Wallet):** `Dev3pack Build Station (Caracas)` selected as Local Hub + `apps/coco-miniapp` using `@cocowallet/miniapp-sdk` for Bs/USDC top-up & spend alerts.
- [ ] *Intentionally Unselected:* **Best Solana app using Firecrawl** & **Best Solana app built with ElevenLabs** *(optional demo catalog examples, not core dependencies of Ven&Pay).*

---

## Step 4 — Team, Hub & Transparency Attestation
- **Submission Mode / Team:** `Submitting as individual`
- **Hub / City:** `Dev3pack Build Station (Caracas) — Caracas, Venezuela`
- **Repository Visibility:** Confirm `https://github.com/LDPG-coder/hackaton` is **Public** and `README.md` displays the Program ID, Explorer link, Live Vercel URL, Track Selection rationale, and Demo Video link at the top.
- **Transparency Statement (Built From Scratch Rule):**
  > 100% of Ven&Pay (Solana Anchor smart contract, x402 Next.js gateway, universal MCP stdio proxy & embedded Wallet UI, web marketplace/sandbox/vault/analytics UI, and Coco Wallet Mini App) was designed and built from scratch during the Dev3Pack Global Hackathon (Nov 27–29, 2026). External SDKs/APIs used are standard dependencies (`@solana/web3.js`, `@modelcontextprotocol/sdk`, `@modelcontextprotocol/ext-apps`, `@supabase/supabase-js`, `@pollar/react`, `@cocowallet/miniapp-sdk`, plus optional Firecrawl/ElevenLabs demo providers). Any v1 boundaries (e.g., Community MCP Publishing "Coming Soon" security audit gate and Coco Polygon-to-Solana Devnet credit bridge) are explicitly documented in `README.md`, `PROJECT.md`, and `docs/USER_FLOW.md`.

---

## Step 5 — Final Pre-Submit Verification & Cleanup
- [x] Live Vercel URL (`https://hackaton-mu-gules.vercel.app`) serves `HTTP 200` across `/`, `/sandbox`, `/vault`, `/analytics`, `/api/x402/tools`, and `/api/analytics` (`backend: supabase`).
- [x] `README.md`, `docs/HACKATHON_TRACKS.md`, and `docs/DEV3PACK_CHECKLIST.md` document the Vercel URL, Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`, Demo Video link `https://youtu.be/qsp2LH6BAxs`, and the 4 submitted portal tracks + Caracas local hub.
- [x] `git status` is clean, lockfile is synced, and zero secrets exist in tracked files (`.env.local`, `.venpay/`, `pitch-assets/` remain gitignored).
- [x] Demo Video (`01:58`, `< 2:00`) uploaded as Unlisted to YouTube (`https://youtu.be/qsp2LH6BAxs`) and added to Step 3 on Dev3Pack.
- [ ] **User Action:** Choose **Bridge Accelerator Program** (`Yes` / `No` / `Not sure`) and click **Submit project** on `https://app.dev3pack.xyz/hackathon/member/dashboard/project`.
- [ ] **Post-Hackathon Shared PC Cleanup (`FCMICROS-22`):** If working on a shared lab PC, run `gh auth logout` and sign out of browser sessions after submitting.
