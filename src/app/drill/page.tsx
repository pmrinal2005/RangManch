import type { Metadata } from "next";
import DrillScreen from "@/components/drill/DrillScreen";

export const metadata: Metadata = {
  title: "Safety drill",
  description: "Turn one page of rules into a short scene you can answer. Comprehension aid, not certification.",
};

export default function DrillPage() {
  return <DrillScreen />;
}
