import { z } from "zod";
import { BaseMcpToolProvider } from "./base-provider";
import { assertSafePublicUrl, validatePublicHttpUrlSync, type DnsLookupFn } from "./ssrf";
import {
  ProviderError,
  fetchWithTimeout,
  type FetchLike,
  type ToolExecutionContext,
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
  formats: z.array(z.enum(["markdown", "html", "links"])).min(1).max(3).optional(),
  onlyMainContent: z.boolean().optional(),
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
const DEFAULT_FORMATS: Array<"markdown" | "html" | "links"> = ["markdown"];

export class FirecrawlProvider extends BaseMcpToolProvider<FirecrawlInput, FirecrawlOutput> {
  readonly slug = "firecrawl_scrape" as const;
  readonly name = "Firecrawl Web Scrape";
  readonly priceLamports = 2_000_000;
  readonly retailMonthlyUsd = 19;
  readonly inputSchema = FirecrawlInputSchema;

  private readonly apiKey?: string;
  private readonly apiBaseUrl: string;
  private readonly cacheTtlSeconds: number;
  private readonly fetchImpl: FetchLike;
  private readonly dnsLookup?: DnsLookupFn;

  constructor(options: FirecrawlProviderOptions = {}) {
    super();
    this.apiKey = options.apiKey ?? process.env.FIRECRAWL_API_KEY;
    this.apiBaseUrl = (options.apiBaseUrl ?? DEFAULT_FIRECRAWL_BASE_URL).replace(/\/+$/, "");
    this.cacheTtlSeconds = options.cacheTtlSeconds ?? DEFAULT_CACHE_TTL_SECONDS;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.dnsLookup = options.dnsLookup;
  }

  protected override mapValidationError(firstIssueMessage: string): ProviderError {
    const code = firstIssueMessage.startsWith("Blocked") ? "SSRF_BLOCKED" : "VALIDATION_ERROR";
    return new ProviderError(code, firstIssueMessage, 400);
  }

  protected override summarizeInput(input: FirecrawlInput): string {
    try {
      const parsed = new URL(input.url.trim());
      return `${parsed.host}${parsed.pathname}`.slice(0, 120);
    } catch {
      return input.url.slice(0, 120);
    }
  }

  protected override async beforeExecute(input: FirecrawlInput): Promise<void> {
    await assertSafePublicUrl(input.url, this.dnsLookup);
  }

  protected override getCacheKey(input: FirecrawlInput): string {
    const normalizedUrl = new URL(input.url.trim()).toString();
    const formats = input.formats ?? DEFAULT_FORMATS;
    const onlyMain = input.onlyMainContent ?? true;
    return `firecrawl:${normalizedUrl}:${formats.join(",")}:${onlyMain}`;
  }

  protected override getCacheTtlSeconds(): number {
    return this.cacheTtlSeconds;
  }

  protected override async executeCore(
    input: FirecrawlInput,
    _context: ToolExecutionContext,
    timeoutMs: number
  ): Promise<FirecrawlOutput> {
    const apiKey = (this.apiKey ?? process.env.FIRECRAWL_API_KEY)?.trim();
    if (!apiKey) {
      throw new ProviderError(
        "CONFIG_MISSING",
        "FIRECRAWL_API_KEY is not configured on the gateway server",
        503
      );
    }

    const safeUrl = new URL(input.url.trim()).toString();
    const formats = input.formats ?? DEFAULT_FORMATS;
    const onlyMainContent = input.onlyMainContent ?? true;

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
          url: safeUrl,
          formats,
          onlyMainContent,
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

    return {
      url: safeUrl,
      title,
      description,
      markdown,
      ...(payload.data.html ? { html: payload.data.html } : {}),
      ...(Array.isArray(payload.data.links) ? { links: payload.data.links } : {}),
      summary: summarySource.slice(0, 280),
      metadata,
    };
  }
}
