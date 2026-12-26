import type { Metadata } from "next";
import { ReplayStage } from "@/components/stage/routes";

/** The story itself is on the visitor's device, so the server only knows its id. */
export const metadata: Metadata = { title: "Your story", robots: { index: false } };

export default async function SavedStoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReplayStage id={id} />;
}
