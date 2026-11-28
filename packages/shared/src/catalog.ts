import type { ComingSoonTool, CuratedToolSlug, ToolSpec } from "./schemas.js";

export const LAMPORTS_PER_SOL = 1_000_000_000;

export const CURATED_TOOLS: readonly ToolSpec[] = [
  {
    slug: "firecrawl_scrape",
    mcpToolName: "venpay_firecrawl_scrape",
    name: "Firecrawl Web Scrape",
    provider: "Firecrawl",
    category: "Web Extraction",
    description:
      "Extracts clean Markdown, HTML, links, and metadata from any public URL with SSRF protection and server-side caching — no Firecrawl subscription required.",
    priceLamports: 2_000_000,
    priceSol: 0.002,
    estimatedUsd: 0.004,
    retailMonthlyUsd: 19,
    verified: true,
    active: true,
    samplePrompt: "Scrape https://solana.com and extract key ecosystem links",
    capabilities: [
      "SSRF-safe http/https",
      "15s strict timeout",
      "Markdown + JSON metadata",
    ],
  },
  {
    slug: "elevenlabs_tts",
    mcpToolName: "venpay_elevenlabs_tts",
    name: "ElevenLabs Voice TTS",
    provider: "ElevenLabs",
    category: "Voice AI",
    description:
      "Generates natural spoken audio (MP3 base64) up to 300 characters per call without needing an ElevenLabs subscription or international card.",
    priceLamports: 5_000_000,
    priceSol: 0.005,
    estimatedUsd: 0.01,
    retailMonthlyUsd: 22,
    verified: true,
    active: true,
    samplePrompt: "Synthesize a bilingual Ven&Pay demo announcement in MP3 audio",
    capabilities: [
      "MP3 playable output",
      "300-char demo cap",
      "Zero user API keys",
    ],
  },
  {
    slug: "solana_audit",
    mcpToolName: "venpay_solana_audit",
    name: "Solana On-Chain Audit",
    provider: "Solana RPC",
    category: "Blockchain Data",
    description:
      "Inspects any Solana Devnet or Mainnet account for SOL balance, SPL token accounts, program ownership, and recent signatures.",
    priceLamports: 1_000_000,
    priceSol: 0.001,
    estimatedUsd: 0.002,
    retailMonthlyUsd: 49,
    verified: true,
    active: true,
    samplePrompt: "Audit AgentVault PDA balances and recent signatures on Devnet",
    capabilities: [
      "Devnet & Mainnet RPC",
      "SPL token breakdown",
      "Read-only safety",
    ],
  },
] as const;

export const COMBINED_RETAIL_MONTHLY_USD: number = CURATED_TOOLS.reduce(
  (sum, tool) => sum + tool.retailMonthlyUsd,
  0
);

export const COMING_SOON_TOOLS: readonly ComingSoonTool[] = [
  {
    slug: "figma_inspect",
    name: "Figma Design Inspect",
    provider: "Figma",
    category: "Design Systems",
    retailMonthlyUsd: 15,
    status: "coming_soon",
    reason:
      "Community MCP publishing awaits automated SSRF sandboxing and provider stake-slashing audits in Phase 2.",
  },
  {
    slug: "linear_sync",
    name: "Linear Issue Sync",
    provider: "Linear",
    category: "Project Ops",
    retailMonthlyUsd: 16,
    status: "coming_soon",
    reason:
      "Third-party OAuth connector onboarding opens once automated security verification launches.",
  },
  {
    slug: "notion_knowledge",
    name: "Notion Workspace RAG",
    provider: "Notion",
    category: "Knowledge Base",
    retailMonthlyUsd: 12,
    status: "coming_soon",
    reason:
      "Queued for Phase 2 verified community marketplace with on-chain reputation scoring.",
  },
] as const;

export function getCuratedTool(slug: string): ToolSpec | undefined {
  return CURATED_TOOLS.find((tool) => tool.slug === slug);
}

export function isCuratedToolSlug(slug: string): slug is CuratedToolSlug {
  return CURATED_TOOLS.some((tool) => tool.slug === slug);
}
