import type { Metadata } from "next";
import { HomeScreen } from "@/components/home/HomeScreen";

export const metadata: Metadata = { title: "Studio" };

export default function StudioPage() {
  return <HomeScreen />;
}
