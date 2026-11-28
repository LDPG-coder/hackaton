-- Ven&Pay Supabase PostgreSQL Schema
-- Run in Supabase SQL Editor (Project -> SQL Editor -> New Query)

-- 1. Single-use x402 payment nonces (anti-replay protection)
CREATE TABLE IF NOT EXISTS public.x402_nonces (
  nonce TEXT PRIMARY KEY,
  tool_slug TEXT NOT NULL,
  amount_lamports BIGINT NOT NULL,
  payer_hint TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  tx_signature TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_x402_nonces_expires ON public.x402_nonces (expires_at);

-- 2. Verifiable MCP call receipts & savings analytics
CREATE TABLE IF NOT EXISTS public.call_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  wallet_address TEXT NOT NULL,
  harness TEXT NOT NULL DEFAULT 'sandbox', -- antigravity | opencode | cursor | claude | sandbox
  payment_mode TEXT NOT NULL DEFAULT 'direct', -- vault | direct
  tool_slug TEXT NOT NULL,
  amount_lamports BIGINT NOT NULL,
  estimated_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  retail_monthly_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tx_signature TEXT NOT NULL UNIQUE,
  nonce TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success', -- success | provider_error
  latency_ms INTEGER NOT NULL DEFAULT 0,
  cached BOOLEAN NOT NULL DEFAULT FALSE,
  input_summary TEXT,
  explorer_url TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_call_receipts_created ON public.call_receipts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_receipts_wallet ON public.call_receipts (wallet_address);
CREATE INDEX IF NOT EXISTS idx_call_receipts_tool ON public.call_receipts (tool_slug);

-- 3. Coco Wallet Mini App top-ups (Venezuelan Bs/USDC -> Ven&Pay Devnet Vault credit bridge)
CREATE TABLE IF NOT EXISTS public.coco_topups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  coco_wallet_address TEXT NOT NULL,
  solana_vault_owner TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'polygon_usdc', -- polygon_usdc | pago_movil_bs
  amount_usd NUMERIC(10, 2) NOT NULL,
  coco_tx_hash TEXT NOT NULL UNIQUE,
  devnet_credit_lamports BIGINT NOT NULL DEFAULT 0,
  devnet_credit_tx TEXT,
  status TEXT NOT NULL DEFAULT 'credited' -- pending | credited | failed
);

CREATE INDEX IF NOT EXISTS idx_coco_topups_solana_owner ON public.coco_topups (solana_vault_owner);

-- 4. Short-lived scrape cache (avoids duplicate upstream Firecrawl spend during judge demos)
CREATE TABLE IF NOT EXISTS public.tool_cache (
  cache_key TEXT PRIMARY KEY,
  tool_slug TEXT NOT NULL,
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (server uses service_role key; anon gets read-only public analytics)
ALTER TABLE public.x402_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coco_topups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read call_receipts" ON public.call_receipts;
CREATE POLICY "Public read call_receipts"
  ON public.call_receipts
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read coco_topups" ON public.coco_topups;
CREATE POLICY "Public read coco_topups"
  ON public.coco_topups
  FOR SELECT
  USING (true);
