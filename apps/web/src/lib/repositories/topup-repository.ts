import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildSolanaExplorerTxUrl,
  type CocoPaymentMethod,
  type CocoTopUpRecord,
  type CreateTopUpInput,
  type TopUpRepository,
} from "@venpay/shared";

interface TopUpRow {
  id: string;
  created_at: string;
  coco_wallet_address: string;
  solana_vault_owner: string;
  payment_method: string;
  amount_usd: number | string;
  coco_tx_hash: string;
  devnet_credit_lamports: number | string;
  devnet_credit_tx: string | null;
  status: string;
}

function mapTopUpRow(row: TopUpRow): CocoTopUpRecord {
  return {
    id: row.id,
    createdAt: row.created_at,
    cocoWalletAddress: row.coco_wallet_address,
    solanaVaultOwner: row.solana_vault_owner,
    paymentMethod: (row.payment_method === "pago_movil_bs"
      ? "pago_movil_bs"
      : "polygon_usdc") as CocoPaymentMethod,
    amountUsd: Number(row.amount_usd),
    cocoTxHash: row.coco_tx_hash,
    devnetCreditLamports: Number(row.devnet_credit_lamports ?? 0),
    devnetCreditTx: row.devnet_credit_tx,
    status:
      row.status === "pending" || row.status === "failed" ? row.status : "credited",
    solanaExplorerUrl: row.devnet_credit_tx
      ? buildSolanaExplorerTxUrl(row.devnet_credit_tx, "devnet")
      : null,
  };
}

export class InMemoryTopUpRepository implements TopUpRepository {
  private readonly items: CocoTopUpRecord[] = [];

  async insert(input: CreateTopUpInput): Promise<CocoTopUpRecord> {
    const existing = this.items.find((r) => r.cocoTxHash === input.cocoTxHash);
    if (existing) return existing;

    const record: CocoTopUpRecord = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      cocoWalletAddress: input.cocoWalletAddress,
      solanaVaultOwner: input.solanaVaultOwner,
      paymentMethod: input.paymentMethod,
      amountUsd: input.amountUsd,
      cocoTxHash: input.cocoTxHash,
      devnetCreditLamports: input.devnetCreditLamports,
      devnetCreditTx: input.devnetCreditTx,
      status: input.status,
      solanaExplorerUrl: input.devnetCreditTx
        ? buildSolanaExplorerTxUrl(input.devnetCreditTx, "devnet")
        : null,
    };
    this.items.unshift(record);
    return record;
  }

  async findByCocoTxHash(cocoTxHash: string): Promise<CocoTopUpRecord | null> {
    return this.items.find((r) => r.cocoTxHash === cocoTxHash) ?? null;
  }

  async listRecent(limit = 50, solanaVaultOwner?: string): Promise<CocoTopUpRecord[]> {
    const filtered = solanaVaultOwner
      ? this.items.filter((r) => r.solanaVaultOwner === solanaVaultOwner)
      : this.items;
    return filtered.slice(0, limit);
  }
}

export class SupabaseTopUpRepository implements TopUpRepository {
  constructor(private readonly client: SupabaseClient) {}

  async insert(input: CreateTopUpInput): Promise<CocoTopUpRecord> {
    const { data, error } = await this.client
      .from("coco_topups")
      .insert({
        coco_wallet_address: input.cocoWalletAddress,
        solana_vault_owner: input.solanaVaultOwner,
        payment_method: input.paymentMethod,
        amount_usd: input.amountUsd,
        coco_tx_hash: input.cocoTxHash,
        devnet_credit_lamports: input.devnetCreditLamports,
        devnet_credit_tx: input.devnetCreditTx,
        status: input.status,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to persist Coco top-up: ${error?.message ?? "unknown error"}`);
    }
    return mapTopUpRow(data as TopUpRow);
  }

  async findByCocoTxHash(cocoTxHash: string): Promise<CocoTopUpRecord | null> {
    const { data, error } = await this.client
      .from("coco_topups")
      .select("*")
      .eq("coco_tx_hash", cocoTxHash)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to lookup Coco top-up: ${error.message}`);
    }
    return data ? mapTopUpRow(data as TopUpRow) : null;
  }

  async listRecent(limit = 50, solanaVaultOwner?: string): Promise<CocoTopUpRecord[]> {
    let query = this.client
      .from("coco_topups")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (solanaVaultOwner) {
      query = query.eq("solana_vault_owner", solanaVaultOwner);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to list Coco top-ups: ${error.message}`);
    }
    return ((data ?? []) as TopUpRow[]).map(mapTopUpRow);
  }
}
