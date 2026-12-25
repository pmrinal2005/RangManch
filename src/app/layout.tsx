import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rangmanch: speak a story, watch it come alive",
  description: "Speak any story and watch it get drawn, voiced and animated. A character asks a question, and your answer changes the ending.",
  applicationName: "Rangmanch",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0a0f",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="stage" className={fontVariables} suppressHydrationWarning>
      <body className="antialiased">{children}</body>
    </html>
  );
}
