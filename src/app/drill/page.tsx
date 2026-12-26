import type { Metadata, Viewport } from "next";
import DrillScreen from "@/components/drill/DrillScreen";

export const metadata: Metadata = {
  title: "Safety drill",
  description: "Turn one page of rules into a short scene you can answer. Comprehension aid, not certification.",
};
export const viewport: Viewport = { themeColor: "#F6F5F2" };

export default function DrillPage() {
  return <DrillScreen />;
}
