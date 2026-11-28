import type { z } from "zod";
import {
  DEFAULT_PROVIDER_TIMEOUT_MS,
  ProviderError,
  resolveTimeoutMs,
  type McpToolProvider,
  type McpToolSlug,
  type ToolExecutionContext,
  type ToolExecutionResult,
} from "./types";

/**
 * Template Method base class standardizing the invariant execution lifecycle
 * across all curated MCP providers:
 *   1. Zod input validation & structured ProviderError mapping
 *   2. Safe audit summary extraction (`inputSummary`)
 *   3. Optional pre-execution security hook (`beforeExecute`, e.g. DNS SSRF guard)
 *   4. Optional cache read (`tool_cache` / `InMemoryToolCache`)
 *   5. Timeout-bounded concrete upstream call (`executeCore`)
 *   6. Optional cache write & telemetry return
 */
export abstract class BaseMcpToolProvider<TInput, TOutput>
  implements McpToolProvider<TInput, TOutput>
{
  abstract readonly slug: McpToolSlug;
  abstract readonly name: string;
  abstract readonly priceLamports: number;
  abstract readonly retailMonthlyUsd: number;
  abstract readonly inputSchema: z.ZodType<TInput>;

  protected mapValidationError(firstIssueMessage: string): ProviderError {
    return new ProviderError("VALIDATION_ERROR", firstIssueMessage, 400);
  }

  protected async beforeExecute(_input: TInput): Promise<void> {
    // Optional pre-flight hook for subclasses (e.g., async DNS SSRF verification)
  }

  protected getCacheKey(_input: TInput): string | null {
    return null;
  }

  protected getCacheTtlSeconds(): number {
    return 0;
  }

  protected abstract summarizeInput(input: TInput): string;

  protected abstract executeCore(
    input: TInput,
    context: ToolExecutionContext,
    timeoutMs: number
  ): Promise<TOutput>;

  async execute(
    rawInput: unknown,
    context: ToolExecutionContext = {}
  ): Promise<ToolExecutionResult<TOutput>> {
    const startMs = Date.now();
    const parsed = this.inputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? `Invalid input for ${this.slug}`;
      throw this.mapValidationError(firstIssue);
    }

    const input = parsed.data;
    const inputSummary = this.summarizeInput(input);

    await this.beforeExecute(input);

    const cacheKey = this.getCacheKey(input);
    const cacheTtl = this.getCacheTtlSeconds();

    if (cacheKey && context.cache && cacheTtl > 0) {
      const cached = await context.cache.get<TOutput>(cacheKey);
      if (cached !== null) {
        return {
          slug: this.slug,
          output: cached,
          cached: true,
          latencyMs: Date.now() - startMs,
          inputSummary,
        };
      }
    }

    const timeoutMs = resolveTimeoutMs(context.timeoutMs, DEFAULT_PROVIDER_TIMEOUT_MS);
    const output = await this.executeCore(input, context, timeoutMs);

    if (cacheKey && context.cache && cacheTtl > 0) {
      await context.cache.set(cacheKey, output, cacheTtl);
    }

    return {
      slug: this.slug,
      output,
      cached: false,
      latencyMs: Date.now() - startMs,
      inputSummary,
    };
  }
}
