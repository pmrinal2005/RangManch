import type { Metadata } from "next";
import { Room } from "@/components/room/Room";

export const metadata: Metadata = { title: "Join the stage", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Room code={code} />;
}
