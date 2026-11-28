# Ven&Pay â€” Timed Demo Video Script & Shot List (Target: 1:52 / Max 1:55)

> **Hard Runtime Constraints:**
> - **Pollar Track:** Strictly **`<= 2:00` minutes** (hard cutoff `120s`).
> - **Solana Track:** Strictly **`< 3:00` minutes**.
> - **Target Runtime:** **`1:52` (`112s`)** â€” leaves an 8-second safety buffer under Pollar's limit.
> - **Recording Style:** 1080p screen capture (OBS / Windows Snipping Tool / Loom) with crisp microphone audio, 125% browser zoom so text & signatures are legible, and **no waiting for slow loads** (pre-open tabs and pre-warm live URLs before hitting Record).

---

## Pre-Recording Ready Environment Checklist

Complete every item below **before** clicking Record:

### 1. Live Web & Companion Apps
- [ ] **Production Vercel Web App (`<VERCEL_PROD_URL>`)** is live and pre-loaded in Chrome tabs:
  - **Tab 1:** `<VERCEL_PROD_URL>/` (Verified MCP Marketplace)
  - **Tab 2:** `<VERCEL_PROD_URL>/sandbox` (1-Click Devnet Sandbox â€” pre-click **`Airdrop 0.05 SOL`** or ensure burner shows `>= 0.05 SOL`, and select **`ElevenLabs Voice TTS`** or **`Firecrawl Web Scrape`**)
  - **Tab 3:** `<VERCEL_PROD_URL>/vault` (AgentVault Dashboard)
  - **Tab 4:** `<VERCEL_PROD_URL>/analytics` (Analytics & On-Chain Receipts)
- [ ] **Solana Explorer Tab (Devnet):**
  - **Tab 5:** `https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet` (Ven&Pay Anchor Program ID)
  - **Tab 6:** `https://explorer.solana.com/address/C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn?cluster=devnet` (Funded AgentVault PDA for live harness calls)
- [ ] **Coco Wallet Mini App (`http://127.0.0.1:3001` or Vercel URL):**
  - Start locally in a background terminal (bound strictly to `127.0.0.1`, never `0.0.0.0`):
    ```powershell
    $env:PATH = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
    cd <path-to-hackaton>
    pnpm --filter coco-miniapp dev -- --hostname 127.0.0.1 --port 3001
    ```
  - **Tab 7:** `http://127.0.0.1:3001` (Coco Mini App open in mobile viewport ~`412x880` via Chrome DevTools Responsive Mode or narrow side window).

### 2. AI Coding Harness Ready (Antigravity Desktop or OpenCode Desktop)
- [ ] Confirm funded AgentVault PDA `C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn` has Devnet SOL balance and `VENPAY_GATEWAY_URL` in `%USERPROFILE%\.gemini\config\plugins\venpay\mcp_config.json` (and `%USERPROFILE%\.config\opencode\opencode.json`) points to `<VERCEL_PROD_URL>` (or `http://127.0.0.1:3000` if local gateway is running).
- [ ] **Open Antigravity Desktop** (or **OpenCode Desktop**) in a clean workspace window with `venpay-wallet` MCP enabled and verified (`venpay_vault_status` ready).
- [ ] Pre-stage prompt in clipboard for instant paste:
  > `Check my Ven&Pay AgentVault status with venpay_vault_status, then run venpay_firecrawl_scrape on https://solana.com and show the Solana Explorer receipt.`
- [ ] **Privacy Check (Shared PC):** Close unrelated browser tabs, hide bookmarks bar if needed, and verify NO `.env.local` or `.venpay/*.json` secret files are open in any editor tab.

---

## Timed Script & Shot List (`1:52` Total)

### Shot 1 (`0:00â€“0:15` | 15s) â€” Hook, Problem & Marketplace Overview
- **Screen / Window:** Chrome **Tab 1** (`<VERCEL_PROD_URL>/` â€” Hero + Verified MCP Marketplace cards + `$90/mo` savings banner). Slowly scroll down once to show Firecrawl (`$0.004/call`), ElevenLabs (`$0.010/call`), Solana Audit (`$0.002/call`), and "Coming Soon" Community Publishing cards.
- **Actions:** None (smooth scroll only).
- **Spoken Narration (~38 words):**
  > "AI coding agents need external toolsâ€”web scraping, voice synthesis, on-chain dataâ€”but today that means $90 a month in SaaS subscriptions and international credit cards. Meet **Ven&Pay**: a pay-per-call MCP wallet on Solana `x402`, built in Caracas for Dev3Pack."

---

### Shot 2 (`0:15â€“0:45` | 30s) â€” Live AI Harness Execution (Antigravity / OpenCode + Solana `settle_call`)
- **Screen / Window:** Switch to **Antigravity Desktop** (or **OpenCode Desktop**) chat window showing `venpay-wallet` MCP active.
- **Actions / Commands to Run:**
  1. Paste & send the pre-staged prompt:
     `Check my Ven&Pay AgentVault status with venpay_vault_status, then run venpay_firecrawl_scrape on https://solana.com and show the Solana Explorer receipt.`
  2. Show `venpay_vault_status` returning funded `AgentVault` PDA `C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn` (`max_per_call` guardrail enforced).
  3. Show `venpay_firecrawl_scrape` returning real scraped Markdown from `https://solana.com` plus the confirmed Devnet `settle_call` signature & Explorer link.
  4. *(Tip: If Devnet confirmation takes >4s, start speaking over the call and click the Explorer link as soon as it prints; trim dead wait in edit only if needed, keeping a single continuous proof of execution.)*
