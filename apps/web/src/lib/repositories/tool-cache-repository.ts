import type { SupabaseClient } from "@supabase/supabase-js";
import type { ToolCacheStore } from "../providers/types";

interface CacheRow {
  cache_key: string;
  tool_slug: string;
  payload: unknown;
  expires_at: string;
}

export class SupabaseToolCache implements ToolCacheStore {
  constructor(private readonly client: SupabaseClient) {}

  async get<T = unknown>(key: string): Promise<T | null> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.client
      .from("tool_cache")
      .select("cache_key, tool_slug, payload, expires_at")
      .eq("cache_key", key)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (error || !data) return null;
    return (data as CacheRow).payload as T;
  }

  async set<T = unknown>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
    const toolSlug = key.split(":")[0] || "unknown";

    await this.client
      .from("tool_cache")
      .upsert(
        {
          cache_key: key,
          tool_slug: toolSlug,
          payload: value as Record<string, unknown>,
          expires_at: expiresAt,
        },
        { onConflict: "cache_key" }
      );
  }
}
