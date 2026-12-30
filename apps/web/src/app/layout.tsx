import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ven&Pay — Pay only for the AI tools you use",
  description:
    "Load a few dollars, try real AI tools, and skip monthly plans. Built for developers, including top-up from Venezuela with Pago Móvil.",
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
