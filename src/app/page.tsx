import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";
import "./welcome/landing.css";

export const metadata: Metadata = {
  title: { absolute: "Rangmanch: speak any story, watch it come alive" },
  alternates: { canonical: "/" },
};

/** The landing page: what everyone sees on opening the site. The dashboard is at "/studio". */
export default function Page() {
  return <LandingPage />;
}
