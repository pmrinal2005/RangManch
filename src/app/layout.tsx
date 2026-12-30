import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { StageCurtain } from "@/components/curtain/StageCurtain";
import { ShellGate } from "@/components/shell/ShellGate";
import { fontVariables } from "@/lib/fonts";
import { BOOT_SCRIPT } from "@/lib/state/boot";
import "./globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const description = "Speak any story and watch it get drawn, voiced and animated. A character asks a question, and your answer changes the ending.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Rangmanch: speak any story, watch it come alive", template: "%s | Rangmanch" },
  description,
  applicationName: "Rangmanch",
  openGraph: { type: "website", siteName: "Rangmanch", title: "Speak any story. Watch it come alive.", description },
  twitter: { card: "summary_large_image", title: "Speak any story. Watch it come alive.", description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0D",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="stage" className={fontVariables} suppressHydrationWarning>
      <head>
        <script>{BOOT_SCRIPT}</script>
      </head>
      <body>
        <ShellGate>{children}</ShellGate>
        <StageCurtain />
      </body>
    </html>
  );
}
