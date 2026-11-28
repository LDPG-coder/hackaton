import type {
  NonceRepository,
  ReceiptRepository,
  TopUpRepository,
} from "@venpay/shared";
import { InMemoryToolCache, type ToolCacheStore } from "../providers/types";
import { InMemoryNonceRepository, SupabaseNonceRepository } from "./nonce-repository";
import { InMemoryReceiptRepository, SupabaseReceiptRepository } from "./receipt-repository";
import { getSupabaseAdminClient } from "./supabase-client";
import { SupabaseToolCache } from "./tool-cache-repository";
import { InMemoryTopUpRepository, SupabaseTopUpRepository } from "./topup-repository";

export interface VenPayRepositories {
  readonly backend: "supabase" | "memory";
  readonly nonces: NonceRepository;
  readonly receipts: ReceiptRepository;
  readonly topUps: TopUpRepository;
  readonly cache: ToolCacheStore;
}

let cachedRepositories: VenPayRepositories | null = null;

export function getVenPayRepositories(): VenPayRepositories {
  if (cachedRepositories) return cachedRepositories;

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    cachedRepositories = {
      backend: "supabase",
      nonces: new SupabaseNonceRepository(supabase),
      receipts: new SupabaseReceiptRepository(supabase),
      topUps: new SupabaseTopUpRepository(supabase),
      cache: new SupabaseToolCache(supabase),
    };
  } else {
    cachedRepositories = {
      backend: "memory",
      nonces: new InMemoryNonceRepository(),
      receipts: new InMemoryReceiptRepository(),
      topUps: new InMemoryTopUpRepository(),
      cache: new InMemoryToolCache(200),
    };
  }

  return cachedRepositories;
}

export function createInMemoryRepositories(): VenPayRepositories {
  return {
    backend: "memory",
    nonces: new InMemoryNonceRepository(),
    receipts: new InMemoryReceiptRepository(),
    topUps: new InMemoryTopUpRepository(),
    cache: new InMemoryToolCache(200),
  };
}

export * from "./nonce-repository";
export * from "./receipt-repository";
export * from "./topup-repository";
export * from "./tool-cache-repository";
export * from "./supabase-client";
