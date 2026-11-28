import type { SupabaseClient } from "@supabase/supabase-js";
import type { CuratedToolSlug, NonceRecord, NonceRepository } from "@venpay/shared";

interface NonceRow {
  nonce: string;
  tool_slug: string;
  amount_lamports: number | string;
  payer_hint: string | null;
  expires_at: string;
  used_at: string | null;
  tx_signature: string | null;
  created_at: string;
}

function mapNonceRow(row: NonceRow): NonceRecord {
  return {
    nonce: row.nonce,
    toolSlug: row.tool_slug as CuratedToolSlug,
    amountLamports: Number(row.amount_lamports),
    payerHint: row.payer_hint,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    txSignature: row.tx_signature,
    createdAt: row.created_at,
  };
}

export class InMemoryNonceRepository implements NonceRepository {
  private readonly byNonce = new Map<string, NonceRecord>();
  private readonly bySignature = new Map<string, string>();

  async create(
    record: Omit<NonceRecord, "usedAt" | "txSignature" | "createdAt">
  ): Promise<NonceRecord> {
    const full: NonceRecord = {
      ...record,
      usedAt: null,
      txSignature: null,
      createdAt: new Date().toISOString(),
    };
    this.byNonce.set(full.nonce, full);
    return full;
  }

  async findByNonce(nonce: string): Promise<NonceRecord | null> {
    return this.byNonce.get(nonce) ?? null;
  }

  async findByTxSignature(txSignature: string): Promise<NonceRecord | null> {
    const nonce = this.bySignature.get(txSignature);
    if (!nonce) return null;
    return this.byNonce.get(nonce) ?? null;
  }

  async consume(
    nonce: string,
    txSignature: string,
    nowIso: string = new Date().toISOString()
  ): Promise<boolean> {
    const existing = this.byNonce.get(nonce);
    if (!existing) return false;
    if (existing.usedAt !== null) return false;
    if (this.bySignature.has(txSignature)) return false;
    if (Date.parse(existing.expiresAt) <= Date.parse(nowIso)) return false;

    const updated: NonceRecord = {
      ...existing,
      usedAt: nowIso,
      txSignature,
    };
    this.byNonce.set(nonce, updated);
    this.bySignature.set(txSignature, nonce);
    return true;
  }
}

export class SupabaseNonceRepository implements NonceRepository {
  constructor(private readonly client: SupabaseClient) {}

  async create(
    record: Omit<NonceRecord, "usedAt" | "txSignature" | "createdAt">
  ): Promise<NonceRecord> {
    const { data, error } = await this.client
      .from("x402_nonces")
      .insert({
        nonce: record.nonce,
        tool_slug: record.toolSlug,
        amount_lamports: record.amountLamports,
        payer_hint: record.payerHint ?? null,
        expires_at: record.expiresAt,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to create x402 nonce: ${error?.message ?? "unknown error"}`);
    }
    return mapNonceRow(data as NonceRow);
  }

  async findByNonce(nonce: string): Promise<NonceRecord | null> {
    const { data, error } = await this.client
      .from("x402_nonces")
      .select("*")
      .eq("nonce", nonce)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to lookup x402 nonce: ${error.message}`);
    }
    return data ? mapNonceRow(data as NonceRow) : null;
  }

  async findByTxSignature(txSignature: string): Promise<NonceRecord | null> {
    const { data, error } = await this.client
      .from("x402_nonces")
      .select("*")
      .eq("tx_signature", txSignature)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to lookup x402 tx signature: ${error.message}`);
    }
    return data ? mapNonceRow(data as NonceRow) : null;
  }

  async consume(
    nonce: string,
    txSignature: string,
    nowIso: string = new Date().toISOString()
  ): Promise<boolean> {
    // Atomic conditional update: succeeds only if nonce is unused, unexpired,
    // and tx_signature satisfies the UNIQUE(tx_signature) constraint in Postgres.
    const { data, error } = await this.client
      .from("x402_nonces")
      .update({
        used_at: nowIso,
        tx_signature: txSignature,
      })
      .eq("nonce", nonce)
      .is("used_at", null)
      .gt("expires_at", nowIso)
      .select("nonce");

    if (error) {
      // Unique constraint violation on tx_signature (23505) -> replay attempt
      if (error.code === "23505") {
        return false;
      }
      throw new Error(`Failed to consume x402 nonce: ${error.message}`);
    }
    return Array.isArray(data) && data.length === 1;
  }
}
