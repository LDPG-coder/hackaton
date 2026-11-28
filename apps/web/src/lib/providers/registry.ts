import { ElevenLabsProvider, type ElevenLabsProviderOptions } from "./elevenlabs";
import { FirecrawlProvider, type FirecrawlProviderOptions } from "./firecrawl";
import { SolanaAuditProvider, type SolanaAuditProviderOptions } from "./solana-audit";
import {
  ProviderError,
  type McpToolProvider,
  type McpToolSlug,
  type ToolExecutionContext,
  type ToolExecutionResult,
} from "./types";

/**
 * Factory & registry mapping verified Ven&Pay slugs to Strategy provider instances.
 */
export class ToolProviderRegistry {
  private readonly providers = new Map<McpToolSlug, McpToolProvider<unknown, unknown>>();

  register<TInput, TOutput>(provider: McpToolProvider<TInput, TOutput>): this {
    this.providers.set(provider.slug, provider as McpToolProvider<unknown, unknown>);
    return this;
  }

  has(slug: string): slug is McpToolSlug {
    return this.providers.has(slug as McpToolSlug);
  }

  get(slug: string): McpToolProvider<unknown, unknown> {
    const provider = this.providers.get(slug as McpToolSlug);
    if (!provider) {
      throw new ProviderError(
        "UNKNOWN_TOOL",
        `Tool "${slug}" is not in the verified Ven&Pay registry`,
        404
      );
    }
    return provider;
  }

  listSlugs(): McpToolSlug[] {
    return Array.from(this.providers.keys());
  }

  async execute(
    slug: string,
    input: unknown,
    context?: ToolExecutionContext
  ): Promise<ToolExecutionResult<unknown>> {
    return this.get(slug).execute(input, context);
  }
}

export interface DefaultRegistryOptions {
  firecrawl?: FirecrawlProviderOptions;
  elevenlabs?: ElevenLabsProviderOptions;
  solanaAudit?: SolanaAuditProviderOptions;
}

export function createDefaultToolProviderRegistry(
  options: DefaultRegistryOptions = {}
): ToolProviderRegistry {
  return new ToolProviderRegistry()
    .register(new FirecrawlProvider(options.firecrawl))
    .register(new ElevenLabsProvider(options.elevenlabs))
    .register(new SolanaAuditProvider(options.solanaAudit));
}
