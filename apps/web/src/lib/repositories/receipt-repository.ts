import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CallReceipt,
  CreateReceiptInput,
  CuratedToolSlug,
  HarnessName,
  ReceiptRepository,
} from "@venpay/shared";

interface ReceiptRow {
  id: string;
  created_at: string;
  wallet_address: string;
  harness: string;
  payment_mode: string;
  tool_slug: string;
  amount_lamports: number | string;
  estimated_usd: number | string;
  retail_monthly_usd: number | string;
  tx_signature: string;
  nonce: string;
  status: string;
  latency_ms: number | string;
  cached: boolean;
  input_summary: string | null;
  explorer_url: string;
}

function mapReceiptRow(row: ReceiptRow): CallReceipt {
  return {
    id: row.id,
    createdAt: row.created_at,
    walletAddress: row.wallet_address,
    harness: row.harness as HarnessName,
    paymentMode: row.payment_mode,
    toolSlug: row.tool_slug as CuratedToolSlug,
    amountLamports: Number(row.amount_lamports),
    estimatedUsd: Number(row.estimated_usd),
    retailMonthlyUsd: Number(row.retail_monthly_usd),
    txSignature: row.tx_signature,
    nonce: row.nonce,
    status: row.status === "provider_error" ? "provider_error" : "success",
    latencyMs: Number(row.latency_ms),
    cached: Boolean(row.cached),
    inputSummary: row.input_summary,
    explorerUrl: row.explorer_url,
  };
}

export class InMemoryReceiptRepository implements ReceiptRepository {
  private readonly items: CallReceipt[] = [];

  async insert(input: CreateReceiptInput): Promise<CallReceipt> {
    const existing = this.items.find((r) => r.txSignature === input.txSignature);
    if (existing) {
      throw new Error(`Duplicate receipt txSignature: ${input.txSignature}`);
    }
    const receipt: CallReceipt = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      walletAddress: input.walletAddress,
      harness: input.harness,
      paymentMode: input.paymentMode,
      toolSlug: input.toolSlug,
      amountLamports: input.amountLamports,
      estimatedUsd: input.estimatedUsd,
      retailMonthlyUsd: input.retailMonthlyUsd,
      txSignature: input.txSignature,
      nonce: input.nonce,
      status: input.status,
      latencyMs: input.latencyMs,
      cached: input.cached,
      inputSummary: input.inputSummary ?? null,
      explorerUrl: input.explorerUrl,
    };
    this.items.unshift(receipt);
    return receipt;
  }

  async listRecent(limit = 50, walletAddress?: string): Promise<CallReceipt[]> {
    const filtered = walletAddress
      ? this.items.filter((r) => r.walletAddress === walletAddress)
      : this.items;
    return filtered.slice(0, limit);
  }

  async findBySignature(txSignature: string): Promise<CallReceipt | null> {
    return this.items.find((r) => r.txSignature === txSignature) ?? null;
  }
}

export class SupabaseReceiptRepository implements ReceiptRepository {
  constructor(private readonly client: SupabaseClient) {}

  async insert(input: CreateReceiptInput): Promise<CallReceipt> {
    const { data, error } = await this.client
      .from("call_receipts")
      .insert({
        wallet_address: input.walletAddress,
        harness: input.harness,
        payment_mode: input.paymentMode,
        tool_slug: input.toolSlug,
        amount_lamports: input.amountLamports,
        estimated_usd: input.estimatedUsd,
        retail_monthly_usd: input.retailMonthlyUsd,
        tx_signature: input.txSignature,
        nonce: input.nonce,
        status: input.status,
        latency_ms: input.latencyMs,
        cached: input.cached,
        input_summary: input.inputSummary ?? null,
        explorer_url: input.explorerUrl,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to persist call receipt: ${error?.message ?? "unknown error"}`);
    }
    return mapReceiptRow(data as ReceiptRow);
  }

  async listRecent(limit = 50, walletAddress?: string): Promise<CallReceipt[]> {
    let query = this.client
      .from("call_receipts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (walletAddress) {
      query = query.eq("wallet_address", walletAddress);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to fetch call receipts: ${error.message}`);
    }
    return ((data ?? []) as ReceiptRow[]).map(mapReceiptRow);
  }

  async findBySignature(txSignature: string): Promise<CallReceipt | null> {
    const { data, error } = await this.client
      .from("call_receipts")
      .select("*")
      .eq("tx_signature", txSignature)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to find call receipt: ${error.message}`);
    }
    return data ? mapReceiptRow(data as ReceiptRow) : null;
  }
}
