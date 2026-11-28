import { z } from "zod";
import { assertSafePublicUrl, validatePublicHttpUrlSync, type DnsLookupFn } from "./ssrf";
import {
  DEFAULT_PROVIDER_TIMEOUT_MS,
  ProviderError,
  fetchWithTimeout,
  resolveTimeoutMs,
  type FetchLike,
  type McpToolProvider,
  type ToolExecutionContext,
  type ToolExecutionResult,
} from "./types";

export const FirecrawlInputSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "URL is required")
    .superRefine((val, ctx) => {
      try {
        validatePublicHttpUrlSync(val);
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: err instanceof Error ? err.message : "Invalid or blocked URL",
        });
      }
    }),
  formats: z.array(z.enum(["markdown", "html", "links"])).min(1).max(3).default(["markdown"]),
  onlyMainContent: z.boolean().default(true),
});

export type FirecrawlInput = z.infer<typeof FirecrawlInputSchema>;

export interface FirecrawlOutput {
  url: string;
  title: string | null;
  description: string | null;
  markdown: string;
  html?: string;
  links?: string[];
  summary: string;
  metadata: Record<string, unknown>;
}

export interface FirecrawlProviderOptions {
  apiKey?: string;
  apiBaseUrl?: string;
  cacheTtlSeconds?: number;
  fetchImpl?: FetchLike;
  dnsLookup?: DnsLookupFn;
}

const DEFAULT_FIRECRAWL_BASE_URL = "https://api.firecrawl.dev/v1";
const DEFAULT_CACHE_TTL_SECONDS = 300;

export class FirecrawlProvider implements McpToolProvider<FirecrawlInput, FirecrawlOutput> {
  readonly slug = "firecrawl_scrape" as const;
  readonly name = "Firecrawl Web Scrape";
  readonly inputSchema = FirecrawlInputSchema;

  private readonly apiKey?: string;
  private readonly apiBaseUrl: string;
  private readonly cacheTtlSeconds: number;
  private readonly fetchImpl: FetchLike;
  private readonly dnsLookup?: DnsLookupFn;

  constructor(options: FirecrawlProviderOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.FIRECRAWL_API_KEY;
    this.apiBaseUrl = (options.apiBaseUrl ?? DEFAULT_FIRECRAWL_BASE_URL).replace(/\/+$/, "");
    this.cacheTtlSeconds = options.cacheTtlSeconds ?? DEFAULT_CACHE_TTL_SECONDS;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.dnsLookup = options.dnsLookup;
  }

  async execute(
    rawInput: unknown,
    context: ToolExecutionContext = {}
  ): Promise<ToolExecutionResult<FirecrawlOutput>> {
    const startMs = Date.now();
    const parsed = this.inputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid Firecrawl input";
      const code = firstIssue.startsWith("Blocked") ? "SSRF_BLOCKED" : "VALIDATION_ERROR";
      throw new ProviderError(code, firstIssue, 400);
    }

    const input = parsed.data;
    const safeUrl = await assertSafePublicUrl(input.url, this.dnsLookup);
    const cacheKey = `firecrawl:${safeUrl.toString()}:${input.formats.join(",")}:${input.onlyMainContent}`;

    if (context.cache) {
      const cached = await context.cache.get<FirecrawlOutput>(cacheKey);
      if (cached) {
        return {
          slug: this.slug,
          output: cached,
          cached: true,
          latencyMs: Date.now() - startMs,
        };
      }
    }

    const apiKey = (this.apiKey ?? process.env.FIRECRAWL_API_KEY)?.trim();
    if (!apiKey) {
      throw new ProviderError(
        "CONFIG_MISSING",
        "FIRECRAWL_API_KEY is not configured on the gateway server",
        503
      );
    }

    const timeoutMs = resolveTimeoutMs(context.timeoutMs, DEFAULT_PROVIDER_TIMEOUT_MS);
    const response = await fetchWithTimeout(
      this.fetchImpl,
      `${this.apiBaseUrl}/scrape`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          url: safeUrl.toString(),
          formats: input.formats,
          onlyMainContent: input.onlyMainContent,
        }),
      },
      timeoutMs,
      "Firecrawl"
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ProviderError(
        "UPSTREAM_ERROR",
        `Firecrawl returned HTTP ${response.status}: ${detail.slice(0, 240)}`,
        502
      );
    }

    const payload = (await response.json()) as {
      success?: boolean;
      error?: string;
      data?: {
        markdown?: string;
        html?: string;
        links?: string[];
        metadata?: Record<string, unknown>;
      };
    };

    if (payload.success === false || !payload.data) {
      throw new ProviderError(
        "UPSTREAM_ERROR",
        payload.error || "Firecrawl returned an empty scrape payload",
        502
      );
    }

    const metadata = payload.data.metadata ?? {};
    const markdown = payload.data.markdown ?? "";
    const title = typeof metadata.title === "string" ? metadata.title : null;
    const description = typeof metadata.description === "string" ? metadata.description : null;
    const summarySource = description || markdown.replace(/\s+/g, " ").trim();
    const summary = summarySource.slice(0, 280);

    const output: FirecrawlOutput = {
      url: safeUrl.toString(),
      title,
      description,
      markdown,
      ...(payload.data.html ? { html: payload.data.html } : {}),
      ...(Array.isArray(payload.data.links) ? { links: payload.data.links } : {}),
      summary,
      metadata,
    };

    if (context.cache && this.cacheTtlSeconds > 0) {
      await context.cache.set(cacheKey, output, this.cacheTtlSeconds);
    }

    return {
      slug: this.slug,
      output,
      cached: false,
      latencyMs: Date.now() - startMs,
    };
  }
}
