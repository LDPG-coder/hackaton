# Ven&Pay — Dev3Pack Hackathon Demo Video Script (v2.0)

> [!IMPORTANT]
> **Hard Runtime Constraints (Strict Disqualification Limits):**
> - **Pollar Track (`<= 2:00`):** Must be strictly **under or equal to `02:00` (`120s`)**. Exceeding `2:00` disqualifies the submission.
> - **Solana Track (`< 3:00`):** Live product execution only — **zero slide decks**. Show the deployed Program ID on screen and speak clearly.
> - **Target Runtime:** **`01:50` (`110s`)** (~260 spoken words + 2.5s live ElevenLabs MP3 playback + 10s safety buffer under `02:00`).

---

## Live Production & On-Chain References

| Resource | Verified Value |
|---|---|
| **Live Web App (Vercel)** | `https://hackaton-mu-gules.vercel.app` |
| **GitHub Repository** | `https://github.com/LDPG-coder/hackaton` |
| **Solana Program ID (`venpay`, Devnet)** | `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9` |
| **`ProtocolConfig` PDA (5% / 500 bps fee)** | `GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn` |
| **Demo `AgentVault` PDA (Devnet)** | `C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn` |
| **Pollar App (`Ven&Pay`, Sandbox)** | `cmx0geg83002b0inu4p8qc8mw` (`NEXT_PUBLIC_POLLAR_ENV=sandbox`) |

---

## 8-Track Conditions & Proof Matrix

Use this checklist while recording to verify every qualifying requirement is **shown visually AND stated aloud** before `01:52`:

| # | Track | Qualifying Condition / Guardrail | Video Shot & Proof in v2.0 |
|---|---|---|---|
| 1 | **Solana — Best App Overall** | Custom Rust/Anchor program on Devnet; Program ID visible; real vault + settlement instructions | **Shots 1, 2, 4:** Explorer tab with Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`, confirmed `settle_call` TX, and `/vault` Anchor actions |
| 2 | **Solana — Best Agentic App** | Autonomous agent paying per call via `x402` with scoped delegate guardrails | **Shots 2 & 4:** Antigravity calling `venpay_vault_status` + `venpay_firecrawl_scrape` autonomously; delegate keypair constrained by `max_per_call` vs owner-only `withdraw_vault` |
| 3 | **Dev3Pack Venezuela (Local)** | Solves Venezuelan/LATAM SaaS card & subscription barriers | **Shots 1 & 5:** Explicit spoken hook ("Building from Venezuela or LATAM..."), `$1–$5` entry instead of `$90/mo` across idle subscriptions, live BCV rate + Pago Móvil path |
| 4 | **Coco Wallet (Local)** | Companion Mini App built with `@cocowallet/miniapp-sdk` for Bs/USDC top-ups + alerts | **Shot 5:** Mobile viewport (`127.0.0.1:3002` or Coco WebView) showing dark UI, `USDC Polygon` / `Pago Móvil (Bs)`, live `Tasa BCV`, `Alertas de saldo bajo`, and Devnet credit bridge honesty |
| 5 | **Pollar (Payments)** | `@pollar/react` social/Solana wallet payments; **video `<= 2:00`**, live product only | **Shot 3 (+ full runtime `<= 1:52`):** Pollar Wallet connected on `/sandbox`, signing live `x402` challenge via Pollar (`External SIWS` or `Embedded`), no slides |
| 6 | **Firecrawl (AI)** | Real pay-per-call `venpay_firecrawl_scrape` MCP tool (`0.002 SOL` vs `$19/mo`) | **Shot 2:** Live scrape of `https://solana.com` inside Antigravity returning real Markdown output and Devnet TX proof |
| 7 | **ElevenLabs (AI)** | Real pay-per-call `venpay_elevenlabs_tts` MCP tool (`0.005 SOL` vs `$22/mo`) with playable audio | **Shot 3:** Live speech synthesis on `/sandbox`, real MP3 audio played aloud for ~2.5s straight from browser output |
| 8 | **Supabase** | Persisted verifiable call receipts, `x402_nonces` anti-replay, savings analytics & top-ups | **Shot 4:** `/analytics` showing persisted `call_receipts`, single-use `x402_nonces` enforcement, dynamic savings vs retail, and `coco_topups` sync |

---

## Pre-Recording Checklist (Do Before Pressing Record)

