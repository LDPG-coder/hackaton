# Ven&Pay — End-to-End User Flow & Hackathon Billing Boundaries

**Ven&Pay lets developers fund one prepaid Solana `AgentVault`, execute individual MCP tool calls over `HTTP 402` (`x402`) from any AI coding harness without monthly SaaS credit-card lock-in, and reclaim unspent funds at any time.** In the Dev3Pack Hackathon `v1` release, the on-chain settlement loop and payment rails execute end-to-end on Solana Devnet, while unkeyed upstream APIs fail cleanly with `HTTP 503 CONFIG_MISSING` and third-party commercial SaaS showcase connectors remain `Coming Soon`—never silently mocked—because Devnet test tokens cannot finance recurring paid vendor subscriptions.

---

## Complete User Flow (`flowchart TD`)

```mermaid
flowchart TD
    S1["1. Triggering Problem - Need 1 to 10 calls without paying $90-$200/mo in SaaS plans"]
    S2["2. Identity and Top-Up - Pollar Wallet or Coco Mini App at live BCV VES rate"]
    S3["3. Scoped AgentVault PDA - Deposit SOL, cap max_per_call, authorize delegate"]
    S4["4. AI Harness or Sandbox - Call MCP tool via plugin or /sandbox UI"]
    S5["5. HTTP 402 Challenge and x402 - Gateway issues nonce; plugin signs 95/5 settle_call"]
    S5V["6. Gateway Anti-Replay - Verify Devnet TX, nonce, amount, and unique signature"]

    T1["Tier 1 Always Live - solana_audit, AgentVault, /sandbox, /analytics, /api/ves-rate"]
    T2{"Tier 2 Curated APIs - firecrawl_scrape / elevenlabs_tts"}
    T2OK["Real Upstream Call - Live Markdown scrape or MP3 audio (max 300 chars)"]
    T2ERR["HTTP 503 CONFIG_MISSING - Honest failure when server API key is unset"]
    T3["Tier 3 Coming Soon Showcase - figma_inspect, framer_export, recraft_svg, spline_3d, linear_sync, github_pro"]

    S6["7. Receipt and Withdraw - Log Supabase receipt + Explorer TX; owner calls withdraw_vault"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S5V
    S5V --> T1
    S5V --> T2
    T2 -->|"Gateway key set"| T2OK
    T2 -->|"Key omitted (no mocks)"| T2ERR
    S4 -.->|"Visible in Marketplace UI only (not callable in /api/mcp)"| T3
    T1 --> S6
    T2OK --> S6
```

---

## Stage-by-Stage Walkthrough

| Stage | Actor & Surface | What Happens | Security & Economic Guarantee |
| :--- | :--- | :--- | :--- |
| **1. Problem** | Developer (`$19-$49/mo` per tool) | Needs to scrape a doc site, generate a launch voiceover, run an account audit, or evaluate a design tool in a few test calls instead of buying annual/monthly subscriptions. | Eliminates multi-vendor credit card friction and "crippled free trial" evaluations. |
| **2. Identity & Top-Up** | Web UI (`/`) via `@pollar/react` or `apps/coco-miniapp` | Sign in seamlessly with Pollar Wallet on Solana, or open Coco Wallet Mini App to calculate amounts in Venezuelan Bolivars (`VES`) using `/api/ves-rate` (live BCV official rate from `ve.dolarapi.com`, fallback `open.er-api.com`) and record a Polygon USDC / Pago Movil top-up via `/api/coco/topup`. | `v1` Devnet bridge credits up to `0.1 SOL` per top-up (`10_000_000 lamports` per `$1 USD`) with idempotent `cocoTxHash` tracking in `coco_topups`. |
| **3. Scoped Vault** | `/vault` + Anchor program `venpay` (`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`) | Owner deposits funds into an `AgentVault` PDA, sets a strict `max_per_call` limit, and authorizes a disposable local `delegate` session key. | Only the `owner` can call `withdraw_vault`. The AI agent's `delegate` key can only sign bounded `settle_call` instructions. |
| **4. Tool Invocation** | Antigravity, OpenCode, Cursor, Claude Code (`packages/mcp-plugin`), or `/sandbox` | Developer prompts the coding agent or clicks a tool in `/sandbox`, triggering `POST /api/mcp` or `POST /api/x402/tools/[slug]`. | Upstream provider keys never touch the client harness or local plugin config. |
| **5. `x402` Settlement** | `packages/mcp-plugin` <-> `apps/web` gateway <-> Solana Devnet | Gateway responds `HTTP 402` with price and single-use nonce (`x402_nonces`). The local plugin signs `settle_call` (atomic `95%` provider / `5%` protocol split) and retries with the `X-PAYMENT` proof header. | Pipeline enforces single-use unexpired nonces, exact Devnet program/slug/nonce/amount verification, and `UNIQUE(tx_signature)` anti-replay protection. |
| **6. Receipt & Withdraw** | `/analytics` + Supabase (`call_receipts`) + `/vault` | Gateway stores the verified transaction receipt with Solana Explorer link and cumulative SaaS savings, then returns tool output to the agent. Unspent SOL remains withdrawable anytime by the vault owner. | Zero idle SaaS burn: you pay fractions of a cent per verified call and keep full custody of remaining vault balance. |

