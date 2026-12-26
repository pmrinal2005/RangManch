import type { Metadata } from "next";
import { Missing } from "@/components/common/Missing";

export const metadata: Metadata = { title: "This scene is missing" };

export default function NotFound() {
  return <Missing />;
}
