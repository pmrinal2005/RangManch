import type { Metadata } from "next";
import { LiveStage } from "@/components/stage/routes";

export const metadata: Metadata = { title: "New story", robots: { index: false } };

export default function NewStoryPage() {
  return <LiveStage />;
}
