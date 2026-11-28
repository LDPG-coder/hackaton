import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ven&Pay — Pay-Per-Call MCP Wallet & Marketplace on Solana (x402)",
  description:
    "Connect Antigravity, OpenCode, Cursor, and Claude Code to verified paid MCP tools settled atomically via HTTP 402 micropayments on Solana Devnet.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
