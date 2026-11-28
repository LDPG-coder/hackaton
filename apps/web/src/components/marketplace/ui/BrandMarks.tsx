import * as React from "react";
import { cn } from "./cn";

interface ToolBrandMarkProps {
  slug: string;
  className?: string;
}

const TILE_STYLES: Record<string, string> = {
  firecrawl_scrape: "border-orange-500/25 bg-orange-500/10 text-orange-400",
  elevenlabs_tts: "border-zinc-700/80 bg-zinc-100/10 text-white",
  solana_audit: "border-violet-500/25 bg-violet-500/10 text-emerald-300",
  figma_inspect: "border-zinc-700/80 bg-zinc-900",
  framer_export: "border-sky-500/25 bg-sky-500/10 text-sky-300",
  recraft_svg: "border-fuchsia-500/25 bg-fuchsia-500/10 text-fuchsia-300",
  spline_3d: "border-cyan-500/25 bg-cyan-500/10 text-cyan-300",
  linear_sync: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  github_pro: "border-zinc-700/80 bg-zinc-800/70 text-zinc-200",
};

/**
 * Geometric SVG brand icons sized to 40x40 tiles for verified and upcoming MCPs.
 */
export function ToolBrandMark({ slug, className }: ToolBrandMarkProps) {
  const tileStyle =
    TILE_STYLES[slug] ?? "border-zinc-700/80 bg-zinc-900 text-zinc-300";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
        tileStyle,
        className
      )}
    >
      {renderMark(slug)}
    </span>
  );
}

function renderMark(slug: string) {
  switch (slug) {
    case "firecrawl_scrape":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <defs>
            <linearGradient id="fc-flame" x1="6" y1="3" x2="18" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#FF5A1F" />
            </linearGradient>
          </defs>
          <path
            d="M12.4 2.8c.3 2.8-1.4 4.7-3.1 6.3-1.4 1.3-2.5 2.7-2.5 4.8a5.2 5.2 0 1 0 10.4 0c0-2.5-1.4-4.7-2.8-6.4-.4 1.4-1.3 2.2-2.2 2.5.6-2 .5-4.7.2-7.2Z"
            fill="url(#fc-flame)"
          />
          <path
            d="M12 18.6a2.3 2.3 0 0 0 2.3-2.3c0-1.1-.8-2-1.7-2.8-.5.8-1.1 1.2-1.7 1.5-.7.4-1.2 1-1.2 1.8 0 1 .9 1.8 2.3 1.8Z"
            fill="#FEF3C7"
          />
        </svg>
      );

    case "elevenlabs_tts":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <rect x="7.5" y="5" width="3.2" height="14" rx="1" fill="currentColor" />
          <rect x="13.3" y="5" width="3.2" height="14" rx="1" fill="currentColor" />
        </svg>
      );

    case "solana_audit":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <defs>
            <linearGradient id="sol-bars" x1="4" y1="5" x2="20" y2="19" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14F195" />
              <stop offset="100%" stopColor="#9945FF" />
            </linearGradient>
          </defs>
          <path d="M5.5 7.2h11.3l2-2.4H7.5l-2 2.4Z" fill="url(#sol-bars)" />
          <path d="M18.8 13.2H7.5l-2-2.4h11.3l2 2.4Z" fill="url(#sol-bars)" />
          <path d="M5.5 19.2h11.3l2-2.4H7.5l-2 2.4Z" fill="url(#sol-bars)" />
        </svg>
      );

    case "figma_inspect":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <path d="M9 3h3v6H9a3 3 0 0 1 0-6Z" fill="#F24E1E" />
          <path d="M12 3h3a3 3 0 0 1 0 6h-3V3Z" fill="#FF7262" />
          <path d="M9 9h3v6H9a3 3 0 0 1 0-6Z" fill="#A259FF" />
          <circle cx="15" cy="12" r="3" fill="#1ABCFE" />
          <path d="M9 15h3v3a3 3 0 1 1-3-3Z" fill="#0ACF83" />
        </svg>
      );

    case "framer_export":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <path d="M6 4h12v5.5h-6L6 4Z" fill="currentColor" />
          <path d="M6 9.5h6l6 5.5H6V9.5Z" fill="currentColor" fillOpacity="0.8" />
          <path d="M6 15h6v5l-6-5Z" fill="currentColor" fillOpacity="0.6" />
        </svg>
      );

    case "recraft_svg":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
          <path d="m12 3 2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3Z" fill="currentColor" fillOpacity="0.2" />
          <circle cx="12" cy="11" r="1.6" fill="currentColor" />
        </svg>
      );

    case "spline_3d":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
          <path d="M12 3.5 19.5 7.8v8.4L12 20.5l-7.5-4.3V7.8L12 3.5Z" />
          <path d="M12 12 19.5 7.8" />
          <path d="M12 12v8.5" />
          <path d="M12 12 4.5 7.8" />
        </svg>
      );

    case "linear_sync":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
          <circle cx="12" cy="12" r="8" />
          <path d="M6.8 14.2 14.2 6.8" />
          <path d="M9.4 17.2 17.2 9.4" />
          <path d="M12.5 18.8 18.8 12.5" />
        </svg>
      );

    case "github_pro":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
          <circle cx="7" cy="6" r="2.2" />
          <circle cx="7" cy="18" r="2.2" />
          <circle cx="17" cy="9" r="2.2" />
          <path d="M7 8.2v7.6" />
          <path d="M17 11.2c0 3-2.5 4.2-7.8 4.2" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
          <rect x="6" y="6" width="12" height="12" rx="3" />
        </svg>
      );
  }
}
