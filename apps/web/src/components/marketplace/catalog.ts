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
    oneOffUseCase: "Research a public page once",
    shortDescription: "Turn a public web page into clean, readable text.",
    description:
      "Reads a public web page and returns the main text, links, and basic details. Private or local addresses are blocked.",
    priceLamports: 2_000_000,
    priceSol: 0.002,
    estimatedUsd: 0.004,
    retailMonthlyUsd: 19,
    samplePrompt: "Scrape https://solana.com and extract key ecosystem links",
    capabilities: ["Public pages only", "Readable text output", "No personal API key"],
  },
  {
    slug: "elevenlabs_tts",
    mcpToolName: "venpay_elevenlabs_tts",
    name: "ElevenLabs Voice",
    provider: "ElevenLabs",
    category: "Voice AI",
    shortCategory: "Voice",
    oneOffUseCase: "A short voice clip or demo narration",
    shortDescription: "Turn a short text into natural spoken audio.",
    description:
      "Creates a playable MP3 from up to 300 characters of text. You do not need an ElevenLabs account.",
    priceLamports: 5_000_000,
    priceSol: 0.005,
    estimatedUsd: 0.01,
    retailMonthlyUsd: 22,
    samplePrompt: "Synthesize a bilingual release announcement in audio/mpeg",
    capabilities: ["Playable MP3", "Up to 300 characters", "No personal API key"],
  },
  {
    slug: "solana_audit",
    mcpToolName: "venpay_solana_audit",
    name: "Solana Wallet Check",
    provider: "Solana RPC",
    category: "Blockchain Data",
    shortCategory: "Solana",
    oneOffUseCase: "Check a wallet before you send funds",
    shortDescription: "See SOL balance, tokens, and recent activity for a Solana account.",
    description:
      "Looks up a Solana account and shows its SOL balance, tokens, and recent transactions. This check is read-only.",
    priceLamports: 1_000_000,
    priceSol: 0.001,
    estimatedUsd: 0.002,
    retailMonthlyUsd: 49,
    samplePrompt: "Check this Solana wallet balance and recent activity",
    capabilities: ["Read-only", "Balance and tokens", "Recent activity"],
  },
] as const;

export const COMBINED_RETAIL_MONTHLY_USD = VERIFIED_TOOLS_CATALOG.reduce(
  (sum, item) => sum + item.retailMonthlyUsd,
  0
);

export const COMING_SOON_CATALOG: readonly ComingSoonToolItem[] = [
  {
    slug: "figma_inspect",
    name: "Figma Design",
    provider: "Figma",
    retailMonthlyUsd: 15,
    category: "Design",
    summary: "Extract tokens, frames, and CSS specs for one build—no paid seat.",
  },
  {
    slug: "framer_export",
    name: "Framer Site",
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
