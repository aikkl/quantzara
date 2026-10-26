import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./fx.css";
import BackgroundFX from "@/components/BackgroundFX";

export const metadata: Metadata = {
  title: "QuantZara · Distributor portal",
  description: "QuantZara is the TradeZara distributor portal. Pick trading videos from the catalog, post them, and track your results.",
};

export const viewport: Viewport = { themeColor: "#04060e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <BackgroundFX />
        {children}
      </body>
    </html>
  );
}
