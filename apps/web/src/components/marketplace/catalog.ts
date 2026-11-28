export type VerifiedToolSlug = "firecrawl_scrape" | "elevenlabs_tts" | "solana_audit";

export interface VerifiedToolCatalogItem {
  slug: VerifiedToolSlug;
  mcpToolName: string;
  name: string;
  provider: string;
  category: string;
  description: string;
  priceLamports: number;
  priceSol: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  samplePrompt: string;
  capabilities: readonly string[];
}

export interface ComingSoonToolItem {
  slug: string;
  name: string;
  provider: string;
  retailMonthlyUsd: number;
  category: string;
  summary: string;
}

export const VERIFIED_TOOLS_CATALOG: readonly VerifiedToolCatalogItem[] = [
  {
    slug: "firecrawl_scrape",
    mcpToolName: "venpay_firecrawl_scrape",
    name: "Firecrawl Web Scrape",
    provider: "Firecrawl",
    category: "Web Extraction",
    description:
      "Extracts clean Markdown, HTML, links, and metadata from any public URL with strict SSRF protection and server-side caching.",
    priceLamports: 2_000_000,
    priceSol: 0.002,
    estimatedUsd: 0.004,
    retailMonthlyUsd: 19,
    samplePrompt: "Scrape https://solana.com and extract key ecosystem links",
    capabilities: ["SSRF-safe http/https", "15s strict timeout", "Markdown + JSON metadata"],
  },
  {
    slug: "elevenlabs_tts",
    mcpToolName: "venpay_elevenlabs_tts",
    name: "ElevenLabs Voice TTS",
    provider: "ElevenLabs",
    category: "Voice AI",
    description:
      "Generates natural spoken audio (MP3) up to 300 characters per call without needing an ElevenLabs subscription or credit card.",
    priceLamports: 5_000_000,
    priceSol: 0.005,
    estimatedUsd: 0.01,
    retailMonthlyUsd: 22,
    samplePrompt: "Synthesize a bilingual release announcement in audio/mpeg",
    capabilities: ["MP3 playable output", "300-char demo cap", "No user API key needed"],
  },
  {
    slug: "solana_audit",
    mcpToolName: "venpay_solana_audit",
    name: "Solana On-Chain Audit",
    provider: "Solana RPC",
    category: "Blockchain Data",
    description:
      "Inspects any Solana Devnet or Mainnet account for SOL balance, SPL token holdings, program ownership, and recent transactions.",
    priceLamports: 1_000_000,
    priceSol: 0.001,
    estimatedUsd: 0.002,
    retailMonthlyUsd: 49,
    samplePrompt: "Audit AgentVault PDA balances and recent signatures on Devnet",
    capabilities: ["Devnet & Mainnet RPC", "SPL token breakdown", "Read-only safety"],
  },
] as const;

export const COMBINED_RETAIL_MONTHLY_USD = VERIFIED_TOOLS_CATALOG.reduce(
  (sum, item) => sum + item.retailMonthlyUsd,
  0
);

export const COMING_SOON_CATALOG: readonly ComingSoonToolItem[] = [
  {
    slug: "figma_inspect",
    name: "Figma Design Inspect",
    provider: "Figma",
    retailMonthlyUsd: 15,
    category: "Design Systems",
    summary: "Extract design tokens, spacing specs, and component trees per call.",
  },
  {
    slug: "linear_sync",
    name: "Linear Issue Sync",
    provider: "Linear",
    retailMonthlyUsd: 16,
    category: "Engineering Ops",
    summary: "Query project roadmaps, issue states, and sprint velocity on demand.",
  },
  {
    slug: "notion_knowledge",
    name: "Notion Knowledge Base",
    provider: "Notion",
    retailMonthlyUsd: 18,
    category: "Docs & Wiki",
    summary: "Search team documentation and architectural decision records via x402.",
  },
  {
    slug: "github_pro",
    name: "GitHub Pro Actions",
    provider: "GitHub",
    retailMonthlyUsd: 21,
    category: "Code & CI",
    summary: "Run repository diagnostics, PR context extraction, and workflow audits.",
  },
] as const;