---

## Execution & Hackathon Billing Boundaries (3-Tier Matrix)

Ven&Pay does **not** pretend unconfigured external tools are live. Every capability in the repository falls into one of three explicit execution tiers:

| Tier | Tools & Surfaces | Hackathon `v1` Runtime Behavior | Commercial & Billing Boundary |
| :--- | :--- | :--- | :--- |
| **Tier 1 — Always Live (On-Chain & Open RPC)** | `venpay` Anchor program, `ProtocolConfig` (`GKTF6v58K9NWcMZyZM8d5bSJHYJFDcRvtm9vwZQN7oTn`), `venpay_solana_audit` (`solana_audit`, `0.001 SOL`), `/vault`, `/sandbox`, `/analytics`, `/api/x402/tools`, `/api/mcp`, `/api/coco/topup`, `/api/ves-rate` | **100% live out of the box** against Solana Devnet RPC, Supabase persistence, and public BCV USD/VES rate feeds (`HTTP 503 RATE_UNAVAILABLE` if upstream rate APIs fail). | Zero third-party SaaS subscription cost to operate; proves the entire non-custodial vault, `x402`, anti-replay, and settlement loop cryptographically. |
| **Tier 2 — Hackathon-Credited Real APIs** | `venpay_firecrawl_scrape` (`firecrawl_scrape`, `0.002 SOL`, SSRF-safe + 15s timeout), `venpay_elevenlabs_tts` (`elevenlabs_tts`, `0.005 SOL`, `300`-char demo cap) | Executes the **real upstream Firecrawl / ElevenLabs API** after verified Devnet payment whenever `FIRECRAWL_API_KEY` and `ELEVENLABS_API_KEY` exist in server environment variables. | If a deployment omits those server keys, providers explicitly reject with **`HTTP 503 CONFIG_MISSING`** rather than returning synthetic placeholders. |
| **Tier 3 — Commercial Design & Dev Showcase (`Coming Soon`)** | `figma_inspect` (`$15/mo`), `framer_export` (`$20/mo`), `recraft_svg` (`$12/mo`), `spline_3d` (`$24/mo`), `linear_sync` (`$16/mo`), `github_pro` (`$21/mo`) | Displayed in the Marketplace UI catalog (`apps/web/src/components/marketplace/catalog.ts`) to represent high-value **one-off / test-before-subscribing** workflows; **not registered in `/api/mcp` or callable in `/api/x402/tools/[slug]`**. | Intentionally non-executable in `v1` because we do not pay multi-vendor monthly SaaS seats behind a free Devnet endpoint. Moves to live metered execution in Phase 2 once Mainnet USDC revenue funds provider payouts. |

---

## Why We Built It This Way

1. **Economic Honesty (Devnet Tokens Cannot Pay Real Vendor Subscriptions):**  
   In `v1`, `settle_call` moves **Solana Devnet lamports**, which have zero real-world monetary value. Judges and builders need a safe way to execute live `HTTP 402` negotiations, `AgentVault` cap checks, and `withdraw_vault` transactions without risking Mainnet funds. However, because Devnet calls generate `$0` of real settlement revenue, the gateway cannot subsidize live commercial subscriptions or metered enterprise accounts across external paid SaaS vendors (`Figma`, `Framer`, `Recraft`, `Spline`, `Linear`, `GitHub Pro`) on arbitrary public requests. Allowing direct unbilled passthrough calls to paid SaaS tools during a Devnet hackathon would force the project maintainers to absorb recurring monthly vendor bills out of pocket with no Mainnet USDC inflow.

