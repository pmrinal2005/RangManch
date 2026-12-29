import type { Metadata } from "next";
import { CreateRoom } from "@/components/room/CreateRoom";

export const metadata: Metadata = { title: "Private room", robots: { index: false } };

export default function Page() {
  return <CreateRoom />;
}
