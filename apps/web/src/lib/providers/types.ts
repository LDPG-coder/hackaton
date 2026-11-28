import type { z } from "zod";

/**
 * Curated v1 MCP tool slugs registered in `ToolRegistry` on Solana Devnet.
 * Keep aligned with `packages/shared` once #1 lands on `main`.
 */
export type McpToolSlug = "firecrawl_scrape" | "elevenlabs_tts" | "solana_audit";

export type ProviderErrorCode =
  | "VALIDATION_ERROR"
  | "SSRF_BLOCKED"
  | "CONFIG_MISSING"
  | "UPSTREAM_ERROR"
  | "TIMEOUT"
  | "UNKNOWN_TOOL";

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly statusCode: number;

  constructor(
    code: ProviderErrorCode,
    message: string,
    statusCode = 400,
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = "ProviderError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ToolCacheEntry<T = unknown> {
  value: T;
  expiresAt: number;
}

/**
 * Abstract cache interface backed by Supabase `tool_cache` in production
 * or `InMemoryToolCache` in tests and local fallbacks.
 */
export interface ToolCacheStore {
  get<T = unknown>(key: string): Promise<T | null>;
  set<T = unknown>(key: string, value: T, ttlSeconds: number): Promise<void>;
}

export class InMemoryToolCache implements ToolCacheStore {
  private readonly store = new Map<string, ToolCacheEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async set<T = unknown>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }
}

export interface ToolExecutionContext {
  requestId?: string;
  harness?: string;
  vaultOwner?: string;
  cache?: ToolCacheStore;
  timeoutMs?: number;
}

export interface ToolExecutionResult<TOutput = unknown> {
  slug: McpToolSlug;
  output: TOutput;
  cached: boolean;
  latencyMs: number;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * Strategy interface implemented by all curated Ven&Pay MCP providers.
 */
export interface McpToolProvider<TInput = unknown, TOutput = unknown> {
  readonly slug: McpToolSlug;
  readonly name: string;
  readonly inputSchema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
  execute(input: unknown, context?: ToolExecutionContext): Promise<ToolExecutionResult<TOutput>>;
}

export const DEFAULT_PROVIDER_TIMEOUT_MS = 15_000;

export function resolveTimeoutMs(requested?: number, maxMs = DEFAULT_PROVIDER_TIMEOUT_MS): number {
  if (typeof requested !== "number" || !Number.isFinite(requested) || requested <= 0) {
    return maxMs;
  }
  return Math.min(requested, maxMs);
}

export async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  providerLabel: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ProviderError(
        "TIMEOUT",
        `${providerLabel} request timed out after ${timeoutMs}ms`,
        504,
        { cause: err }
      );
    }
    throw new ProviderError(
      "UPSTREAM_ERROR",
      `${providerLabel} network request failed: ${err instanceof Error ? err.message : String(err)}`,
      502,
      { cause: err }
    );
  } finally {
    clearTimeout(timer);
  }
}