1. **Browser Window 1 (Desktop `1920x1080` or `1280x800`, 100% zoom):**
   - **Tab 1:** `https://hackaton-mu-gules.vercel.app` (scrolled to top hero: `"Build once. Test for real. Free from subscriptions."`; verify `Included subscriptions` checkboxes start checked).
   - **Tab 2:** `https://hackaton-mu-gules.vercel.app/sandbox` with **ElevenLabs Voice TTS** selected, short bilingual prompt loaded (`<= 300` chars), and **Pollar Wallet** signed in (both External SIWS and Embedded work on `/sandbox`).
   - **Tab 3:** `https://hackaton-mu-gules.vercel.app/vault` (keep Devnet Burner or External SIWS wallet ready if showing live owner actions — note: Pollar Embedded cannot sign raw Anchor instructions on `/vault`).
   - **Tab 4:** `https://hackaton-mu-gules.vercel.app/analytics` (refresh once so recent receipts and top-ups are preloaded cleanly).
   - **Tab 5:** Solana Explorer Devnet already open on `https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet` (plus Tab 6 ready on `C1nukVby4YQs4RU5AoqahEw2DrJCRzi8Ah6dX3EbvRCn`).
2. **Antigravity Desktop (Window 2):**
   - **Ven&Pay Wallet** MCP App side pane (`ui://venpay/wallet.html`) visible and docked next to chat.
   - Pre-type (do not send yet) a short prompt: `"Check my Ven&Pay vault status, then scrape https://solana.com using venpay_firecrawl_scrape and return the Devnet Explorer link."`
   - Ensure the shared Devnet `AgentVault` has at least `0.02 SOL` balance before hitting record.
3. **Coco Mini App Mobile Preview (Window 3 — DevTools `390x844` or real phone):**
   - `apps/coco-miniapp` running locally on `http://127.0.0.1:3002` (bound strictly to loopback `127.0.0.1`).
   - Pre-verified live `Tasa BCV` pill visible, `USDC Polygon` / `Pago Móvil (Bs)` toggle responsive, and `Alertas de saldo bajo` section scrolled just below the card fold.
4. **Desktop Hygiene:** Close notifications (Do Not Disturb ON), hide bookmarks bar, and never display `.env`, `.env.local`, or `.venpay/` keypair JSON files on screen.

---

## Timed Recording Script (`01:50` Total)

### Shot 1 — `0:00–0:16` (16s): Venezuela Problem, Live Hero & Dynamic Calculator
* **Visual Action:**
  * `(0:00)` Start on **Tab 1 (`https://hackaton-mu-gules.vercel.app`)**. Show hero headline: **"Build once. Test for real. Free from subscriptions."**
  * `(0:06)` Scroll slightly to `Included subscriptions` (`SavingsCalculator`) and uncheck Firecrawl so the monthly bar updates live (`$90/mo` -> `$71/mo` vs `$0.30` / 25 calls).
  * `(0:12)` Click **Connect Agent** briefly to show the **Agent Prompt** tab + `Coming Soon` Phase 2 preview (`Figma`, `Framer`, `Recraft`).
* **Voiceover (~37 words):**
  > "Building from Venezuela or LATAM often hits a wall: international cards and ninety dollars a month in idle AI subscriptions just to test an idea. Ven&Pay fixes that on Solana Devnet with pay-per-call MCP infrastructure."

---

