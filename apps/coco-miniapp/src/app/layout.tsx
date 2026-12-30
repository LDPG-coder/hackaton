import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ven&Pay · Recarga en Coco Wallet",
  description:
    "Recarga saldo desde Venezuela con USDC o Pago Móvil y paga solo las herramientas de IA que uses.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#181818",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={poppins.variable}>
      <body className="min-h-dvh bg-[#181818] font-sans text-[#F5F5F5] antialiased">
        {children}
      </body>
    </html>
  );
}
