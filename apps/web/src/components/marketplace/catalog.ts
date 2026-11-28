export type VerifiedToolSlug = "firecrawl_scrape" | "elevenlabs_tts" | "solana_audit";

export interface VerifiedToolCatalogItem {
  slug: VerifiedToolSlug;
  mcpToolName: string;
  name: string;
  provider: string;
  category: string;
  shortCategory: "Web" | "Voice" | "Solana";
  oneOffUseCase: string;
  shortDescription: string;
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
    shortCategory: "Web",
    oneOffUseCase: "One-off research & docs scraping",
    shortDescription: "Extract clean Markdown and metadata from any public URL.",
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
    shortCategory: "Voice",
    oneOffUseCase: "One-time voiceover or demo audio",
    shortDescription: "Generate natural spoken MP3 audio directly from text.",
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
    shortCategory: "Solana",
    oneOffUseCase: "Instant wallet & PDA audit",
    shortDescription: "Inspect SOL balance, SPL tokens, and recent account activity.",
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
    name: "Figma Design MCP",
    provider: "Figma",
    retailMonthlyUsd: 15,
    category: "Design",
    summary: "Extract tokens, frames, and CSS specs for one build—no paid seat.",
  },
  {
    slug: "framer_export",
    name: "Framer Site MCP",
    provider: "Framer",
    retailMonthlyUsd: 20,
    category: "Design",
    summary: "Generate or export a one-off landing page without a monthly plan.",
  },
  {
    slug: "recraft_svg",
    name: "Recraft Brand & SVG",
    provider: "Recraft",
    retailMonthlyUsd: 12,
    category: "Design",
    summary: "Create custom logos, icons, and vectors for a single launch.",
  },
  {
    slug: "spline_3d",
    name: "Spline 3D Assets",
    provider: "Spline",
    retailMonthlyUsd: 24,
    category: "Design",
    summary: "Build interactive 3D hero assets once and walk away.",
  },
  {
    slug: "linear_sync",
    name: "Linear Issue Sync",
    provider: "Linear",
    retailMonthlyUsd: 16,
    category: "Product",
    summary: "Audit sprints and sync issues on demand across repos.",
  },
  {
    slug: "github_pro",
    name: "GitHub Pro Audits",
    provider: "GitHub",
    retailMonthlyUsd: 21,
    category: "Code & CI",
    summary: "Run deep PR diagnostics and security checks only when shipping.",
  },
] as const;