### Shot 2 — `0:16–0:48` (32s): Antigravity + Embedded MCP Wallet + Live Firecrawl
* **Visual Action:**
  * `(0:16)` Switch to **Antigravity Desktop** showing the docked **Ven&Pay Wallet** panel (`ui://venpay/wallet.html`) with live Devnet balance & `max_per_call`. Send the pre-staged prompt.
  * `(0:24)` Show tool execution logs (`venpay_vault_status` -> `venpay_firecrawl_scrape` returning real Markdown from `https://solana.com` + transaction signature).
  * `(0:40)` Switch to **Tab 5 (Solana Explorer)** displaying confirmed `settle_call` TX and Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`.
* **Voiceover (~72 words):**
  > "Inside Antigravity, my agent checks my on-chain AgentVault in the Ven&Pay Wallet panel, enforces max-per-call guardrails, and calls Firecrawl autonomously—zero API keys. The gateway returns HTTP 402. My scoped delegate keypair settles zero-point-zero-zero-two SOL on our custom Rust Anchor contract on Devnet, verifies the anti-replay nonce, and returns live Markdown from solana.com—verifiable right on Solana Explorer with our deployed Program ID."

---

### Shot 3 — `0:48–1:14` (26s): Web Sandbox + Pollar Wallet + Live ElevenLabs Audio
* **Visual Action:**
  * `(0:48)` Switch to **Tab 2 (`/sandbox`)**. Point cursor clearly at the connected **Pollar Wallet** badge (`@pollar/react`).
  * `(0:55)` Execute **ElevenLabs Voice TTS** (`0.005 SOL` / `~$0.01` vs `$22/mo` plan, 300-char demo cap). Show the live step cards (`HTTP 402` -> `Solana Devnet Finality` -> `Provider Response`).
  * `(1:09)` Click **Play** on the returned MP3 player and let **~2.5 seconds of real synthesized voice** play clearly on mic/system audio.
* **Voiceover (~62 words + 2.5s MP3 playback):**
  > "In the live Sandbox, developers sign in socially or connect via Pollar Wallet powered by @pollar/react and run ElevenLabs Voice TTS for zero-point-zero-zero-five SOL instead of a twenty-two-dollar plan. Notice the full HTTP 402 flow, Solana Devnet finality, and real synthesized speech playing straight from the browser:"
  * *(Pause 2.5s while the live ElevenLabs MP3 audio plays.)*

---

### Shot 4 — `1:14–1:33` (19s): On-Chain Vault Guardrails & Supabase Anti-Replay Analytics
* **Visual Action:**
  * `(1:14)` Switch to **Tab 3 (`/vault`)**. Highlight `1. Connect Vault Owner Wallet`, `max_per_call` policy input, `4. Generate Scoped Delegate Keypair`, and `Withdraw SOL from Vault` (owner-only).
  * `(1:22)` Switch to **Tab 4 (`/analytics`)**. Highlight real-time **Supabase** `call_receipts`, dynamic savings summary, `coco_topups`, and clickable Solana Explorer transaction links.
* **Voiceover (~47 words):**
  > "On the Vault page, owners set max-per-call limits, generate isolated browser delegate keys, and keep exclusive owner-only withdraw authority. Every call and single-use x402 nonce persists in Supabase—powering real-time call receipts, anti-replay guarantees, and actual vs. subscription savings on Analytics."

---

### Shot 5 — `1:33–1:50` (17s): Coco Wallet Venezuela Companion & Phase 2 Close
* **Visual Action:**
  * `(1:33)` Switch to **Window 3 (`apps/coco-miniapp`, `390x844` mobile frame)**. Toggle between `USDC Polygon` and `Pago Móvil (Bs)` showing the live **Tasa BCV** quote, `Alertas de saldo bajo` threshold, and a Devnet top-up receipt link.
  * `(1:45)` Optional brief end-card overlay (in screen capture or final browser tab) showing Live URL `hackaton-mu-gules.vercel.app` and Program ID `HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`.
* **Voiceover (~42 words):**
  > "Finally, for Venezuela, our Coco Mini App built with the Coco SDK fetches live BCV rates, bridges Pago Móvil or Polygon USDC top-ups to Devnet vault credits, and sets low-balance alerts. Build once, pay per call—Ven&Pay on Solana."

---

## Pacing & Compliance Check

| Shot | Window | Target Spoken Words | Duration | Tracks Covered |
|---|---|---:|---:|---|
| 1 | `0:00–0:16` | 37 | 16s | Dev3Pack Venezuela, Solana Overall |
| 2 | `0:16–0:48` | 72 | 32s | Solana Agentic, Firecrawl AI, Solana Overall |
| 3 | `0:48–1:14` | 62 (+2.5s audio) | 26s | Pollar Payments, ElevenLabs AI |
| 4 | `1:14–1:33` | 47 | 19s | Solana Vault/Agentic, Supabase |
| 5 | `1:33–1:50` | 42 | 17s | Coco Wallet, Dev3Pack Venezuela, Solana |
| **Total** | **`0:00–1:50`** | **260 words** | **110s (`1:50`)** | **All 8 / 8 Tracks Explicitly Verified** |

> [!TIP]
> **Speaking Pace Check:** At a natural `140–150` WPM delivery, `260` words + `2.5s` audio playback finishes cleanly around `01:50`, giving a **10-second safety margin** strictly inside Pollar's `02:00` cap and well under Solana's `03:00` limit. Keep honesty intact when answering judges: state clearly that `v1` settles on **Solana Devnet**, Coco Wallet runs as a **Devnet credit bridge** from Polygon/Pago Móvil, and third-party commercial MCPs (`Coming Soon`) expand in **Phase 2** with custom per-tool pricing.