- **Spoken Narration (~72 words):**
  > "Inside Antigravity Desktop, our local `stdio` MCP proxy keeps a scoped `delegate` key on the user's machineâ€”zero SaaS API keys required. First, `venpay_vault_status` checks my on-chain `AgentVault` balance and `max_per_call` cap. When I ask the agent to scrape `solana.com` with Firecrawl, the gateway returns `HTTP 402`, the delegate settles `settle_call` on Solana Devnet with a 95/5 split, and real Firecrawl Markdown returns immediately."

---

### Shot 3 (`0:45â€“1:15` | 30s) â€” Live Web Sandbox, Pollar Onboarding & ElevenLabs Audio (`/sandbox`)
- **Screen / Window:** Switch to Chrome **Tab 2** (`<VERCEL_PROD_URL>/sandbox`), then briefly click **Tab 5** (Solana Explorer Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`).
- **Actions / Clicks:**
  1. Point out the two rail tabs: **`1-Click Devnet Sandbox`** and **`Pollar Wallet`** (briefly click **`Pollar Wallet`** tab for 2s to show Pollar integration, then switch back to **`1-Click Devnet Sandbox`**).
  2. Select **`ElevenLabs Voice TTS`** (`0.005 SOL` / `~$0.010`), keep or paste a short line:
     `Ven and Pay settles AI tool calls per request on Solana.`
  3. Click **`Pay 0.005 SOL (~$0.010) & Execute`**.
  4. Show the **Live x402 Settlement Inspector** (`Step 1 Â· HTTP 402 Challenge` -> `Step 2 & 3 Â· Solana Devnet Transaction & Explorer` -> `200 OK Verified`) and press **Play** on the generated MP3 audio player for ~3 seconds!
- **Spoken Narration (~68 words):**
  > "For judges and web users, our `/sandbox` lets anyone test live in one clickâ€”via an ephemeral Devnet burner or **Pollar** social login. Let's run **ElevenLabs Voice TTS** for half a cent instead of $22 a month. You can watch the live `HTTP 402` challenge, anti-replay nonce, and Solana Devnet confirmation in real timeâ€”and play the synthesized MP3 audio straight in the browser."

---

### Shot 4 (`1:15â€“1:35` | 20s) â€” Non-Custodial Guardrails & Supabase Analytics (`/vault` + `/analytics`)
- **Screen / Window:** Chrome **Tab 3** (`<VERCEL_PROD_URL>/vault`) for 8s, then **Tab 4** (`<VERCEL_PROD_URL>/analytics`) for 12s.
- **Actions / Clicks:**
  1. On `/vault`: highlight `max_per_call`, scoped `delegate` generator, and 1-click owner-only `withdraw_vault` + copyable Antigravity/OpenCode/Cursor config tabs.
  2. On `/analytics`: point out total spend vs. `$90/mo` SaaS savings, breakdown by tool/harness, and the Supabase `call_receipts` table with clickable Solana Explorer TX links.
- **Spoken Narration (~48 words):**
  > "On `/vault`, owners always control their `AgentVault` PDAâ€”rotate or freeze the scoped delegate anytime, or withdraw funds in one click. Every verified call logs to **Supabase** on `/analytics`, tracking real savings against $90 a month in SaaS tools with clickable Solana Explorer proofs."

---

### Shot 5 (`1:35â€“1:52` | 17s) â€” Coco Wallet Mini App & Close (`http://127.0.0.1:3001`)
- **Screen / Window:** **Tab 7** (`http://127.0.0.1:3001` â€” Coco Wallet Mini App in mobile viewport) for 12s, then briefly back to **Tab 1** (`<VERCEL_PROD_URL>/`) or end card for 5s.
- **Actions / Clicks:**
  1. Show the Coco Dark UI (`$1`, `$3`, `$5` presets + Bs equivalence) and toggle between **`USDC (Polygon)`** and **`Pago MÃ³vil (Bs)`** tabs + **`Alertas de gasto`** section.
  2. End on Marketplace hero / README summary showing Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`.
- **Spoken Narration (~42 words):**
  > "And for Venezuelan developers, our **Coco Wallet Mini App** bridges Polygon USDC and Pago MÃ³vil BolÃ­vares straight into your Solana AgentVault with low-balance push alerts. **Ven&Pay**: verified MCP tools, on-chain guardrails, zero wasted subscriptions. Thank you!"

---

## Pacing Check
| Segment | Duration | Cumulative | Track Coverage |
|---|---|---|---|
| Shot 1: Hook & Marketplace | 0:15 | 0:15 | Problem, Dev3Pack Venezuela, Curated Marketplace |
| Shot 2: Antigravity/OpenCode Live Call | 0:30 | 0:45 | Solana Best Agentic App, `x402`, Firecrawl |
| Shot 3: Live Sandbox + Pollar + ElevenLabs | 0:30 | 1:15 | Pollar (`<= 2:00`), ElevenLabs MP3, Solana Explorer |
| Shot 4: AgentVault & Supabase Analytics | 0:20 | 1:35 | Solana Anchor PDA security, Supabase receipts |
| Shot 5: Coco Wallet Mini App & Close | 0:17 | **1:52** | Coco Wallet (`USDC` / `Pago MÃ³vil Bs` / alerts) |