2. **Test-Before-Subscribing UX With Zero Silent Mocks:**  
   Developers rarely want another `$15-$49/mo` recurring charge just to test whether a specialized MCP tool helps a project or to complete a one-off design/launch deliverable. Ven&Pay solves that architectural problem cleanly: load a small balance once, pay fractions of a cent per call (`0.001-0.005 SOL`), and withdraw what you do not spend. Just as importantly, `v1` upholds strict engineering honesty (**zero fake mocks**): if `FIRECRAWL_API_KEY` or `ELEVENLABS_API_KEY` is missing on the server, the gateway returns `503 CONFIG_MISSING`; if a tool belongs to Phase 2 (`Coming Soon`), it is clearly badged in the catalog and withheld from `/api/mcp` until Phase 2 brings **Mainnet SPL USDC settlement**, automated Polygon-to-Solana liquidity routing, SSRF/schema sandboxing, and provider stake-slashing.

---

## Product Vision & Post-Hackathon Projection

Ven&Pay is built around one core goal: **give developers the freedom to pay only for what their agents actually use.** With a small pre-allocated budget (`$1–$5`), builders can move beyond limited free tiers to test a tool meaningfully—or even ship a complete starter prototype or one-off build—and only commit to a full monthly vendor subscription afterward if the workflow truly earns it.

Beyond the Dev3Pack Hackathon `v1` slice, the production roadmap scales along four axes:

- **Granular Per-Tool Pricing Inside Each MCP Server:** An MCP server often bundles operations of very different cost and value. Every individual tool (`ToolRegistry` PDA) carries its own independent price so lightweight reads/audits cost fractions of a cent while heavier AI synthesis, rendering, or export calls are metered separately.
- **Expanded Multi-MCP Ecosystem:** Adding verified third-party and community MCP servers across design, engineering, data, and AI media once Mainnet SPL USDC settlement, automated SSRF/schema sandboxing, and provider stake-slashing ship.
- **Deeper Analytics (Per Call, Per Chat & Per Harness):** Extending `/analytics` and embedded wallet telemetry beyond aggregate totals to break down exact cost, tool mix, latency, and ROI **per individual call, per chat/conversation session, per IDE harness, and across custom time windows**.
- **More Optimal & Aesthetic Setup UX:** Further streamlining onboarding with 1-click MCP configuration, smoother vault funding flows, and cleaner embedded wallet interfaces across both web dashboards and AI coding IDEs.

---

## 2-Minute Reviewer Checklist

- [ ] **Inspect On-Chain Core:** Open Program ID [`HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9`](https://explorer.solana.com/address/HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9?cluster=devnet) and verified `settle_call` TX [`QCrwRd...yyx8`](https://explorer.solana.com/tx/QCrwRdA7cHQPLBdu6cvvEEZ4p8ZSE611r8rtYUfLxmgWjALScH1QySfwqpYm8na6TaFmE9ytt7z4sNDveyyx8?cluster=devnet) on Solana Explorer.
- [ ] **Verify Live Tier 1 Execution:** Visit `/sandbox` and execute `solana_audit` (`0.001 SOL` Devnet), then confirm the new row in `/analytics`.
- [ ] **Verify Tier 2 & Tier 3 Honesty:** Confirm `firecrawl_scrape` / `elevenlabs_tts` run real upstream responses only when gateway keys are configured (returning `503 CONFIG_MISSING` otherwise), and confirm `figma_inspect`..`github_pro` show as `Coming Soon` without simulated outputs.
- [ ] **Check Companion Onboarding:** Open Coco Mini App (`apps/coco-miniapp`) to verify live `/api/ves-rate` conversion (`Polygon USDC` / `Pago Movil Bs`) and Devnet credit bridging to `/vault`.

**Related Docs:** [README.md](../README.md) · [PROJECT.md](../PROJECT.md) · [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) · [DEV3PACK_CHECKLIST.md](./DEV3PACK_CHECKLIST.md)
